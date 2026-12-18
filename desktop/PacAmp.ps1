# PacAmp's floating window: no border, no title bar, cut to the player's shape.
#
# It shows the built app (dist/) in Microsoft's WebView2 control. Windows' own
# PowerShell hosts it, so there is no unsigned .exe for Smart App Control to block.
# Run desktop/setup.ps1 once first. The page's half is in src/desktop/.
param([string]$DataFolder = (Join-Path $env:LOCALAPPDATA 'PacAmp'))

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

# The same address as the dev server, because it is the one registered with
# Spotify. Nothing listens there: requests are answered from dist/ below.
$Origin = 'http://127.0.0.1:5173'
$Dist = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\dist'))
$Library = Join-Path $PSScriptRoot 'webview2'
$StateFile = Join-Path $DataFolder 'window.json'
$LoginSize = New-Object System.Drawing.Size 480, 720
$ContentTypes = @{
  '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'
  '.css' = 'text/css; charset=utf-8'; '.woff' = 'font/woff'; '.woff2' = 'font/woff2'
}

function Stop-WithMessage([string]$Text) {
  [System.Windows.Forms.MessageBox]::Show($Text, 'PacAmp') | Out-Null
  exit 1
}

if (-not (Test-Path (Join-Path $Library 'Microsoft.Web.WebView2.WinForms.dll')) -or
    -not (Test-Path (Join-Path $Dist 'index.html'))) {
  Stop-WithMessage 'PacAmp is not set up yet. In the project folder, run: npm run desktop:setup'
}

# A second copy would fight the first one over the same Spotify player.
$isFirst = $false
$mutex = New-Object System.Threading.Mutex $true, 'Local\PacAmp.Player', ([ref]$isFirst)
if (-not $isFirst) { exit 0 }

Add-Type -Path (Join-Path $Library 'Microsoft.Web.WebView2.Core.dll')
Add-Type -Path (Join-Path $Library 'Microsoft.Web.WebView2.WinForms.dll')
[Microsoft.Web.WebView2.Core.CoreWebView2Environment]::SetLoaderDllFolderPath($Library)

# ------------------------------------------------------------------ position

function Read-WindowState {
  try { return Get-Content $StateFile -Raw | ConvertFrom-Json } catch { return $null }
}

function Save-WindowState {
  # Off-screen before the first layout, and centered for the Spotify login.
  if (-not $script:floating -or $form.WindowState -ne 'Normal') { return }
  New-Item -ItemType Directory -Force $DataFolder | Out-Null
  @{ x = $form.Left; y = $form.Top; pinned = $form.TopMost } |
    ConvertTo-Json | Set-Content $StateFile -Encoding UTF8
}

function Get-StartPoint($State) {
  if ($State) {
    $point = New-Object System.Drawing.Point ([int]$State.x), ([int]$State.y)
    # The title bar has to be reachable, even if a monitor was unplugged.
    $grip = New-Object System.Drawing.Rectangle $point.X, $point.Y, 200, 20
    foreach ($screen in [System.Windows.Forms.Screen]::AllScreens) {
      if ($screen.WorkingArea.Contains($grip)) { return $point }
    }
  }
  $area = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
  return New-Object System.Drawing.Point ($area.Right - 520), ($area.Top + 80)
}

$state = Read-WindowState
$script:spot = Get-StartPoint $state
$script:floating = $false

# -------------------------------------------------------------------- window

$form = New-Object System.Windows.Forms.Form
$form.Text = 'PacAmp'
$form.FormBorderStyle = 'None'
$form.MaximizeBox = $false
$form.BackColor = [System.Drawing.Color]::Black
$form.StartPosition = 'Manual'
# Waits off-screen until the page says what shape it is.
$form.Location = New-Object System.Drawing.Point -32000, -32000
$form.ClientSize = New-Object System.Drawing.Size 413, 612
$form.TopMost = [bool]($state -and $state.pinned)
$icon = Join-Path $PSScriptRoot 'pacamp.ico'
if (Test-Path $icon) { $form.Icon = New-Object System.Drawing.Icon $icon }

$view = New-Object Microsoft.Web.WebView2.WinForms.WebView2
$view.Dock = 'Fill'
$view.DefaultBackgroundColor = [System.Drawing.Color]::Black
$view.CreationProperties = New-Object Microsoft.Web.WebView2.WinForms.CoreWebView2CreationProperties
$view.CreationProperties.UserDataFolder = Join-Path $DataFolder 'WebView2'
$form.Controls.Add($view)

function Set-FloatingShape($Layout) {
  if ($Layout.width -lt 1 -or $Layout.height -lt 1) { return }
  $region = New-Object System.Drawing.Region
  $region.MakeEmpty()
  foreach ($r in $Layout.rects) {
    $region.Union((New-Object System.Drawing.Rectangle $r[0], $r[1], $r[2], $r[3]))
  }
  $form.FormBorderStyle = 'None'
  $form.ClientSize = New-Object System.Drawing.Size ([int]$Layout.width), ([int]$Layout.height)
  $form.Region = $region
  if (-not $script:floating) {
    $form.Text = 'PacAmp'
    $form.Location = $script:spot
    $script:floating = $true
  }
}

# Spotify's login is an ordinary web page, so it gets an ordinary window.
function Set-LoginShape {
  if ($script:floating) { $script:spot = $form.Location }
  $script:floating = $false
  $form.Region = $null
  $form.FormBorderStyle = 'FixedSingle'
  $form.Text = 'PacAmp - log in to Spotify'
  $form.ClientSize = $LoginSize
  $area = [System.Windows.Forms.Screen]::FromPoint($script:spot).WorkingArea
  $form.Location = New-Object System.Drawing.Point (
    [int]($area.Left + ($area.Width - $form.Width) / 2)), (
    [int][Math]::Max($area.Top, $area.Top + ($area.Height - $form.Height) / 2))
}

