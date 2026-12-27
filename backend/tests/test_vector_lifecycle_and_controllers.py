"""Tests for vector lifecycle, controller deletion hooks, and worker engine cleanup."""

import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

from backend.controllers.document_controller import DocumentController
from backend.controllers.project_controller import ProjectController
from backend.providers.vectordb.pgvector_provider import PGVectorProvider


class VectorLifecycleAndControllerTests(unittest.IsolatedAsyncioTestCase):
    async def test_document_controller_delete_document_calls_vector_provider(self):
        file_service = MagicMock()
        file_service.delete_file = AsyncMock(return_value=True)

        controller = DocumentController(file_service=file_service)
        fake_asset = SimpleNamespace(
            id=123,
            project_id=456,
            file_path="/tmp/fake.pdf",
        )
        controller.get_document = AsyncMock(return_value=fake_asset)

        fake_db = MagicMock()
        fake_db.execute = AsyncMock(return_value=SimpleNamespace(scalar_one_or_none=lambda: object()))
        fake_db.scalar = AsyncMock(return_value=None)
        fake_db.delete = AsyncMock()
        fake_db.commit = AsyncMock()

        mock_vector_provider = MagicMock()
        mock_vector_provider.delete_vectors = AsyncMock(return_value=True)

        with patch(
            "backend.controllers.document_controller.VectorDBProviderFactory.create_provider",
            return_value=mock_vector_provider,
        ):
            result = await controller.delete_document(fake_db, asset_id=123, owner_id=789)

        self.assertTrue(result)
        mock_vector_provider.delete_vectors.assert_awaited_once_with(
            {"asset_id": 123, "project_id": 456, "owner_id": 789}
        )
        file_service.delete_file.assert_awaited_once_with("/tmp/fake.pdf")
        fake_db.delete.assert_awaited_once_with(fake_asset)
        fake_db.commit.assert_awaited_once()

    async def test_document_controller_delete_document_survives_vector_provider_error(self):
        file_service = MagicMock()
        file_service.delete_file = AsyncMock(return_value=True)

        controller = DocumentController(file_service=file_service)
        fake_asset = SimpleNamespace(
            id=123,
            project_id=456,
            file_path="/tmp/fake.pdf",
        )
        controller.get_document = AsyncMock(return_value=fake_asset)

        fake_db = MagicMock()
        fake_db.execute = AsyncMock(return_value=SimpleNamespace(scalar_one_or_none=lambda: object()))
        fake_db.scalar = AsyncMock(return_value=None)
        fake_db.delete = AsyncMock()
        fake_db.commit = AsyncMock()

        mock_vector_provider = MagicMock()
        mock_vector_provider.delete_vectors = AsyncMock(side_effect=RuntimeError("Vector DB down"))

        with patch(
            "backend.controllers.document_controller.VectorDBProviderFactory.create_provider",
            return_value=mock_vector_provider,
        ):
            result = await controller.delete_document(fake_db, asset_id=123, owner_id=789)

        # Vector failure should be logged without aborting DB and file deletion
        self.assertTrue(result)
        fake_db.delete.assert_awaited_once_with(fake_asset)
        fake_db.commit.assert_awaited_once()

    async def test_project_controller_delete_project_calls_vector_provider(self):
        file_service = MagicMock()
        file_service.delete_project_files = AsyncMock(return_value=True)

        controller = ProjectController(file_service=file_service)
        fake_project = SimpleNamespace(id=456, owner_id=789)
        controller.get_project = AsyncMock(return_value=fake_project)

        fake_execute_result = SimpleNamespace(rowcount=1)
        fake_db = MagicMock()
        fake_db.execute = AsyncMock(return_value=fake_execute_result)
        fake_db.commit = AsyncMock()

        mock_vector_provider = MagicMock()
        mock_vector_provider.delete_collection = AsyncMock(return_value=True)

        with patch(
            "backend.controllers.project_controller.VectorDBProviderFactory.create_provider",
            return_value=mock_vector_provider,
        ):
            result = await controller.delete_project(fake_db, project_id=456, owner_id=789)

        self.assertTrue(result)
        mock_vector_provider.delete_collection.assert_awaited_once_with(
            "project_456", project_id=456
        )
        file_service.delete_project_files.assert_awaited_once_with(456)
        fake_db.commit.assert_awaited_once()

    async def test_project_controller_delete_project_survives_vector_provider_error(self):
        file_service = MagicMock()
        file_service.delete_project_files = AsyncMock(return_value=True)

        controller = ProjectController(file_service=file_service)
        fake_project = SimpleNamespace(id=456, owner_id=789)
        controller.get_project = AsyncMock(return_value=fake_project)

        fake_execute_result = SimpleNamespace(rowcount=1)
        fake_db = MagicMock()
        fake_db.execute = AsyncMock(return_value=fake_execute_result)
        fake_db.commit = AsyncMock()

        mock_vector_provider = MagicMock()
        mock_vector_provider.delete_collection = AsyncMock(side_effect=RuntimeError("Vector DB down"))

        with patch(
            "backend.controllers.project_controller.VectorDBProviderFactory.create_provider",
            return_value=mock_vector_provider,
        ):
            result = await controller.delete_project(fake_db, project_id=456, owner_id=789)

        self.assertTrue(result)
        file_service.delete_project_files.assert_awaited_once_with(456)
        fake_db.commit.assert_awaited_once()

    async def test_pgvector_delete_vectors_accepts_dict_as_first_argument(self):
        provider = PGVectorProvider()

        fake_session = MagicMock()
        fake_session.execute = AsyncMock()
        fake_session.commit = AsyncMock()

        class FakeSessionContext:
            async def __aenter__(self):
                return fake_session

            async def __aexit__(self, exc_type, exc, tb):
                return False

        fake_session_maker = MagicMock(return_value=FakeSessionContext())

        # Passing dict as first positional argument
        res = await provider.delete_vectors(
            {"asset_id": 1, "project_id": 2, "owner_id": 3},
            session_maker=fake_session_maker,
        )
        self.assertTrue(res)
        fake_session.execute.assert_awaited_once()
        fake_session.commit.assert_awaited_once()

    async def test_pgvector_delete_collection_extracts_project_id_from_name(self):
        provider = PGVectorProvider()

        fake_session = MagicMock()
        fake_session.execute = AsyncMock()
        fake_session.commit = AsyncMock()

        class FakeSessionContext:
            async def __aenter__(self):
                return fake_session

            async def __aexit__(self, exc_type, exc, tb):
                return False

        fake_session_maker = MagicMock(return_value=FakeSessionContext())

        res = await provider.delete_collection(
            "project_999",
            session_maker=fake_session_maker,
        )
        self.assertTrue(res)
        fake_session.execute.assert_awaited_once()
        fake_session.commit.assert_awaited_once()


if __name__ == "__main__":
    unittest.main()
