@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动我的智能财务台账工作台...
python server.py --open
pause
