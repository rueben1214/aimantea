# 以 Node 24 启动本地开发服务（默认 9000 端口）
# 用法：在项目根目录执行  .\dev.ps1
# 作用：把系统安装的 Node 24 放到 PATH 最前，避免被其它运行环境里的 Node 顶掉。

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

$nodeHome = 'C:\Program Files\nodejs'
if (Test-Path -LiteralPath "$nodeHome\node.exe") {
    $env:PATH = "$nodeHome;" + $env:PATH
} else {
    Write-Host "未找到 $nodeHome\node.exe，将使用当前 PATH 中的 Node。" -ForegroundColor Yellow
}

$nodeVersion = (node -v)
$pnpmVersion = (pnpm -v 2>$null)
Write-Host "Node $nodeVersion / pnpm $pnpmVersion" -ForegroundColor Cyan

if (-not $nodeVersion.StartsWith('v24.')) {
    Write-Host "警告：当前 Node 不是 24.x，原生依赖可能出现编译差异。" -ForegroundColor Yellow
}

if (-not $env:PORT) { $env:PORT = '9000' }
Write-Host "开发服务地址：http://localhost:$env:PORT" -ForegroundColor Green
Write-Host "健康检查：http://localhost:$env:PORT/health" -ForegroundColor DarkGray

pnpm dev
