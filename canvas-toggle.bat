@echo off
cd /d D:\UnionAgents\canvas

netstat -ano | findstr ":5173 " > nul 2>&1
if %errorlevel% == 0 (
    echo Stopping Canvas...
    for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":5173 "') do (
        taskkill /PID %%a /F > nul 2>&1
    )
    echo Done. Canvas stopped.
    pause
) else (
    echo Starting Canvas at http://localhost:5173
    echo Close this window to stop the server.
    echo.
    npm run dev
)
