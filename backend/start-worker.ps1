$ErrorActionPreference = 'Stop'
docker compose -f (Join-Path $PSScriptRoot 'compose.redis.yaml') up -d --wait worker
exit $LASTEXITCODE
