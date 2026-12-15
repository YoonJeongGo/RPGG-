@echo off
cd /d "%~dp0"
if exist "%~dp0RPGStudio.exe" (
  start "" "%~dp0RPGStudio.exe"
  exit /b
)
where pythonw >nul 2>nul && (start "" pythonw "%~dp0app\server.py" & exit /b)
where pyw >nul 2>nul && (start "" pyw "%~dp0app\server.py" & exit /b)
echo Python is not installed. https://www.python.org/downloads/
pause
