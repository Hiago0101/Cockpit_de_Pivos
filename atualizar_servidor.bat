@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul

title Cockpit Agricola Farroupilha - Atualizacao do Servidor

echo ============================================================================
echo   COCKPIT AGRICOLA FARROUPILHA - DEPLOY AUTOMATIZADO NO SERVIDOR
echo ============================================================================
echo.

:: 1. Verifica se esta rodando como Administrador
net session >nul 2>&1
if errorlevel 1 (
    echo [ERRO] Este script precisa ser executado como ADMINISTRADOR.
    echo.
    echo Clique com o botao direito em "atualizar_servidor.bat" e selecione:
    echo   "Executar como administrador"
    echo.
    pause
    exit /b 1
)

:: 2. Vai automaticamente para a pasta raiz do projeto (onde este .bat esta salvo)
cd /d "%~dp0"
echo [INFO] Diretorio do projeto: %CD%

if not exist ".git" (
    echo [ERRO] Pasta .git nao encontrada em %CD%.
    echo        Mantenha este script na raiz do repositorio.
    pause
    exit /b 1
)

:: 3. Detecta o executavel Python do ambiente virtual do backend
set "PYTHON_BIN="
if exist "backend\venv\Scripts\python.exe" set "PYTHON_BIN=%CD%\backend\venv\Scripts\python.exe"
if not defined PYTHON_BIN if exist "backend\.venv\Scripts\python.exe" set "PYTHON_BIN=%CD%\backend\.venv\Scripts\python.exe"
if not defined PYTHON_BIN if exist "venv\Scripts\python.exe" set "PYTHON_BIN=%CD%\venv\Scripts\python.exe"
if not defined PYTHON_BIN if exist ".venv\Scripts\python.exe" set "PYTHON_BIN=%CD%\.venv\Scripts\python.exe"
if not defined PYTHON_BIN (
    where python >nul 2>&1
    if not errorlevel 1 set "PYTHON_BIN=python"
)

if not defined PYTHON_BIN (
    echo [ERRO] Python nao encontrado ^(nem na venv do backend nem no PATH^).
    pause
    exit /b 1
)
echo [INFO] Python detectado: %PYTHON_BIN%

:: 4. Verifica alteracoes locais nao commitadas que possam travar o pull
set "HAS_LOCAL_CHANGES=0"
for /f "delims=" %%S in ('git status --porcelain --untracked-files=no 2^>nul') do (
    set "HAS_LOCAL_CHANGES=1"
)
if "!HAS_LOCAL_CHANGES!"=="1" (
    echo.
    echo [AVISO] Existem arquivos rastreados modificados localmente no servidor:
    git status --short --untracked-files=no
    echo.
    echo         Se o pull falhar por conflito, verifique essas alteracoes antes.
    echo.
)

:: 5. Garante que estamos na branch main
for /f "delims=" %%B in ('git rev-parse --abbrev-ref HEAD 2^>nul') do set "CURRENT_BRANCH=%%B"
echo [INFO] Branch atual: !CURRENT_BRANCH!
if /I not "!CURRENT_BRANCH!"=="main" (
    echo [INFO] Trocando para a branch main...
    git checkout main
    if errorlevel 1 (
        echo [ERRO] Nao foi possivel trocar para a branch main.
        pause
        exit /b 1
    )
)

:: 6. Guarda o commit atual antes do pull
for /f "delims=" %%H in ('git rev-parse HEAD 2^>nul') do set "BEFORE_COMMIT=%%H"

:: 7. Limpa .git\FETCH_HEAD bloqueado (previne erro Permission denied no Windows Server)
if exist ".git\FETCH_HEAD" (
    attrib -h -r -s ".git\FETCH_HEAD" >nul 2>&1
    del /f /q ".git\FETCH_HEAD" >nul 2>&1
)

:: 8. Executa git pull origin main
echo.
echo [1/6] Baixando atualizacoes do Git ^(origin/main^)...
git pull origin main
if errorlevel 1 (
    echo.
    echo [ERRO] Falha ao executar "git pull origin main".
    echo        Os servicos NAO foram parados. Verifique o erro acima.
    pause
    exit /b 1
)

for /f "delims=" %%H in ('git rev-parse HEAD 2^>nul') do set "AFTER_COMMIT=%%H"

