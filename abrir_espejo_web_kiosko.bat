@echo off
chcp 65001 >nul
setlocal
title BAR DE LOS CHANDI - Espejo Magico Web (Kiosko + Impresion Silenciosa)

cd /d "%~dp0"

set "URL_FILE=url_espejo.txt"
set "URL="

if exist "%URL_FILE%" (
    set /p URL=<"%URL_FILE%"
)

if "%URL%"=="" (
    echo ====================================================================
    echo   BAR DE LOS CHANDI — ESPEJO MAGICO WEB (IMPRESION SILENCIOSA L1250)
    echo ====================================================================
    echo.
    echo Pega la URL HTTPS donde subiste la pagina (ej: https://bardeloschandi.netlify.app)
    echo y presiona ENTER. Quedara guardada para proximas veces.
    echo.
    set /p URL="URL de tu Espejo Web: "
)

if "%URL%"=="" (
    echo No ingresaste ninguna URL.
    pause
    exit /b 1
)

echo %URL%>"%URL_FILE%"
echo Abriendo %URL% en modo Kiosko + Impresion silenciosa (--kiosk-printing)...

if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
    start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" --kiosk --kiosk-printing --autoplay-policy=no-user-gesture-required "%URL%"
) else if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
    start "" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" --kiosk --kiosk-printing --autoplay-policy=no-user-gesture-required "%URL%"
) else if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
    start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --kiosk --kiosk-printing --autoplay-policy=no-user-gesture-required "%URL%"
) else if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (
    start "" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" --kiosk --kiosk-printing --autoplay-policy=no-user-gesture-required "%URL%"
) else (
    start "" "%URL%"
)

exit /b 0
