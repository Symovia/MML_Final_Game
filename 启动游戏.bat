@echo off
title Huangquan Game
cd /d "%~dp0"

echo.
echo ========================================
echo   Huangquan Game Launcher
echo ========================================
echo.

REM Check Node.js
where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js not found.
    echo Please install Node.js 18+ from https://nodejs.org/
    echo.
    pause
    exit /b 1
)
echo [OK] Node.js found.

REM Install dependencies if missing
if not exist "node_modules\vite\bin\vite.js" (
    echo.
    echo [SETUP] Installing dependencies, this takes 1-3 minutes...
    call npm install
    if errorlevel 1 (
        echo.
        echo [ERROR] npm install failed.
        pause
        exit /b 1
    )
)
echo [OK] Dependencies ready.

REM Set OLLAMA_ORIGINS so the browser at :5173 can talk to Ollama at :11434
set OLLAMA_ORIGINS=http://127.0.0.1:5173,http://localhost:5173

REM Start Ollama in background if installed and not running
where ollama >nul 2>nul
if not errorlevel 1 (
    tasklist /FI "IMAGENAME eq ollama.exe" 2>nul | find /I "ollama.exe" >nul
    if errorlevel 1 (
        echo [INFO] Starting Ollama in background with CORS allowed for game server...
        start "Ollama" /min ollama serve
        REM Give Ollama a moment to come up before we query it
        ping -n 3 127.0.0.1 >nul
    ) else (
        echo [WARN] Ollama already running. If the in-game scene simulator fails,
        echo        stop Ollama and restart this launcher so CORS env takes effect.
    )

    REM Auto-import scene-qwen3b from .\Models\Word\ if not yet installed
    if exist "%~dp0Models\Word\Modelfile" (
        ollama list 2>nul | find /I "scene-qwen3b" >nul
        if errorlevel 1 (
            echo [SETUP] scene-qwen3b not found in Ollama. Importing from .\Models\Word\ ...
            echo         ^(this takes ~30 seconds the first time^)
            pushd "%~dp0Models\Word"
            ollama create scene-qwen3b -f Modelfile
            popd
            if errorlevel 1 (
                echo [WARN] Auto-import failed. Main road scene simulator may not work.
                echo        You can try manually:
                echo          cd "%~dp0Models\Word"
                echo          ollama create scene-qwen3b -f Modelfile
            ) else (
                echo [OK] scene-qwen3b imported.
            )
        ) else (
            echo [OK] scene-qwen3b already in Ollama.
        )
    ) else (
        echo [INFO] No Models\Word\Modelfile found, skipping scene-qwen3b import.
    )
) else (
    echo [INFO] Ollama not installed. Main road scene simulator will be unavailable.
    echo        Install from https://ollama.com/ if you want it.
)

REM Start CosyVoice3 character WebUI in background if the local package exists.
REM This is optional: when unavailable, NPC text still works and the game simply stays silent.
set "COSYVOICE3_ROOT=%~dp0Models\Voice\CosyVoice3"
set "COSYVOICE3_PYTHON=D:\Anaconda\envs\cosyvoice3\python.exe"
set "COSYVOICE3_API=%COSYVOICE3_ROOT%\scripts\cosyvoice_character_webui.py"
set "COSYVOICE3_OUTPUT=%COSYVOICE3_ROOT%\selected_characters_experiment\outputs"
if exist "%COSYVOICE3_API%" (
    powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 7861 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }" >nul 2>nul
    if errorlevel 1 (
        if exist "%COSYVOICE3_PYTHON%" (
            if not exist "%COSYVOICE3_OUTPUT%" mkdir "%COSYVOICE3_OUTPUT%"
            echo [INFO] Starting CosyVoice3 TTS service in background at http://127.0.0.1:7861 ...
            powershell -NoProfile -Command "Start-Process -FilePath '%COSYVOICE3_PYTHON%' -ArgumentList @('%COSYVOICE3_API%','--host','127.0.0.1','--port','7861') -WindowStyle Hidden"
        ) else (
            echo [INFO] CosyVoice3 package found, but Python env is missing:
            echo        %COSYVOICE3_PYTHON%
        )
    ) else (
        echo [OK] CosyVoice3 TTS service already running.
    )
) else (
    echo [INFO] CosyVoice3 TTS service not found. NPC voice will be unavailable.
)

REM Start Adaptive BGM Lab in background if available.
set "BGM_ROOT=%~dp0Models\Music\BGM"
set "BGM_PYTHON=D:\Anaconda\envs\bgm-midi\python.exe"
if exist "%BGM_ROOT%\bgm_midi\web_server.py" (
    powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 8765 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }" >nul 2>nul
    if errorlevel 1 (
        if exist "%BGM_PYTHON%" (
            echo [INFO] Starting Adaptive BGM service in background at http://127.0.0.1:8765 ...
            powershell -NoProfile -Command "Start-Process -FilePath '%BGM_PYTHON%' -ArgumentList @('-m','bgm_midi.web_server','--host','127.0.0.1','--port','8765') -WorkingDirectory '%BGM_ROOT%' -WindowStyle Hidden"
        ) else (
            echo [INFO] BGM package found, but Python env is missing:
            echo        %BGM_PYTHON%
        )
    ) else (
        echo [OK] Adaptive BGM service already running.
    )
) else (
    echo [INFO] Adaptive BGM service not found. Background music will be unavailable.
)

echo.
echo ========================================
echo   Game URL: http://127.0.0.1:5173/
echo   The browser will open when the game server is ready.
echo   DO NOT CLOSE THIS WINDOW while playing.
echo ========================================
echo.

REM If another launcher/dev server is already serving the game, do not start Vite again.
REM This avoids the "Port 5173 is already in use" crash and opens the existing page.
powershell -NoProfile -Command "$url='http://127.0.0.1:5173/'; try { $r=Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 2; if ($r.StatusCode -ge 200 -and $r.StatusCode -lt 500) { exit 0 } } catch { }; exit 1" >nul 2>nul
if not errorlevel 1 (
    echo [OK] Game server is already running at http://127.0.0.1:5173/
    start http://127.0.0.1:5173/
    echo.
    echo You can keep playing in the browser. This launcher did not start a second server.
    pause
    exit /b 0
)

REM If the port is occupied but the page is not reachable, starting Vite would fail.
powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }" >nul 2>nul
if not errorlevel 1 (
    echo [ERROR] Port 5173 is occupied, but http://127.0.0.1:5173/ is not reachable.
    powershell -NoProfile -Command "$c=Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1; if ($c) { $p=Get-Process -Id $c.OwningProcess -ErrorAction SilentlyContinue; if ($p) { Write-Host ('        Process: ' + $p.ProcessName + '  PID: ' + $p.Id) } }"
    echo        Close that process/window and run this launcher again.
    pause
    exit /b 1
)

REM Open the browser only after Vite is actually reachable, not after a fixed delay.
start "Open Browser" /min powershell -NoProfile -Command "$url='http://127.0.0.1:5173/'; for($i=0; $i -lt 90; $i++){ try { $r=Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 2; if($r.StatusCode -ge 200 -and $r.StatusCode -lt 500){ Start-Process $url; exit 0 } } catch { }; Start-Sleep -Seconds 1 }; Start-Process $url"

REM Start Vite in foreground - closing this window stops the game
call npm run dev -- --host 127.0.0.1 --port 5173 --strictPort

echo.
echo [STOPPED] Game server has stopped.
pause
