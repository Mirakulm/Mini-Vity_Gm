@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0.."
if not exist "Southwind_GM4.html" (
  echo [提示] 找不到 Southwind_GM4.html，請先執行 npm run build 與 node scripts\standalone.mjs
  pause
  exit /b 1
)
echo 正在啟動《蒼嵐物語》區網四人測試控制器（僅限可信同 Wi-Fi）...
node coop\server.mjs
pause
