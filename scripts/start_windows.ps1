# Build (if needed) and run the FinAlly container on Windows.
# Idempotent: safe to run repeatedly. Pass -Build to force a rebuild,
# -Open to open the browser when the app is up.
param(
    [switch]$Build,
    [switch]$Open
)

$ErrorActionPreference = "Stop"

$Image = "finally"
$Container = "finally"
$Port = 8000
$Volume = "finally-data"

$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

if (-not (Test-Path ".env")) {
    Write-Host "No .env file found. Copy .env.example to .env and add your keys:"
    Write-Host "  Copy-Item .env.example .env"
    exit 1
}

docker image inspect $Image *> $null
$imageExists = $LASTEXITCODE -eq 0

if ($Build -or -not $imageExists) {
    Write-Host "Building $Image image..."
    docker build -t $Image .
}

# Remove any existing container so this stays idempotent
docker rm -f $Container *> $null

docker run -d `
    --name $Container `
    -v "${Volume}:/app/db" `
    -p "${Port}:8000" `
    --env-file .env `
    $Image *> $null

Write-Host "FinAlly is running at http://localhost:$Port"

if ($Open) {
    Start-Process "http://localhost:$Port"
}
