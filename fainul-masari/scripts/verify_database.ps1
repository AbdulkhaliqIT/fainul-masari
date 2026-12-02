<#
.SYNOPSIS
    تشغيل استعلامات التحقق الخمسة على قاعدة masari_db وعرض النتائج.
.DESCRIPTION
    ينفّذ كل اختبار على حدة (لأن الاختبار الخامس يتضمن عبارات يفترض أن تُرفض)
    ويطبع النتيجة وحالة النجاح/الفشل المتوقعة لكل اختبار.
.PARAMETER MysqlExe
    مسار mysql.exe
.PARAMETER User
    حساب الاتصال (masari_server افتراضياً)
.PARAMETER Password
    كلمة المرور
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts/verify_database.ps1
#>
[CmdletBinding()]
param(
    [string]$MysqlExe = "",
    [string]$User     = "masari_server",
    [string]$Password = "Masari_Srv#2026"
)

$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot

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
    throw "لم يتم العثور على mysql.exe."
}

$mysql = Resolve-Mysql
$env:MYSQL_PWD = $Password

function Invoke-Test {
    param([string]$Title, [string]$Sql, [string]$Expect = "نجاح")
    Write-Host "`n============================================================" -ForegroundColor DarkGray
    Write-Host "== $Title" -ForegroundColor Cyan
    Write-Host "============================================================" -ForegroundColor DarkGray
    $out = & $mysql --default-character-set=utf8mb4 -u $User --batch --raw masari_db -e $Sql 2>&1
    $code = $LASTEXITCODE
    $out | ForEach-Object { Write-Host $_ }
    if ($Expect -eq "نجاح") {
        if ($code -eq 0) { Write-Host "--> [✔] النتيجة مطابقة للتوقع" -ForegroundColor Green }
        else { Write-Host "--> [✘] فشل غير متوقع (رمز $code)" -ForegroundColor Red }
    } else {
        if ($code -ne 0) { Write-Host "--> [✔] تم رفض العملية كما هو متوقع" -ForegroundColor Green }
        else { Write-Host "--> [✘] كان يجب رفض العملية ولم يتم" -ForegroundColor Red }
    }
}

try {
    Invoke-Test "اختبار 1: سلامة بنية قاعدة البيانات (17 جدولاً / InnoDB / utf8mb4)" @"
SELECT COUNT(*) AS total_tables,
       SUM(ENGINE='InnoDB') AS innodb_tables,
       SUM(TABLE_COLLATION LIKE 'utf8mb4%') AS utf8mb4_tables
FROM information_schema.TABLES
WHERE TABLE_SCHEMA='masari_db' AND TABLE_TYPE='BASE TABLE';
"@

    Invoke-Test "اختبار 2: المشغّل trg_after_rating_insert (إدخال تقييم ثم تراجع)" @"
START TRANSACTION;
SELECT 'قبل' AS stage, average_rating, total_ratings_count FROM drivers WHERE driver_id=1;
INSERT INTO ratings (ride_id,passenger_id,driver_id,stars,comment) VALUES (1003,2,1,4,'تقييم اختباري');
SELECT 'بعد' AS stage, average_rating, total_ratings_count FROM drivers WHERE driver_id=1;
ROLLBACK;
SELECT 'بعد-التراجع' AS stage, average_rating, total_ratings_count FROM drivers WHERE driver_id=1;
"@

    Invoke-Test "اختبار 3: العرض الذكي vw_lost_items_full_trace" @"
SELECT lost_item_id, lost_item_status, ride_id, driver_name, driver_phone, vehicle_model, vehicle_plate, vehicle_color
FROM vw_lost_items_full_trace ORDER BY reported_at DESC;
"@

    Invoke-Test "اختبار 4: العرض الذكي vw_admin_dashboard_kpis" @"
SELECT * FROM vw_admin_dashboard_kpis;
"@

    Invoke-Test "اختبار 5 (أ): منع حذف رحلة مرتبطة ببلاغات (ON DELETE RESTRICT)" "DELETE FROM rides WHERE ride_id=1003;" "رفض"

    Invoke-Test "اختبار 5 (ب): منع تقييم خارج النطاق 1..5 (CHECK)" "INSERT INTO ratings (ride_id,passenger_id,driver_id,stars) VALUES (1003,2,1,7);" "رفض"

    Invoke-Test "اختبار 5 (ج): منع تقييمين لنفس الرحلة (UNIQUE ride_id)" "INSERT INTO ratings (ride_id,passenger_id,driver_id,stars) VALUES (1001,1,1,3);" "رفض"

    Invoke-Test "اختبار 6: مشغّل مزامنة رصيد نقاط الولاء" @"
START TRANSACTION;
SELECT loyalty_points_balance FROM passengers WHERE passenger_id=1;
INSERT INTO loyalty_transactions (passenger_id,ride_id,transaction_type,points_delta,description) VALUES (1,1003,'redeem',-20,'اختبار');
SELECT loyalty_points_balance FROM passengers WHERE passenger_id=1;
ROLLBACK;
SELECT loyalty_points_balance FROM passengers WHERE passenger_id=1;
"@

    Invoke-Test "اختبار 7: الترميز والمنطقة الزمنية" @"
SELECT @@character_set_server AS charset, @@collation_server AS collation,
       @@default_storage_engine AS engine, @@time_zone AS tz;
"@
}
finally {
    Remove-Item Env:\MYSQL_PWD -ErrorAction SilentlyContinue
}
