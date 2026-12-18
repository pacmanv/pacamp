# Prepares PacAmp's floating window. Run it with: npm run desktop:setup
#
#   1. Downloads Microsoft's WebView2 control from nuget.org, if it is missing.
#   2. Creates the PacAmp shortcut in the project folder.
$ErrorActionPreference = 'Stop'

$Version = '1.0.4402.50'
$Sha256 = 'CE932A5FC2E49A050839434EEC3D31F8FF0B7CB8E2FFCC79CB541B256F4B1F2B'
$Url = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$Version/microsoft.web.webview2.$Version.nupkg"
$Files = @(
  'lib\net462\Microsoft.Web.WebView2.Core.dll'
  'lib\net462\Microsoft.Web.WebView2.WinForms.dll'
  'runtimes\win-x64\native\WebView2Loader.dll'
)
$Project = Split-Path $PSScriptRoot -Parent
$Library = Join-Path $PSScriptRoot 'webview2'

function Install-WebView2 {
  $work = Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid())
  New-Item -ItemType Directory $work, $Library -Force | Out-Null
  try {
    $package = Join-Path $work 'package.zip'
    Invoke-WebRequest $Url -OutFile $package -UseBasicParsing
    if ((Get-FileHash $package -Algorithm SHA256).Hash -ne $Sha256) {
      throw 'The WebView2 package is not the expected file.'
    }
    Expand-Archive $package (Join-Path $work 'files')
    foreach ($file in $Files) {
      $source = Join-Path (Join-Path $work 'files') $file
      $signature = Get-AuthenticodeSignature $source
      if ($signature.Status -ne 'Valid' -or
          $signature.SignerCertificate.Subject -notmatch 'O=Microsoft Corporation') {
        throw "$file is not signed by Microsoft."
      }
      Copy-Item $source $Library -Force
    }
  } finally {
    Remove-Item $work -Recurse -Force
  }
}

function New-PacAmpShortcut {
  $script = Join-Path $PSScriptRoot 'PacAmp.ps1'
  $shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $Project 'PacAmp.lnk'))
  $shortcut.TargetPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
  # RemoteSigned applies to this one process: local scripts run, downloaded ones do not.
  $shortcut.Arguments = "-NoProfile -STA -WindowStyle Hidden -ExecutionPolicy RemoteSigned -File `"$script`""
  $shortcut.WorkingDirectory = $Project
  $shortcut.IconLocation = Join-Path $PSScriptRoot 'pacamp.ico'
  $shortcut.WindowStyle = 7 # minimized, so the console does not flash
  $shortcut.Description = 'PacAmp'
  $shortcut.Save()
}

$missing = $Files | Where-Object { -not (Test-Path (Join-Path $Library (Split-Path $_ -Leaf))) }
if ($missing) { Install-WebView2 }
New-PacAmpShortcut
Write-Output 'Ready. Double-click PacAmp in the project folder.'