:: Flags de acao
set "NEED_PIP=0"
set "NEED_BACKEND=0"
set "NEED_COLLECTSTATIC=0"
set "NEED_NPM_INSTALL=0"
set "NEED_FRONTEND=0"
set "FORCE_ALL=0"

:: Se a pasta staticfiles ainda nao existir no servidor, garante o collectstatic
if not exist "backend\staticfiles" set "NEED_COLLECTSTATIC=1"

if "!BEFORE_COMMIT!"=="!AFTER_COMMIT!" (
    echo.
    echo [INFO] O servidor ja esta no commit mais recente ^(!AFTER_COMMIT:~0,7!^).
    echo.
    choice /C SN /M "Deseja forcar migrate, collectstatic, build do frontend e reinicio dos servicos mesmo assim"
    if errorlevel 2 (
        echo.
        echo [INFO] Nenhuma acao executada. Verificando status dos servicos...
        goto :CHECK_SERVICES
    )
    set "FORCE_ALL=1"
    set "NEED_BACKEND=1"
    set "NEED_COLLECTSTATIC=1"
    set "NEED_FRONTEND=1"
) else (
    echo [INFO] Atualizado de !BEFORE_COMMIT:~0,7! para !AFTER_COMMIT:~0,7!.
    echo.
    echo [2/6] Analisando arquivos alterados...
    for /f "delims=" %%F in ('git diff --name-only !BEFORE_COMMIT! !AFTER_COMMIT!') do (
        set "FILE=%%F"
        echo       - !FILE!

        if /I "!FILE!"=="backend/requirements.txt" (
            set "NEED_PIP=1"
            set "NEED_BACKEND=1"
            set "NEED_COLLECTSTATIC=1"
        )
        if /I "!FILE:~0,8!"=="backend/" (
            set "NEED_BACKEND=1"
            echo "!FILE!" | findstr /I /C:"/static/" /C:"/templates/" /C:"settings.py" /C:".css" /C:".js" /C:".svg" /C:".png" /C:".ico" >nul
            if not errorlevel 1 set "NEED_COLLECTSTATIC=1"
        )
        if /I "!FILE!"=="package.json" (
            set "NEED_NPM_INSTALL=1"
            set "NEED_FRONTEND=1"
        )
        if /I "!FILE!"=="package-lock.json" (
            set "NEED_NPM_INSTALL=1"
            set "NEED_FRONTEND=1"
        )
        if /I "!FILE:~0,4!"=="src/" (
            set "NEED_FRONTEND=1"
        )
        if /I "!FILE:~0,7!"=="public/" (
            set "NEED_FRONTEND=1"
        )
        if /I "!FILE!"=="vite.config.ts" set "NEED_FRONTEND=1"
        if /I "!FILE!"=="tsconfig.json" set "NEED_FRONTEND=1"
        if /I "!FILE!"=="index.html" set "NEED_FRONTEND=1"
    )
)

echo.
echo [RESUMO DA ANALISE]
echo   - Instalar dependencias Python ^(pip^):     !NEED_PIP!
echo   - Atualizar Backend / Migrate:             !NEED_BACKEND!
echo   - Coletar estaticos ^(collectstatic^):       !NEED_COLLECTSTATIC!
echo   - Instalar dependencias Node ^(npm^):       !NEED_NPM_INSTALL!
echo   - Build e reinicio do Frontend:            !NEED_FRONTEND!
echo.

:: 9. Dependencias Python (se requirements.txt mudou)
if "!NEED_PIP!"=="1" (
    echo [3/6] Instalando dependencias Python ^(backend\requirements.txt^)...
    "%PYTHON_BIN%" -m pip install -r backend\requirements.txt
    if errorlevel 1 (
        echo [ERRO] Falha ao instalar dependencias Python.
        pause
        exit /b 1
    )
) else (
    echo [3/6] Dependencias Python sem alteracao ^(pulado^).
)

