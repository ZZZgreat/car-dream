@echo off
chcp 65001 >nul
setlocal
title 车梦工坊 CarDream
cd /d "%~dp0"

if not exist "code\index.html" (
  echo.
  echo   未找到 code\index.html，游戏文件不完整。
  echo.
  pause
  exit /b 1
)

where python >nul 2>nul
if errorlevel 1 goto NO_PYTHON

set "PORT=8765"
powershell -NoProfile -Command "exit (Get-NetTCPConnection -LocalPort 8765 -State Listen -ErrorAction SilentlyContinue) -ne $null"
if errorlevel 1 (
  echo.
  echo   端口 8765 已有服务，直接打开现有游戏地址。
  echo   http://127.0.0.1:8765/code/
  echo.
  start "" "http://127.0.0.1:8765/code/"
  pause
  exit /b 0
)

echo.
echo   车梦工坊 · 本地启动
echo   游戏地址: http://127.0.0.1:%PORT%/code/
if exist "code\assets\cars\car_t01.glb" (
  echo   3D 资产: 已启用 GLB 车辆与场景
) else (
  echo   3D 资产: 未找到 GLB，将使用程序化模型
)
echo.
echo   正在启动本地服务...
echo.

start "" /b python -m http.server %PORT% --bind 127.0.0.1 >nul 2>nul
ping 127.0.0.1 -n 3 >nul
start "" "http://127.0.0.1:%PORT%/code/"

echo   服务器已启动，浏览器正在打开。
echo   关闭本窗口即可停止服务器。
echo.
pause >nul
exit /b 0

:NO_PYTHON
echo.
echo   未找到 Python，改为打开单文件版。
echo   单文件版在 file:// 下无法读取外部 GLB，会自动使用程序化模型。
echo.
start "" "%~dp0车梦工坊.html"
pause
exit /b 0
