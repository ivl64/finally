# Stop and remove the FinAlly container. The data volume is preserved.
$ErrorActionPreference = "SilentlyContinue"

$Container = "finally"

docker stop $Container *> $null
docker rm $Container *> $null

Write-Host "FinAlly stopped. Your data is preserved in the 'finally-data' Docker volume."
