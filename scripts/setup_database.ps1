<#
.SYNOPSIS
    تشغيل المرحلة الأولى: استيراد قاعدة البيانات وإنشاء حساب خادم Node.js.
.DESCRIPTION
    1) استيراد database/masari_db_schema_and_seed.sql (بناء 17 جدولاً + triggers + views + seed)
    2) تنفيذ database/01_server_user_and_grants.sql (إنشاء masari_server)
.PARAMETER MysqlExe
    مسار mysql.exe (افتراضياً: من PATH، أو C:\xampp\mysql\bin\mysql.exe)
.PARAMETER RootUser
    حساب الإدارة (root)
.PARAMETER RootPassword
    كلمة مرور الإدارة (اتركها فارغة للإدخال التفاعلي الآمن)
.PARAMETER ServerPassword
    كلمة مرور حساب masari_server الذي سيُنشأ
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts/setup_database.ps1
#>
[CmdletBinding()]
param(
    [string]$MysqlExe      = "",
    [string]$RootUser      = "root",
    [string]$RootPassword  = "",
    [string]$ServerPassword = "Masari_Srv#2026"
)

$ErrorActionPreference = "Stop"
$root    = Split-Path -Parent $PSScriptRoot
$schema  = Join-Path $root "database\masari_db_schema_and_seed.sql"
$grants  = Join-Path $root "database\01_server_user_and_grants.sql"

function Resolve-Mysql {
    if ($MysqlExe -and (Test-Path $MysqlExe)) { return $MysqlExe }
    $candidates = @(
        "C:\xampp\mysql\bin\mysql.exe",
        "C:\wamp64\bin\mysql\mysql8.0.31\bin\mysql.exe",
        "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe",
        "C:\laragon\bin\mysql\mysql-8.0.30-winx64\bin\mysql.exe"
    )
    foreach ($c in $candidates) { if (Test-Path $c) { return $c } }
    $cmd = Get-Command mysql.exe -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    throw "لم يتم العثور على mysql.exe. حدّد -MysqlExe أو ثبّت XAMPP / MySQL Server."
}

$mysql = Resolve-Mysql
Write-Host "==> عميل MySQL: $mysql" -ForegroundColor Cyan

if (-not (Test-Path $schema)) { throw "ملف المخطط غير موجود: $schema" }
if (-not (Test-Path $grants)) { throw "ملف الصلاحيات غير موجود: $grants" }

$env:MYSQL_PWD = $RootPassword
try {
    Write-Host "`n==> [1/2] استيراد المخطط والبيانات التأسيسية..." -ForegroundColor Yellow
    Get-Content -LiteralPath $schema -Raw -Encoding UTF8 |
        & $mysql --default-character-set=utf8mb4 -u $RootUser -t 2>&1 | Write-Host
    if ($LASTEXITCODE -ne 0) { throw "فشل استيراد المخطط (رمز الخروج $LASTEXITCODE)" }

    Write-Host "`n==> [2/2] إنشاء حساب masari_server ومنح الصلاحيات..." -ForegroundColor Yellow
    Get-Content -LiteralPath $grants -Raw -Encoding UTF8 |
        & $mysql --default-character-set=utf8mb4 -u $RootUser -t 2>&1 | Write-Host
    if ($LASTEXITCODE -ne 0) { throw "فشل إنشاء حساب الخادم (رمز الخروج $LASTEXITCODE)" }
}
finally {
    Remove-Item Env:\MYSQL_PWD -ErrorAction SilentlyContinue
}

Write-Host "`n[✔] اكتملت المرحلة الأولى بنجاح." -ForegroundColor Green
Write-Host "    قاعدة البيانات : masari_db"
Write-Host "    حساب الخادم    : masari_server@localhost / $ServerPassword"
Write-Host "    الخطوة التالية : scripts\verify_database.ps1 ثم المرحلة الثانية (Node.js)."
