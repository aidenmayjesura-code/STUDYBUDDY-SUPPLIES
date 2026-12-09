$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$setupScript = Join-Path $projectRoot 'setup_admin.php'
$phpPath = $env:STUDYBUDDY_PHP

if (-not $phpPath) {
  $phpPath = 'C:\xampp\php\php.exe'
}
if (-not (Test-Path -LiteralPath $phpPath)) {
  throw "PHP CLI was not found at '$phpPath'. Set STUDYBUDDY_PHP to your php.exe path."
}

function ConvertTo-PlainText([System.Security.SecureString]$SecureValue) {
  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($SecureValue)
  try {
    return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
  } finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
  }
}

$securePassword = Read-Host 'Create the admin password (minimum 12 characters)' -AsSecureString
$secureConfirmation = Read-Host 'Confirm the admin password' -AsSecureString
$password = ConvertTo-PlainText $securePassword
$confirmation = ConvertTo-PlainText $secureConfirmation

try {
  if ($password -cne $confirmation) {
    throw 'The passwords do not match.'
  }
  if ($password.Length -lt 12) {
    throw 'The password must be at least 12 characters.'
  }

  $OutputEncoding = New-Object System.Text.UTF8Encoding($false)
  @{ password = $password } | ConvertTo-Json -Compress | & $phpPath $setupScript
  if ($LASTEXITCODE -ne 0) {
    throw 'Admin setup failed. See the message above.'
  }
} finally {
  $password = $null
  $confirmation = $null
  $securePassword.Dispose()
  $secureConfirmation.Dispose()
}
