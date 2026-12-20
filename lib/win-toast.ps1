# Windows toast notification helper used by the dsh-task-notifier plugin.
#
# Input is passed through the environment (not the command line) so arbitrary
# session titles / model output cannot break PowerShell quoting:
#   DSH_NOTIFY_TITLE, DSH_NOTIFY_BODY
#   DSH_NOTIFY_AUMID (optional)  - registered AppUserModelID to render as DSH
#   DSH_NOTIFY_ICON  (optional)  - raster image used as the toast banner artwork
#   DSH_NOTIFY_LAUNCH (optional) - protocol/URL opened when the toast is clicked
#   DSH_NOTIFY_ACTION (optional) - localized label for the open action button
#   DSH_NOTIFY_SOUND=1           - request the standard reminder sound
#   DSH_NOTIFY_BALLOON_WAIT_MS   - clickable balloon lifetime (500-10000 ms)
#   DSH_NOTIFY_DRY_RUN=1         - validate and print the generated XML (tests)
#
# Exit codes: 0 toast shown (or dry-run validated), 1 toast unavailable.
# A tray balloon with a click handler is attempted before giving up on older
# or policy-restricted toast stacks.

$ErrorActionPreference = 'Stop'

$title = $env:DSH_NOTIFY_TITLE
if ([string]::IsNullOrWhiteSpace($title)) { $title = 'DSH' }
$body = $env:DSH_NOTIFY_BODY
if ($null -eq $body) { $body = '' }

# XML 1.0 rejects most C0 control characters and SecurityElement::Escape does
# not remove them: one stray ESC byte would make LoadXml throw and drop the
# branded toast. Strip them before escaping (TAB/LF/CR survive and are escaped).
$controlPattern = '[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]'
$title = $title -replace $controlPattern, ' '
$body = $body -replace $controlPattern, ' '

$escapedTitle = [System.Security.SecurityElement]::Escape($title)
$escapedBody = [System.Security.SecurityElement]::Escape($body)

# Windows PowerShell's own AUMID: always registered, used as a safe fallback.
$powershellAppId = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe'
$appId = $env:DSH_NOTIFY_AUMID
if ([string]::IsNullOrWhiteSpace($appId)) {
    # Self-contained fallback: the plugin registers DSH.TaskNotifier at mount.
    # Reading it here lets already-mounted plugin code brand new toasts too.
    $dshAppId = 'DSH.TaskNotifier'
    try {
        $null = Get-ItemProperty -LiteralPath "Registry::HKEY_CURRENT_USER\Software\Classes\AppUserModelId\$dshAppId" -ErrorAction Stop
        $appId = $dshAppId
    } catch {
        $appId = $powershellAppId
    }
}

$iconPath = $env:DSH_NOTIFY_ICON
if ([string]::IsNullOrWhiteSpace($iconPath)) {
    # Fall back to the icon shipped next to this script.
    try {
        $pluginRoot = Split-Path -Parent (Split-Path -Parent $PSCommandPath)
        $candidate = Join-Path $pluginRoot 'assets\tray.ico'
        if (Test-Path -LiteralPath $candidate) { $iconPath = $candidate }
    } catch {
        $iconPath = $null
    }
}
if ([string]::IsNullOrWhiteSpace($iconPath) -or -not (Test-Path -LiteralPath $iconPath)) {
    $iconPath = $null
}

# Optional in-toast logo override; the AUMID registration controls the app
# header icon, this controls the banner artwork on builds that honor it.
# ToastGeneric appLogoOverride only accepts raster images; the tray.ico
# fallback above is for the AUMID/balloon icon, not banner artwork.
$imageXml = ''
if ($iconPath -and ($iconPath -match '\.(png|jpe?g|gif)$')) {
    try {
        $iconUri = ([System.Uri]$iconPath).AbsoluteUri
        $escapedUri = [System.Security.SecurityElement]::Escape($iconUri)
        $imageXml = "<image placement=`"appLogoOverride`" hint-crop=`"circle`" src=`"$escapedUri`"/>"
    } catch {
        $imageXml = ''
    }
}

# Optional click-through: DSH registers `dsh://` and focuses the app on open.
# The plugin always supplies both values; older callers without them keep the
# plain toast without an action button. Keep this script ASCII-only so
# Windows PowerShell 5.1 parses it correctly even without a UTF-8 BOM.
$launch = $env:DSH_NOTIFY_LAUNCH
$actionLabel = $env:DSH_NOTIFY_ACTION
if ([string]::IsNullOrWhiteSpace($actionLabel)) { $actionLabel = 'Open DSH' }
if ($null -ne $launch) { $launch = $launch -replace $controlPattern, ' ' }
if ($null -ne $actionLabel) { $actionLabel = $actionLabel -replace $controlPattern, ' ' }
$launchAttr = ''
$actionsXml = ''
if (-not [string]::IsNullOrWhiteSpace($launch)) {
    $escapedLaunch = [System.Security.SecurityElement]::Escape($launch)
    $escapedAction = [System.Security.SecurityElement]::Escape($actionLabel)
    $launchAttr = " activationType=`"protocol`" launch=`"$escapedLaunch`""
    $actionsXml = "<actions><action content=`"$escapedAction`" activationType=`"protocol`" arguments=`"$escapedLaunch`"/></actions>"
}

