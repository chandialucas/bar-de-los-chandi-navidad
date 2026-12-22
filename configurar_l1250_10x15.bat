@echo off
chcp 65001 >nul
setlocal
title Configurar Epson L1250 WiFi — Vertical 10x15 cm Papel Fotografico

echo ============================================================================
echo   CONFIGURAR EPSON L1250 WiFi PARA ESPEJO MAGICO (BAR DE LOS CHANDI)
echo ============================================================================
echo.
echo Buscando impresora Epson L1250 (WiFi / Red)...
echo.

for /f "usebackq delims=" %%P in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$ps = Get-Printer | Where-Object { $_.Name -match 'L1250' }; $t = ($ps | Where-Object { $_.Name -match 'Red|WiFi|Wi-Fi|Network|Net|Wireless' } | Select-Object -First 1); if (-not $t) { $t = $ps | Select-Object -First 1 }; if ($t) { $t.Name }"`) do set "PRINTER_NAME=%%P"

if "%PRINTER_NAME%"=="" (
    echo [ERROR] No se encontro ninguna impresora con "L1250" en Windows.
    echo         Verificá que la Epson L1250 WiFi este encendida e instalada en Windows 10.
    echo.
    pause
    exit /b 1
)

echo Impresora detectada: %PRINTER_NAME%
echo.
echo [1/2] Fijando "%PRINTER_NAME%" como impresora predeterminada en Windows...
powershell -NoProfile -ExecutionPolicy Bypass -Command "(New-Object -ComObject WScript.Network).SetDefaultPrinter('%PRINTER_NAME%')"

echo [2/2] Abriendo Preferencias de Impresion de la Epson L1250...
echo.
echo En la ventana de Epson que se va a abrir, deja seleccionado (una sola vez):
echo   - Tamano de documento : 10 x 15 cm (4 x 6 pulg.)
echo   - Sin margenes        : Activado (tildado)
echo   - Orientacion         : Vertical
echo   - Tipo de papel       : Papel Fotografico Brillante (Epson Photo Paper Glossy)
echo   - Calidad             : Alta
echo   - Color               : Color
echo.
echo Luego toca ACEPTAR. A partir de ahi, cada foto saldra directa sin dialogos!
echo.

rundll32 printui.dll,PrintUIEntry /e /n "%PRINTER_NAME%"

echo.
echo Listo! Ya podes abrir el espejo con abrir_espejo_web_kiosko.bat (o iniciar_espejo.bat).
pause
exit /b 0
