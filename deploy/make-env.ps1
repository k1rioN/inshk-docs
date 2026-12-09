<#
  Создаёт .env для запуска в Docker: случайный пароль БД и секретный ключ Django.
  Запуск из корня проекта:
    powershell -ExecutionPolicy Bypass -File deploy\make-env.ps1
  Чтобы сайт открывался с других компьютеров сети, передайте IP этого компьютера:
    powershell -ExecutionPolicy Bypass -File deploy\make-env.ps1 -HostAddress 192.168.1.50
  Существующий .env не перезаписывается: удалите его сами, если нужен новый.
#>
param([string]$HostAddress = "", [int]$Port = 8080)

$root = Split-Path -Parent $PSScriptRoot
$envPath = Join-Path $root ".env"
if (Test-Path $envPath) { Write-Host ".env уже есть — не трогаю. Удалите его, если нужен новый."; exit 1 }

function New-Secret([int]$bytes) {
  $buf = New-Object byte[] $bytes
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($buf)
  ([Convert]::ToBase64String($buf)).Replace('+', '-').Replace('/', '_').TrimEnd('=')
}

$hosts = "localhost,127.0.0.1"
$origins = "http://localhost:$Port,http://127.0.0.1:$Port"
if ($HostAddress) { $hosts += ",$HostAddress"; $origins += ",http://${HostAddress}:$Port" }

$text = (Get-Content (Join-Path $root ".env.example") -Encoding UTF8) | ForEach-Object {
  switch -Regex ($_) {
    '^POSTGRES_PASSWORD=' { "POSTGRES_PASSWORD=$(New-Secret 24)"; break }
    '^DJANGO_SECRET_KEY=' { "DJANGO_SECRET_KEY=$(New-Secret 48)"; break }
    '^DJANGO_ALLOWED_HOSTS=' { "DJANGO_ALLOWED_HOSTS=$hosts"; break }
    '^DJANGO_CSRF_TRUSTED_ORIGINS=' { "DJANGO_CSRF_TRUSTED_ORIGINS=$origins"; break }
    '^WEB_PORT=' { "WEB_PORT=$Port"; break }
    default { $_ }
  }
}
# UTF-8 без BOM: docker compose не понимает BOM в первой строке.
[IO.File]::WriteAllText($envPath, ($text -join "`n") + "`n", (New-Object Text.UTF8Encoding($false)))
Write-Host "Готово: .env создан. Адрес сайта: http://localhost:$Port" $(if ($HostAddress) { "и http://${HostAddress}:$Port" })
