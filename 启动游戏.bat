@echo off
chcp 65001 >nul
title 车梦工坊 CarDream
cd /d "%~dp0"

where python >nul 2>nul
if errorlevel 1 (
  echo.
  echo   未找到 Python，请先安装 Python 3 后再运行本文件。
  echo.
  pause
  exit /b 1
)

echo.
echo   车梦工坊 · 本地启动
echo   http://127.0.0.1:8765/code/index.html
echo.

start /b python -m http.server 8765 --bind 127.0.0.1
timeout /t 2 /nobreak >nul
start "" http://127.0.0.1:8765/code/index.html

echo   服务器已启动，浏览器正在打开。
echo   关闭本窗口即可停止服务器。
pause >nul
