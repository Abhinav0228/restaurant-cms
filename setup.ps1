# One-time local setup for Restaurant CMS (Windows).
#  - creates a PostgreSQL role + database for the app on your local server
#  - stores the connection string in .NET user-secrets (never in the repo)
#  - creates the first EF Core migration and applies it
#  - installs frontend packages, initialises git, opens VS Code
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
Start-Transcript -Path (Join-Path $root 'setup-log.txt') -Force | Out-Null

function Step($text) { Write-Host "`n== $text" -ForegroundColor Cyan }

# ---------- PostgreSQL ----------
$pgBin = Get-ChildItem 'C:\Program Files\PostgreSQL' -Directory | Sort-Object { [int]$_.Name } -Descending |
    ForEach-Object { Join-Path $_.FullName 'bin' } | Where-Object { Test-Path (Join-Path $_ 'psql.exe') } | Select-Object -First 1
if (-not $pgBin) { throw 'Could not find psql.exe under C:\Program Files\PostgreSQL' }
$psql = Join-Path $pgBin 'psql.exe'

Step 'PostgreSQL: create the app role and database'
$secure = Read-Host "Password for your local 'postgres' superuser (input hidden)" -AsSecureString
$env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
& $psql -U postgres -h localhost -tAc 'select 1' | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Could not sign in as postgres. Check the password and run setup again.' }

$chars = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
$appPassword = -join (1..24 | ForEach-Object { $chars[(Get-Random -Maximum $chars.Length)] })

$roleOut = & $psql -U postgres -h localhost -tAc "select 1 from pg_roles where rolname='restaurant_app'"
$roleExists = "$roleOut".Trim()
if ($roleExists -eq '1') {
    & $psql -U postgres -h localhost -c "alter role restaurant_app with login password '$appPassword'" | Out-Null
} else {
    & $psql -U postgres -h localhost -c "create role restaurant_app with login password '$appPassword'" | Out-Null
}
$dbOut = & $psql -U postgres -h localhost -tAc "select 1 from pg_database where datname='restaurant_cms'"
$dbExists = "$dbOut".Trim()
if ($dbExists -ne '1') {
    & $psql -U postgres -h localhost -c 'create database restaurant_cms owner restaurant_app' | Out-Null
}
Remove-Item Env:PGPASSWORD
Write-Host 'Role restaurant_app and database restaurant_cms are ready.'

Step 'Backend: store the connection string in user-secrets'
$conn = "Host=localhost;Port=5432;Database=restaurant_cms;Username=restaurant_app;Password=$appPassword"
dotnet user-secrets set 'ConnectionStrings:Postgres' $conn --project (Join-Path $root 'backend\src\RestaurantCms.Api') | Out-Null
Write-Host 'Saved (dotnet user-secrets list --project backend\src\RestaurantCms.Api shows it).'

Step 'Backend: EF Core tools, first migration, update database'
Push-Location (Join-Path $root 'backend')
dotnet tool restore
if (-not (Test-Path 'src\RestaurantCms.Infrastructure\Persistence\Migrations')) {
    dotnet ef migrations add InitialCreate --project src/RestaurantCms.Infrastructure --startup-project src/RestaurantCms.Api --output-dir Persistence/Migrations
    if ($LASTEXITCODE -ne 0) { throw 'Creating the migration failed.' }
}
$env:ASPNETCORE_ENVIRONMENT = 'Development'
dotnet ef database update --project src/RestaurantCms.Infrastructure --startup-project src/RestaurantCms.Api
if ($LASTEXITCODE -ne 0) { throw 'Applying the migration failed.' }
Pop-Location

Step 'Frontend: install packages'
Push-Location (Join-Path $root 'frontend')
npm ci
if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' }
Pop-Location

Step 'Git'
Push-Location $root
if (-not (Test-Path '.git')) { git init -b main | Out-Null; Write-Host 'Initialised an empty git repository (nothing committed yet).' }
else { Write-Host 'Git repository already exists.' }
Pop-Location

Step 'Done. Opening VS Code'
Stop-Transcript | Out-Null
code $root
Write-Host "`nIn VS Code: Run and Debug -> 'Full stack (API + Web)'. Staff sign-in: admin@restaurant.local / ChangeMe!123" -ForegroundColor Green
Read-Host 'Press Enter to close this window'
