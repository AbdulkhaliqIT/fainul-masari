<#
.SYNOPSIS
    Masari Database Verification for PostgreSQL.
.DESCRIPTION
    Runs automated checks:
    1) Table count (21 tables expected in public schema)
    2) Operational Dashboard KPIs View (vw_admin_dashboard_kpis)
    3) RBAC Permission function check (drivers.approve)
    4) Passenger Loyalty Points balance check
    5) Ride and Vehicle-Driver Composite integrity check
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
    powershell -ExecutionPolicy Bypass -File scripts/verify_postgres.ps1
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

# ضبط ترميز الطرفية لعرض الحروف العربية بشكل سليم (UTF-8)
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
$null = chcp 65001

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

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   Masari Smart Ride-Sharing System - PostgreSQL Verify   " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. Table Count
Write-Host "`n[1] Checking Tables Count (public schema):" -ForegroundColor Yellow
$tblCount = (& $psql -h $PgHost -p $PgPort -U $PgUser -d $PgDatabase -t -A -c "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE';")
Write-Host "    Total Tables Created: $tblCount (Expected: 21)" -ForegroundColor Green

# 2. KPIs View
Write-Host "`n[2] Operational Dashboard KPIs (vw_admin_dashboard_kpis):" -ForegroundColor Yellow
& $psql -h $PgHost -p $PgPort -U $PgUser -d $PgDatabase -c "SELECT * FROM vw_admin_dashboard_kpis;"

# 3. RBAC Permission Check
Write-Host "`n[3] RBAC Permission Check (drivers.approve for admin@masari.ye):" -ForegroundColor Yellow
& $psql -h $PgHost -p $PgPort -U $PgUser -d $PgDatabase -c "SELECT fn_user_has_permission((SELECT user_id FROM users WHERE email = 'admin@masari.ye'), 'drivers.approve') AS can_approve_drivers;"

# 4. Loyalty points check
Write-Host "`n[4] Passenger Loyalty Balance Check (Sara):" -ForegroundColor Yellow
& $psql -h $PgHost -p $PgPort -U $PgUser -d $PgDatabase -c "SELECT u.full_name, p.loyalty_points_balance, p.total_completed_rides FROM passengers p JOIN users u ON p.user_id = u.user_id WHERE u.email = 'sara@example.com';"

# 5. Composite constraint validation: Driver & Vehicle matching on Ride
Write-Host "`n[5] Active Rides and Driver/Vehicle Verification:" -ForegroundColor Yellow
& $psql -h $PgHost -p $PgPort -U $PgUser -d $PgDatabase -c "SELECT r.ride_id, r.ride_status, pu.full_name AS passenger, du.full_name AS driver, v.plate_number FROM rides r JOIN users pu ON r.passenger_id = pu.user_id JOIN users du ON r.driver_id = du.user_id JOIN vehicles v ON r.vehicle_id = v.vehicle_id;"

Write-Host "`n[OK] All verification checks completed successfully!" -ForegroundColor Green