:: 10. Migracoes Django (sempre que houver mudanca no backend ou forca total)
if "!NEED_BACKEND!"=="1" (
    echo.
    echo [4/6] Aplicando migracoes do banco de dados ^(Django migrate^)...
    "%PYTHON_BIN%" backend\manage.py migrate --noinput
    if errorlevel 1 (
        echo.
        echo [ERRO] Falha no "manage.py migrate".
        echo        Corrija o problema antes de reiniciar o backend.
        pause
        exit /b 1
    )
) else (
    echo [4/6] Backend sem alteracoes ^(migrate pulado^).
)

if "!NEED_COLLECTSTATIC!"=="1" (
    echo.
    echo [4/6] Coletando arquivos estaticos do Django ^(collectstatic^)...
    "%PYTHON_BIN%" backend\manage.py collectstatic --noinput
    if errorlevel 1 (
        echo.
        echo [ERRO] Falha no "manage.py collectstatic".
        echo        Corrija o problema antes de reiniciar o backend.
        pause
        exit /b 1
    )
) else (
    echo [4/6] Arquivos estaticos Django sem alteracao ^(collectstatic pulado^).
)

:: 11. Dependencias Node e Build do Frontend
if "!NEED_NPM_INSTALL!"=="1" (
    echo.
    echo [5/6] Instalando dependencias Node ^(npm install^)...
    call npm install
    if errorlevel 1 (
        echo [ERRO] Falha no "npm install".
        pause
        exit /b 1
    )
)

if "!NEED_FRONTEND!"=="1" (
    echo.
    echo [5/6] Compilando Frontend com NITRO_PRESET=node-server...
    set "NITRO_PRESET=node-server"
    call npm run build
    if errorlevel 1 (
        echo.
        echo [ERRO] Falha no "npm run build".
        echo        O servico .CockpitPivoFront NAO foi reiniciado para evitar indisponibilidade.
        pause
        exit /b 1
    )
) else (
    echo [5/6] Frontend sem alteracoes ^(build pulado^).
)

:: 12. Reinicio seguro dos servicos Windows
echo.
echo [6/6] Reiniciando servicos necessarios...

if "!NEED_BACKEND!"=="1" (
    echo       Reiniciando .CockpitPivoBack...
    net stop .CockpitPivoBack >nul 2>&1
    net start .CockpitPivoBack
    if errorlevel 1 (
        echo [AVISO] Nao foi possivel iniciar .CockpitPivoBack automaticamente. Verifique o Visor de Eventos.
    )
) else (
    echo       .CockpitPivoBack sem alteracoes ^(mantido em execucao^).
)

if "!NEED_FRONTEND!"=="1" (
    echo       Reiniciando .CockpitPivoFront...
    net stop .CockpitPivoFront >nul 2>&1
    net start .CockpitPivoFront
    if errorlevel 1 (
        echo [AVISO] Nao foi possivel iniciar .CockpitPivoFront automaticamente. Verifique o Visor de Eventos.
    )
) else (
    echo       .CockpitPivoFront sem alteracoes ^(mantido em execucao^).
)

:CHECK_SERVICES
echo.
echo ============================================================================
echo   STATUS FINAL DOS SERVICOS
echo ============================================================================

call :SHOW_SERVICE ".CockpitPivoBack"
call :SHOW_SERVICE ".CockpitPivoFront"
call :SHOW_SERVICE ".nexo-nginx"

echo.
echo ============================================================================
echo   ATUALIZACAO CONCLUIDA! ^(Commit atual: !AFTER_COMMIT:~0,7!^)
echo ============================================================================
echo.
pause
exit /b 0

:SHOW_SERVICE
set "SVC_NAME=%~1"
sc query "%SVC_NAME%" >nul 2>&1
if errorlevel 1 (
    echo   - %SVC_NAME%: [NAO ENCONTRADO]
    goto :eof
)
sc query "%SVC_NAME%" | find /I "RUNNING" >nul 2>&1
if not errorlevel 1 (
    echo   - %SVC_NAME%: [RUNNING - OK]
) else (
    echo   - %SVC_NAME%: [PARADO - TENTANDO INICIAR...]
    net start "%SVC_NAME%" >nul 2>&1
    sc query "%SVC_NAME%" | find /I "RUNNING" >nul 2>&1
    if not errorlevel 1 (
        echo   - %SVC_NAME%: [RUNNING - INICIADO AGORA]
    ) else (
        echo   - %SVC_NAME%: [ATENCAO - CONTINUA PARADO]
    )
)
goto :eof
