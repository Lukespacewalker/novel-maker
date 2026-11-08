param([ValidateSet('protect','unprotect')][string]$Mode)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
try {
  $inputBytes = [Convert]::FromBase64String([Console]::In.ReadLine())
  $entropy = [Text.Encoding]::UTF8.GetBytes('NovelMaker.credentials.v1')
  if ($Mode -eq 'protect') {
    $outputBytes = [Security.Cryptography.ProtectedData]::Protect($inputBytes, $entropy, [Security.Cryptography.DataProtectionScope]::CurrentUser)
  } else {
    $outputBytes = [Security.Cryptography.ProtectedData]::Unprotect($inputBytes, $entropy, [Security.Cryptography.DataProtectionScope]::CurrentUser)
  }
  [Console]::Out.WriteLine([Convert]::ToBase64String($outputBytes))
} catch { [Console]::Error.WriteLine('Credential vault operation failed'); exit 1 }