# ---------------------------------------------------------------------- menu

function Send-Command([hashtable]$Command) {
  $view.CoreWebView2.PostWebMessageAsJson(($Command | ConvertTo-Json -Compress))
}

function Show-Menu([double]$Size) {
  $menu = New-Object System.Windows.Forms.ContextMenu
  foreach ($choice in @(1, 'Small (original Winamp size)'), @(1.5, 'Medium'), @(2, 'Large')) {
    $item = $menu.MenuItems.Add($choice[1])
    $item.Tag = $choice[0]
    $item.RadioCheck = $true
    $item.Checked = $choice[0] -eq $Size
    $item.add_Click({ Send-Command @{ command = 'size'; value = $this.Tag } })
  }
  $menu.MenuItems.Add('-') | Out-Null
  $menu.MenuItems.Add('Switch skin').add_Click({ Send-Command @{ command = 'skin' } })
  $pin = $menu.MenuItems.Add('Always on top')
  $pin.Checked = $form.TopMost
  $pin.add_Click({ $form.TopMost = -not $form.TopMost })
  $menu.MenuItems.Add('-') | Out-Null
  $menu.MenuItems.Add('Reload').add_Click({ $view.CoreWebView2.Reload() })
  $menu.MenuItems.Add('Minimize').add_Click({ $form.WindowState = 'Minimized' })
  $menu.MenuItems.Add('Exit').add_Click({ $form.Close() })
  $menu.Show($form, $form.PointToClient([System.Windows.Forms.Cursor]::Position))
}

# -------------------------------------------------------------- page requests

function Send-DistFile($Request) {
  $path = [Uri]::UnescapeDataString(([Uri]$Request.Request.Uri).AbsolutePath).TrimStart('/')
  # "/" and Spotify's "/callback" are both the app itself.
  if (-not [IO.Path]::HasExtension($path)) { $path = 'index.html' }
  $file = [IO.Path]::GetFullPath((Join-Path $Dist $path))
  $environment = $view.CoreWebView2.Environment
  $isInside = $file.StartsWith("$Dist\", [StringComparison]::OrdinalIgnoreCase)
  if (-not $isInside -or -not (Test-Path -LiteralPath $file -PathType Leaf)) {
    $Request.Response = $environment.CreateWebResourceResponse($null, 404, 'Not Found', '')
    return
  }
  $type = $ContentTypes[[IO.Path]::GetExtension($file).ToLowerInvariant()]
  if (-not $type) { $type = 'application/octet-stream' }
  $stream = New-Object IO.MemoryStream (, [IO.File]::ReadAllBytes($file))
  $headers = "Content-Type: $type`r`nCache-Control: no-cache`r`nX-Content-Type-Options: nosniff"
  $Request.Response = $environment.CreateWebResourceResponse($stream, 200, 'OK', $headers)
}

$isApp = { param([string]$Uri) $Uri.StartsWith("$Origin/", [StringComparison]::OrdinalIgnoreCase) }

$onMessage = {
  param($sender, $message)
  # Only PacAmp's own page may steer the window, never a login page.
  if (-not (& $isApp $message.Source)) { return }
  $data = $message.WebMessageAsJson | ConvertFrom-Json
  switch ($data.type) {
    'layout' { Set-FloatingShape $data }
    # Deferred, because a menu inside a WebView2 event would block the page.
    'menu' {
      $script:menuSize = [double]$data.size
      $form.BeginInvoke([Action] { Show-Menu $script:menuSize }) | Out-Null
    }
    'minimize' { $form.WindowState = 'Minimized' }
    'quit' { $form.BeginInvoke([Action] { $form.Close() }) | Out-Null }
  }
}

$view.add_CoreWebView2InitializationCompleted({
  param($sender, $result)
  if (-not $result.IsSuccess) {
    [System.Windows.Forms.MessageBox]::Show(
      "PacAmp could not start: $($result.InitializationException.Message)", 'PacAmp') | Out-Null
    $form.Close()
    return
  }
  $core = $view.CoreWebView2
  $core.Settings.IsNonClientRegionSupportEnabled = $true # title bars drag the window
  $core.Settings.AreDevToolsEnabled = $false
  $core.Settings.IsStatusBarEnabled = $false
  $core.Settings.IsZoomControlEnabled = $false

  $core.AddWebResourceRequestedFilter("$Origin/*", 'All')
  $core.add_WebResourceRequested({ param($s, $request) Send-DistFile $request })
  $core.add_WebMessageReceived($onMessage)
  $core.add_NavigationStarting({
    param($s, $navigation)
    if (-not (& $isApp $navigation.Uri)) { Set-LoginShape }
  })
  # "Open in Spotify" belongs in the normal browser. Login pop-ups stay here.
  $core.add_NewWindowRequested({
    param($s, $request)
    if (-not (& $isApp $s.Source)) { return }
    $request.Handled = $true
    if ($request.Uri -match '^https://open\.spotify\.com/') { Start-Process $request.Uri }
  })
  $core.Navigate("$Origin/")
})

$form.add_Shown({ $view.EnsureCoreWebView2Async($null) | Out-Null })
$form.add_FormClosing({ Save-WindowState })
[System.Windows.Forms.Application]::Run($form)
$view.Dispose()
$mutex.ReleaseMutex()
