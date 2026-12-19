@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ============================================================
echo  Athena Contest Analytics (N1MM+, DXLog ^& Win-Test) - EXE Builder
echo ============================================================
echo.

:: Detect Python launcher or python executable
set "PY_CMD="
where py >nul 2>&1
if %errorlevel%==0 (
    py -3 --version >nul 2>&1
    if !errorlevel!==0 set "PY_CMD=py -3"
)
if not defined PY_CMD (
    where python >nul 2>&1
    if %errorlevel%==0 (
        set "PY_CMD=python"
    )
)

if not defined PY_CMD (
    echo [ERROR] Python 3 was not found in PATH.
    echo Please install Python 3.10+ from https://www.python.org/downloads/
    echo Make sure to check "Add Python to PATH" during installation.
    pause
    exit /b 1
)

echo Using Python: %PY_CMD%
%PY_CMD% --version
echo.

:: Create isolated build virtual environment if missing
if not exist ".venv_build\Scripts\python.exe" (
    echo Creating build virtual environment (.venv_build^)...
    %PY_CMD% -m venv .venv_build
    if errorlevel 1 (
        echo [ERROR] Failed to create virtual environment.
        pause
        exit /b 1
    )
)

set "VENV_PY=.venv_build\Scripts\python.exe"

echo Installing/updating PyQt5 and PyInstaller...
"%VENV_PY%" -m pip install --upgrade pip >nul
"%VENV_PY%" -m pip install -r requirements.txt pyinstaller
if errorlevel 1 (
    echo [ERROR] Failed to install dependencies.
    pause
    exit /b 1
)

echo.
echo Building standalone Windows executable...
set "ICON_ARGS="
if exist "app_icon.ico" set "ICON_ARGS=--icon app_icon.ico --add-data app_icon.ico;."
if exist "app_icon.png" set "ICON_ARGS=!ICON_ARGS! --add-data app_icon.png;."

"%VENV_PY%" -m PyInstaller ^
    --noconfirm ^
    --clean ^
    --onefile ^
    --windowed ^
    --name "AthenaContestAnalytics" ^
    !ICON_ARGS! ^
    --paths "." ^
    --hidden-import "PyQt5.sip" ^
    --hidden-import "sqlite3" ^
    --hidden-import "xml.etree.ElementTree" ^
    main.py

if errorlevel 1 (
    echo.
    echo [ERROR] PyInstaller build failed. See output above.
    pause
    exit /b 1
)

echo.
echo ============================================================
echo  Build Complete!
echo  Executable: "%~dp0dist\AthenaContestAnalytics.exe"
echo ============================================================
echo.
pause
endlocal
