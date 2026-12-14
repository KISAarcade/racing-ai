@echo off
title KISA Racing - Push to GitHub
cd /d "E:\KISA_racing_open"
echo.
echo ==========================================================
echo   Pushing KISA Racing to KISAceo-coder/KISA-Test ...
echo   If a GitHub sign-in window pops up, click:
echo   [Sign in with your browser]
echo ==========================================================
echo.
"F:\≈‰÷√ª∑æ≥\Git\cmd\git.exe" push -u origin main
if %errorlevel%==0 (
  echo.
  echo [OK] Upload finished! Opening GitHub Pages Settings...
  echo In browser: set Branch to [main] and click [Save].
  start "" "https://github.com/KISAceo-coder/KISA-Test/settings/pages"
) else (
  echo.
  echo [ERR] Push did not finish. Please check network or sign-in.
)
echo.
pause
