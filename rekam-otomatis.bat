@echo off
set "L=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\haltward-rekam.bat"
if exist "%L%" (
  del "%L%"
  echo Rekam otomatis DIMATIKAN.
) else (
  > "%L%" echo @start "Haltward recorder" /min "%~dp0rekam.bat"
  echo Rekam otomatis AKTIF setiap login Windows.
)
pause
