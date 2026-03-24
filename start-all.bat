@echo off
REM Start both Frontend and Backend on Windows

echo 🚀 Starting MindScoreAI Full Stack...
echo.

REM Check if both directories exist
if not exist "backend\" (
    echo ❌ Error: backend directory not found
    exit /b 1
)
if not exist "MindScoreAI\" (
    echo ❌ Error: MindScoreAI directory not found
    exit /b 1
)

echo 📦 Starting Backend (Port 5000)...
start cmd /k "cd backend && npm run dev"

echo ⏳ Waiting for backend to start...
timeout /t 3 /nobreak

echo.
echo 🎨 Starting Frontend (Port 3000)...
start cmd /k "cd MindScoreAI && npm run dev"

echo.
echo ✅ Both servers are starting in separate windows!
echo.
echo 📍 Frontend:  http://localhost:3000
echo 🔧 Backend:   http://localhost:5000
echo.
echo Press Ctrl+C in each window to stop the servers
echo.
pause
