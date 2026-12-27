"""Document processing must route through Celery tasks only."""

import inspect
import unittest
from datetime import datetime, timedelta, timezone
from io import BytesIO
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch

from fastapi import UploadFile
from sqlalchemy import create_engine
from sqlalchemy.dialects import postgresql
from sqlalchemy.orm import Session

from backend.controllers.document_controller import DocumentController
from backend.database.models import Asset
from backend.routes import documents
from backend.tasks import file_processing
from backend.tasks.maintenance import recover_uploaded_documents


class DocumentProcessingCeleryOnlyTests(unittest.IsolatedAsyncioTestCase):
    async def test_document_controller_direct_processing_is_disabled(self):
        controller = DocumentController.__new__(DocumentController)
        with self.assertRaisesRegex(RuntimeError, "Celery process_document_task"):
            await controller.process_document(asset_id=1)

    def test_document_process_route_queues_celery_task(self):
        source = inspect.getsource(documents.process_document)
        self.assertIn("process_document_task.delay", source)
        self.assertNotIn("document_controller.process_document", source)

    async def test_upload_returns_saved_asset_when_broker_is_unavailable(self):
        asset = Asset(
            id=14, project_id=3, status="uploaded", created_at=datetime.now(timezone.utc),
            filename="14.txt", original_filename="source.txt", file_size=9,
            file_type="txt", extra_metadata={},
        )
        controller = SimpleNamespace(upload_document=AsyncMock(return_value=asset))
        publish = Mock(side_effect=ConnectionError)
        with (
            patch.object(documents, "_ensure_owned_project", new_callable=AsyncMock),
            patch.object(documents.process_document_task, "apply_async", publish),
        ):
            response = await documents.upload_document(
                project_id=3,
                request=None,
                file=UploadFile(file=BytesIO(b"knowledge"), filename="source.txt"),
                current_user=SimpleNamespace(id=2),
                db=object(),
                document_controller=controller,
            )
        self.assertEqual((response.id, response.status), (asset.id, "uploaded"))
        controller.upload_document.assert_awaited_once()
        publish.assert_called_once_with(kwargs={"asset_id": asset.id}, retry=False)

    async def test_recovery_keeps_uploaded_asset_eligible_after_failed_publish(self):
        now = datetime.now(timezone.utc)
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        Asset.__table__.create(engine)
        with Session(engine, expire_on_commit=False) as session:
            def document(asset_id, created_at, status):
                return Asset(
                    id=asset_id, project_id=3, status=status, created_at=created_at,
                    filename=f"{asset_id}.txt", original_filename="source.txt",
                    file_path=f"{asset_id}.txt", file_size=9, file_type="txt",
                    extra_metadata={"preserved": True},
                )

            asset = document(14, now - timedelta(minutes=2), "uploaded")
            session.add_all([asset, document(15, now, "uploaded"), document(16, asset.created_at, "completed")])
            session.commit()
            db = SimpleNamespace(scalars=AsyncMock(side_effect=session.scalars), commit=AsyncMock(side_effect=session.commit))

            def offline(asset_id):
                self.assertEqual(asset_id, 14)
                db.commit.assert_awaited_once()
                raise ConnectionError

            self.assertEqual(await recover_uploaded_documents(db, offline, now), 0)
            self.assertEqual(asset.status, "uploaded")
            self.assertEqual(
                asset.extra_metadata, {"preserved": True, "processing_wakeup_at": now.isoformat()}
            )
            sql = str(db.scalars.call_args.args[0].compile(dialect=postgresql.dialect()))
            self.assertIn("FOR UPDATE SKIP LOCKED", sql)

            publish = Mock()
            self.assertEqual(await recover_uploaded_documents(db, publish, now + timedelta(seconds=30)), 0)
            self.assertEqual(await recover_uploaded_documents(db, publish, now + timedelta(minutes=5)), 2)
            self.assertEqual([call.args for call in publish.call_args_list], [(15,), (14,)])

    async def test_redelivered_task_skips_an_asset_with_an_active_processing_claim(self):
        asset = Asset(
            id=14, project_id=3, status="processing", extra_metadata={"processing_started_at": 100}
        )
        task_record = SimpleNamespace(execution_id="execution", status="STARTED")
        manager = SimpleNamespace(
            get_task_by_celery_id=AsyncMock(return_value=task_record),
            upsert_task_record=AsyncMock(return_value=task_record),
            update_task_status=AsyncMock(),
        )
        db = SimpleNamespace(
            execute=AsyncMock(side_effect=[
                SimpleNamespace(scalar_one_or_none=lambda: asset),
                SimpleNamespace(scalar_one_or_none=lambda: 2),
            ]),
            refresh=AsyncMock(),
        )
        context = AsyncMock()
        context.__aenter__.return_value = db
        loader = Mock()
        setup = AsyncMock(return_value=(None, lambda: context, loader, None, None, None, None))
        task = SimpleNamespace(request=SimpleNamespace(id="same-id"))
        with (
            patch.object(file_processing, "get_setup_utils", setup),
            patch.object(file_processing, "IdempotencyManager", return_value=manager),
            patch.object(file_processing.time, "time", return_value=101),
        ):
            result = await file_processing._process_document(task, 14)
        self.assertEqual(result["status"], "skipped")
        db.refresh.assert_awaited_once_with(asset, with_for_update=True)
        manager.update_task_status.assert_awaited_once_with(db=db, execution_id="execution", status="STARTED")
        loader.load_document.assert_not_called()

    async def test_recovery_reclaims_stale_processing_assets_and_skips_active(self):
        now = datetime.now(timezone.utc)
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        Asset.__table__.create(engine)
        with Session(engine, expire_on_commit=False) as session:
            stale = Asset(
                id=21, project_id=3, status="processing", created_at=now - timedelta(hours=2),
                filename="21.txt", original_filename="stale.txt", file_path="21.txt", file_size=5, file_type="txt",
                extra_metadata={"processing_started_at": (now - timedelta(hours=2)).timestamp()},
            )
            fresh = Asset(
                id=22, project_id=3, status="processing", created_at=now - timedelta(minutes=2),
                filename="22.txt", original_filename="fresh.txt", file_path="22.txt", file_size=5, file_type="txt",
                extra_metadata={"processing_started_at": now.timestamp()},
            )
            session.add_all([stale, fresh])
            session.commit()
            db = SimpleNamespace(scalars=AsyncMock(side_effect=session.scalars), commit=AsyncMock(side_effect=session.commit))
            publish = Mock()
            recovered = await recover_uploaded_documents(db, publish, now)
        self.assertEqual(recovered, 1)
        publish.assert_called_once_with(21)

if __name__ == "__main__":
    unittest.main()
