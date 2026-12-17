@echo off
cd /d "%~dp0"
where python >nul 2>nul && (python server.py & goto :eof)
where py >nul 2>nul && (py server.py & goto :eof)
echo Python was not found. Install Python 3 or open index.html in Chrome directly (the local proxy will be off).
pause
