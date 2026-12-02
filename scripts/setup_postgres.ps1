<#
.SYNOPSIS
    Masari Database Setup for PostgreSQL.
.DESCRIPTION
    1) Locates psql.exe
    2) Creates masari_db database if it does not exist (UTF8)
    3) Imports database/masari_postgres_schema_and_seed.sql
.PARAMETER PsqlExe
    Path to psql.exe (optional, auto-detected)
.PARAMETER PgUser
    PostgreSQL user (default: postgres)
.PARAMETER PgHost
    PostgreSQL host (default: localhost)
.PARAMETER PgPort
    PostgreSQL port (default: 5432)
.PARAMETER PgDatabase
    Database name (default: masari_db)
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts/setup_postgres.ps1
#>
[CmdletBinding()]
param(
    [string]$PsqlExe     = "",
    [string]$PgUser      = "postgres",
    [string]$PgPassword  = "",
    [string]$PgHost      = "127.0.0.1",
    [int]$PgPort         = 5432,
    [string]$PgDatabase  = "masari_db"
)

if ($PgPassword) { $env:PGPASSWORD = $PgPassword }

$ErrorActionPreference = "Stop"
$root   = Split-Path -Parent $PSScriptRoot
$schema = Join-Path $root "database\masari_postgres_schema_and_seed.sql"

function Resolve-Psql {
    if ($PsqlExe -and (Test-Path $PsqlExe)) { return $PsqlExe }
    $candidates = @(
        "C:\Program Files\PostgreSQL\18\bin\psql.exe",
        "C:\Program Files\PostgreSQL\17\bin\psql.exe",
        "C:\Program Files\PostgreSQL\16\bin\psql.exe",
        "C:\Program Files\PostgreSQL\15\bin\psql.exe",
        "C:\Program Files\PostgreSQL\14\bin\psql.exe"
    )
    foreach ($c in $candidates) { if (Test-Path $c) { return $c } }
    $cmd = Get-Command psql.exe -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    throw "psql.exe not found. Please ensure PostgreSQL is installed or provide -PsqlExe."
}

$psql = Resolve-Psql
Write-Host "==> PostgreSQL Client: $psql" -ForegroundColor Cyan

if (-not (Test-Path $schema)) { throw "Schema file not found: $schema" }

Write-Host "`n==> [1/2] Checking database '$PgDatabase'..." -ForegroundColor Yellow
$dbExists = & $psql -h $PgHost -p $PgPort -U $PgUser -d postgres -t -A -c "SELECT 1 FROM pg_database WHERE datname='$PgDatabase';" 2>&1
if ($dbExists -notmatch "1") {
    Write-Host "    Creating database '$PgDatabase' (UTF8)..." -ForegroundColor Gray
    & $psql -h $PgHost -p $PgPort -U $PgUser -d postgres -c "CREATE DATABASE $PgDatabase WITH ENCODING 'UTF8';"
} else {
    Write-Host "    Database '$PgDatabase' already exists." -ForegroundColor Green
}

Write-Host "`n==> [2/2] Importing schema, RBAC, triggers, and seed data..." -ForegroundColor Yellow
& $psql -h $PgHost -p $PgPort -U $PgUser -d $PgDatabase -v ON_ERROR_STOP=1 -f $schema

if ($LASTEXITCODE -ne 0) {
    throw "Error importing schema (exit code: $LASTEXITCODE)"
}

Write-Host "`n[OK] Masari database setup completed successfully!" -ForegroundColor Green
Write-Host "     Database : $PgDatabase on ${PgHost}:${PgPort}"
Write-Host "     Next step: Run 'scripts\verify_postgres.ps1'"
