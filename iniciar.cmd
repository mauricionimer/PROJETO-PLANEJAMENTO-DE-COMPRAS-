@echo off
rem Abre a Torre de Controle de Compras: liga um servidor local e abre o navegador.
cd /d "%~dp0"
set PORTA=8765

set PY=
where python >nul 2>nul && set PY=python
if not defined PY where py >nul 2>nul && set PY=py
if not defined PY (
  echo.
  echo Python nao encontrado. Instale o Python ^(python.org^) ou abra esta pasta
  echo com qualquer servidor web local e acesse index.html.
  echo.
  pause
  exit /b 1
)

echo.
echo  Torre de Controle de Compras
echo  Abrindo http://localhost:%PORTA%/  (feche esta janela para desligar)
echo.
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:%PORTA%/"
%PY% -m http.server %PORTA% --bind 127.0.0.1
