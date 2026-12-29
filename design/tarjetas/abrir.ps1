# Abre Edge o Firefox sin ventana, con un perfil suyo y manejable por un puerto local, y espera; al cortar la sesión de ssh, o al aparecer <perfil>.fin,
# cierra solo lo suyo y borra el perfil. Uso: abrir.ps1 edge|firefox [puerto] [salida]
# `-Ventana`, solo en Edge: con ventana, y sin que se duerma ni calle, para que haga de el que suena (../concierto/sala_tocando.mjs)
# `salida`, solo en Firefox: por qué tarjeta suena, con su nombre de Windows; sin ella, la de por omisión
# `-Mas`, solo en Edge: más opciones de Chromium, separadas por espacios (vuelta.mjs)
param([string]$Cual = 'edge', [int]$Puerto = 9333, [string]$Salida = '', [switch]$Ventana, [string]$Mas = '')
$d = "$env:TEMP\p1\perfil-$Cual"
Remove-Item -Recurse -Force $d, "$d.fin" -ErrorAction SilentlyContinue; New-Item -ItemType Directory -Force $d | Out-Null
if ($Cual -eq 'edge') {
  $exe = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
  $a = '--headless=new', "--remote-debugging-port=$Puerto", "--user-data-dir=$d", '--no-first-run', '--use-fake-ui-for-media-stream', '--window-size=1440,900', 'about:blank'
  if ($Mas) { $a = @($Mas -split ' ' | Where-Object { $_ }) + $a }
  if ($Ventana) {
    $a = @($a | Where-Object { $_ -notlike '--headless*' -and $_ -ne 'about:blank' }) + '--autoplay-policy=no-user-gesture-required', '--enable-blink-features=AudioContextPlaybackStats',
      '--disable-features=WebRtcHideLocalIpsWithMdns', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank'
  }
} else {
  $exe = 'C:\Program Files\Mozilla Firefox\firefox.exe'
  # El micrófono, concedido sin preguntar: sin ventana no hay a quién
  'user_pref("media.navigator.permission.disabled", true);', 'user_pref("datareporting.policy.dataSubmissionEnabled", false);', 'user_pref("app.update.enabled", false);' |
    Set-Content "$d\user.js" -Encoding ascii
  if ($Salida) { "user_pref(`"media.cubeb.output_device`", `"$Salida`");" | Add-Content "$d\user.js" -Encoding ascii }
  $a = '--headless', '--no-remote', '--profile', $d, '--remote-debugging-port', $Puerto, '--width', 1440, '--height', 900, 'about:blank'
}
Start-Process $exe -ArgumentList $a
Write-Output "abierto $Cual en $Puerto"
while (-not (Test-Path "$d.fin")) { Start-Sleep 1 }
Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like "*perfil-$Cual*" -and $_.Name -match 'msedge|firefox' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep 2; Remove-Item -Recurse -Force $d, "$d.fin" -ErrorAction SilentlyContinue
Write-Output 'cerrado'