# Action alerts (approval/question) request the standard notification sound so
# a foreground DSH window cannot make the alert easy to miss.
$soundXml = ''
if ($env:DSH_NOTIFY_SOUND -eq '1') {
    $soundXml = '<audio src="ms-winsoundevent:Notification.Reminder" loop="false"/>'
}

$toastXml = @"
<toast$launchAttr>
  <visual>
    <binding template="ToastGeneric">
      <text>$escapedTitle</text>
      <text>$escapedBody</text>
      $imageXml
    </binding>
  </visual>
  $actionsXml
  $soundXml
</toast>
"@

# Test hook: validate the generated XML with the .NET parser and print it
# without touching WinRT or showing a notification.
if ($env:DSH_NOTIFY_DRY_RUN -eq '1') {
    try {
        $validationXml = New-Object System.Xml.XmlDocument
        $validationXml.LoadXml($toastXml)
        Write-Output 'TOAST_DRY_RUN_OK'
        Write-Output $toastXml
        exit 0
    } catch {
        [Console]::Error.WriteLine($_.Exception.Message)
        exit 1
    }
}

function Show-Toast([string]$toastAppId) {
    [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
    [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null

    $xml = New-Object Windows.Data.Xml.Dom.XmlDocument
    $xml.LoadXml($toastXml)
    $toast = [Windows.UI.Notifications.ToastNotification]::new($xml)
    $notifier = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($toastAppId)
    $notifier.Show($toast)
}

function Show-Balloon {
    Add-Type -AssemblyName System.Windows.Forms | Out-Null
    Add-Type -AssemblyName System.Drawing | Out-Null
    $icon = $null
    if ($iconPath -and $iconPath.EndsWith('.ico', [System.StringComparison]::OrdinalIgnoreCase)) {
        try { $icon = New-Object System.Drawing.Icon($iconPath) } catch { $icon = $null }
    }
    if ($null -eq $icon) { $icon = New-Object System.Drawing.Icon ([System.Drawing.SystemIcons]::Information) }
    $notifyIcon = New-Object System.Windows.Forms.NotifyIcon
    $notifyIcon.Icon = $icon
    # Shell balloon tips have legacy length limits; truncate instead of
    # letting long model/session text make ShowBalloonTip throw.
    $balloonTitle = $title
    if ($balloonTitle.Length -gt 63) { $balloonTitle = $balloonTitle.Substring(0, 60) + '...' }
    $balloonBody = $body
    if ($balloonBody.Length -gt 255) { $balloonBody = $balloonBody.Substring(0, 252) + '...' }
    $notifyIcon.BalloonTipTitle = $balloonTitle
    $notifyIcon.BalloonTipText = $balloonBody

    # A balloon click is delivered through the WinForms message loop, so the
    # script must stay alive long enough to receive BalloonTipClicked. Script
    # scope is used because event handlers do not capture function locals.
    $script:balloonLaunch = $launch
    $script:balloonClicked = $false
    $script:balloonClosed = $false
    if (-not [string]::IsNullOrWhiteSpace($script:balloonLaunch)) {
        $notifyIcon.add_BalloonTipClicked({
            $script:balloonClicked = $true
            try {
                Start-Process -FilePath $script:balloonLaunch -ErrorAction SilentlyContinue
            } catch {
                # The notification is already visible; a failed open must not
                # turn the fallback path into a dispatch failure.
            }
        })
    }
    $notifyIcon.add_BalloonTipClosed({ $script:balloonClosed = $true })
    try {
        $notifyIcon.Visible = $true
        $notifyIcon.ShowBalloonTip(5000)

        $waitMs = if ([string]::IsNullOrWhiteSpace($script:balloonLaunch)) { 1500 } else { 4000 }
        if (-not [string]::IsNullOrWhiteSpace($script:balloonLaunch) -and -not [string]::IsNullOrWhiteSpace($env:DSH_NOTIFY_BALLOON_WAIT_MS)) {
            $parsedWait = 0
            if ([int]::TryParse($env:DSH_NOTIFY_BALLOON_WAIT_MS, [ref]$parsedWait) -and $parsedWait -ge 500 -and $parsedWait -le 10000) {
                $waitMs = $parsedWait
            }
        }
        $deadline = [DateTime]::UtcNow.AddMilliseconds($waitMs)
        while (-not $script:balloonClicked -and -not $script:balloonClosed -and [DateTime]::UtcNow -lt $deadline) {
            [System.Windows.Forms.Application]::DoEvents()
            Start-Sleep -Milliseconds 80
        }
    } finally {
        $notifyIcon.Visible = $false
        $notifyIcon.Dispose()
    }
}

# Try the DSH identity first; if the app identity is unusable on this Windows
# version, retry under the guaranteed Windows PowerShell identity.
try {
    try {
        Show-Toast $appId
    } catch {
        if ($appId -eq $powershellAppId) { throw }
        Show-Toast $powershellAppId
        Write-Output 'TOAST_OK_LEGACY'
        exit 0
    }
    Write-Output 'TOAST_OK'
    exit 0
} catch {
    try {
        Show-Balloon
        Write-Output 'BALLOON_OK'
        exit 0
    } catch {
        [Console]::Error.WriteLine($_.Exception.Message)
        exit 1
    }
}
