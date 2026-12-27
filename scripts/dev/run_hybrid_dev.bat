@echo off
REM =======================================================
REM RAGMind - Fast Hybrid Local Development Launcher
REM Runs Infrastructure in Docker (no custom image build),
REM and runs Backend & Frontend on Host with Live Reload.
REM =======================================================
setlocal enabledelayedexpansion

set "ROOT=%~dp0..\.."
pushd "%ROOT%"
set "ROOT=%CD%"

set "PATH=C:\Users\saeid\AppData\Local\Programs\DockerDesktop\resources\bin;C:\Program Files\nodejs;%PATH%"

echo =======================================================
echo    RAGMind - Hybrid Local Development (Live Reload)
echo =======================================================
echo.

REM 1. Check Docker
docker info >nul 2>&1
if errorlevel 1 (
    echo [!] Docker Desktop is not running. Starting Docker Desktop...
    start "" "C:\Users\saeid\AppData\Local\Programs\DockerDesktop\Docker Desktop.exe"
    echo [i] Waiting for Docker engine to initialize...
    :wait_docker
    timeout /t 3 /nobreak >nul
    docker info >nul 2>&1
    if errorlevel 1 goto wait_docker
    echo [OK] Docker Desktop is ready!
)

REM 2. Start Infrastructure Containers
echo [1/4] Starting Database, Message Queues, and Monitoring in Docker...
docker compose -f docker/docker-compose.yml up -d --no-deps postgres redis rabbitmq qdrant prometheus grafana postgres-exporter
if errorlevel 1 (
    echo [!] Non-critical warning on some monitoring containers, ensuring core infra...
    docker compose -f docker/docker-compose.yml up -d postgres redis rabbitmq qdrant
)
echo [OK] Infrastructure containers are running.
echo.

REM 3. Start Backend with Live Reload
echo [2/6] Starting FastAPI Backend (http://127.0.0.1:8000) with Live Reload...
start "RAGMind - Backend (Port 8000)" /D "%ROOT%" cmd /k "set PYTHONPATH=.&& .venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload"

REM 4. Start Celery Worker
echo [3/6] Starting Celery Worker...
start "RAGMind - Celery Worker" /D "%ROOT%" cmd /k "set PYTHONPATH=.&& .venv\Scripts\python.exe -m celery -A backend.celery_app worker -l info -Q default,file_processing -P solo"

REM 5. Start Celery Beat Scheduler
echo [4/6] Starting Celery Beat Scheduler...
start "RAGMind - Celery Beat" /D "%ROOT%" cmd /k "set PYTHONPATH=.&& .venv\Scripts\python.exe -m celery -A backend.celery_app beat -l info --schedule=uploads/celerybeat-schedule-dev"

REM 6. Start WhatsApp Baileys Bridge
echo [5/6] Starting WhatsApp Baileys Bridge (http://127.0.0.1:3002)...
start "RAGMind - WhatsApp Bridge (Port 3002)" /D "%ROOT%\whatsapp-bridge" cmd /k "set PORT=3002&& set BACKEND_URL=http://127.0.0.1:8000&& set PATH=C:\Program Files\nodejs;%%PATH%%&& node dist/index.js"

REM 7. Start Frontend
echo [6/6] Starting Next.js Frontend (http://localhost:3001)...
start "RAGMind - Frontend Next.js (Port 3001)" /D "%ROOT%\frontend-next" cmd /k "set PATH=C:\Program Files\nodejs;%%PATH%%&& pnpm dev"

REM 7. Wait for Frontend and open browser
echo.
echo [OK] All services have been launched in separate developer windows!
echo [i] Waiting 5 seconds before opening the browser...
timeout /t 5 /nobreak >nul

start "" "http://localhost:3001/login"

echo.
echo =======================================================
echo  - Frontend: http://localhost:3001
echo  - Smart Chat: http://localhost:3001/smart-chat
echo  - Admin Observability: http://localhost:3001/admin/observability
echo  - Admin Stats: http://localhost:3001/admin/stats
echo  - Grafana Dashboards: http://localhost:3000
echo  - Prometheus UI: http://localhost:9090
echo  - Backend API: http://127.0.0.1:8000/docs
echo  - Full Health Check: http://127.0.0.1:8000/health/full
echo  - RabbitMQ Management: http://127.0.0.1:15672
echo  - Qdrant Vector DB: http://127.0.0.1:6381/dashboard
echo  - WhatsApp Bridge: http://127.0.0.1:3002
echo =======================================================
echo.
popd
