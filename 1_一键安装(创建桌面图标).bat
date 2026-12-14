@echo off
title KISA Racing - 一键安装
echo.
echo ==========================================================
echo    KISA RACING AI 竞速之王 - 一键安装
echo ==========================================================
echo.
echo [1/2] 正在创建桌面快捷方式...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $desk = [Environment]::GetFolderPath('Desktop'); $lnk = $ws.CreateShortcut((Join-Path $desk 'KISA_Racing.lnk')); $lnk.TargetPath = (Join-Path '%~dp0' '2_开始游戏.bat'); $lnk.WorkingDirectory = '%~dp0'; $lnk.Save()"
if %errorlevel%==0 (
  echo [OK] 已在桌面创建快捷方式: KISA_Racing
) else (
  echo [提示] 直接双击本文件夹里的 2_开始游戏.bat 即可游玩
)
echo.
echo [2/2] 安装完成！按任意键立即启动游戏...
pause >nul
call "%~dp02_开始游戏.bat"
