param([Parameter(Mandatory=$true)][string]$LockPath)
$ErrorActionPreference = 'Stop'
try {
  $handle = [System.IO.File]::Open($LockPath, [System.IO.FileMode]::OpenOrCreate, [System.IO.FileAccess]::ReadWrite, [System.IO.FileShare]::None)
} catch { [Console]::Out.WriteLine('LOCKED'); [Console]::Out.Flush(); exit 2 }
try {
  [Console]::Out.WriteLine('READY'); [Console]::Out.Flush()
  [Console]::In.ReadLine() | Out-Null
} finally { $handle.Dispose() }
