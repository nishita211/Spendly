# Starts Spendly's FastAPI backend with automatic reload on code changes
$backendDir = Join-Path $PSScriptRoot "backend"
Set-Location $backendDir

$pythonExe = Join-Path $backendDir ".venv\Scripts\python.exe"
if (-not (Test-Path $pythonExe)) {
  Write-Error "Backend virtual environment not found at $pythonExe"
  exit 1
}

Write-Host "Starting Spendly API on http://127.0.0.1:8000 (auto-reload enabled)..." -ForegroundColor Green
& $pythonExe -m uvicorn app.main:app --reload --reload-dir app
