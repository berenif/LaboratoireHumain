@echo off
setlocal
cd /d "%~dp0"
where.exe node.exe >nul 2>nul
if errorlevel 1 (
  echo Installez Node.js 22.13 ou une version plus recente.
  pause
  exit /b 1
)
if not exist "web\dist\duel-ui.js" (
  echo Premiere ouverture - installation des dependances et construction du laboratoire
  call npm.cmd ci
  if errorlevel 1 goto failed
  call npm.cmd run build
  if errorlevel 1 goto failed
)
echo Laboratoire Humain - http://127.0.0.1:5185/
echo Fermez cette fenetre pour arreter le serveur.
node.exe scripts\preview-reprise.mjs %*
if errorlevel 1 goto failed
exit /b 0
:failed
echo Echec du demarrage. Verifiez la sortie ci-dessus, puis relancez Lancer.cmd.
pause
exit /b 1
