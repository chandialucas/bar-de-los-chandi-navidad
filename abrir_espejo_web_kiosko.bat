@echo off
chcp 65001 >nul
setlocal
title BAR DE LOS CHANDI - Espejo Magico Web (Impresion Directa Epson L1250 WiFi)

cd /d "%~dp0"

set "URL_FILE=url_espejo.txt"
set "DEFAULT_URL=https://chandialucas.github.io/bar-de-los-chandi-navidad/"
set "URL="

if exist "%URL_FILE%" (
    set /p URL=<"%URL_FILE%"
)

if "%URL%"=="" (
    echo ========================================================================
    echo   BAR DE LOS CHANDI — ESPEJO MAGICO WEB (IMPRESION DIRECTA L1250 WiFi)
    echo ========================================================================
    echo.
    echo Presiona ENTER para usar tu pagina actual:
    echo   %DEFAULT_URL%
    echo O pega otra URL HTTPS y presiona ENTER:
    echo.
    set /p URL="URL de tu Espejo Web [ENTER = default]: "
)

if "%URL%"=="" (
    set "URL=%DEFAULT_URL%"
)

echo %URL%>"%URL_FILE%"

echo.
echo [1/2] Buscando impresora Epson L1250 WiFi en Windows y fijandola como predeterminada...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$printers = Get-Printer | Where-Object { $_.Name -match 'L1250' }; " ^
  "$target = ($printers | Where-Object { $_.Name -match 'Red|WiFi|Wi-Fi|Network|Net|Wireless' } | Select-Object -First 1); " ^
  "if (-not $target) { $target = $printers | Select-Object -First 1 }; " ^
  "if ($target) { " ^
  "  (New-Object -ComObject WScript.Network).SetDefaultPrinter($target.Name); " ^
  "  Write-Host ('  OK -> Predeterminada: ' + $target.Name) -ForegroundColor Green; " ^
  "} else { " ^
  "  Write-Host '  AVISO: No se detecto ninguna Epson L1250 instalada todavia.' -ForegroundColor Yellow; " ^
  "}"

echo.
echo [2/2] Abriendo %URL% en modo Kiosko + Impresion silenciosa directa (--kiosk-printing)...
echo       (Perfil aislado para que NUNCA abra el cuadro de dialogo de impresion)
echo.

set "KIOSK_PROFILE=%LOCALAPPDATA%\EspejoChandiKiosk"
set "FLAGS=--user-data-dir="%KIOSK_PROFILE%" --kiosk --kiosk-printing --disable-print-preview --autoplay-policy=no-user-gesture-required --no-first-run --no-default-browser-check"

if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
    start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" %FLAGS% "%URL%"
) else if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
    start "" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" %FLAGS% "%URL%"
) else if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
    start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" %FLAGS% "%URL%"
) else if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (
    start "" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" %FLAGS% "%URL%"
) else (
    echo No se encontro Chrome ni Edge instalados.
    pause
    exit /b 1
)

exit /b 0
