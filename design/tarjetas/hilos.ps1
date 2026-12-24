# Lo que gasta cada hilo de los procesos cuya línea de órdenes lleva un texto, en tanto por ciento de un núcleo: para el hilo del sonido, donde no hay /proc.
# Uso: hilos.ps1 <trozo> [segundos]
param([string]$Trozo = 'perfil-', [int]$Seg = 8)
Add-Type -TypeDefinition @"
using System;using System.Runtime.InteropServices;
public class H{[DllImport("kernel32")]static extern IntPtr OpenThread(int a,bool h,int id);[DllImport("kernel32")]static extern bool CloseHandle(IntPtr h);
[DllImport("kernel32")]static extern int GetThreadDescription(IntPtr h,out IntPtr p);[DllImport("kernel32")]static extern bool GetThreadTimes(IntPtr h,out long c,out long e,out long k,out long u);
public static string Nombre(int id){var h=OpenThread(0x0800,false,id);if(h==IntPtr.Zero)return"";IntPtr p;string s="";if(GetThreadDescription(h,out p)>=0)s=Marshal.PtrToStringUni(p);CloseHandle(h);return s;}
public static long Tiempo(int id){var h=OpenThread(0x0800,false,id);if(h==IntPtr.Zero)return 0;long c,e,k=0,u=0;GetThreadTimes(h,out c,out e,out k,out u);CloseHandle(h);return k+u;}}
"@
$ids = Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like "*$Trozo*" -and $_.Name -match 'msedge|firefox|electron' } | ForEach-Object { $_.ProcessId }
$antes = @{}; foreach ($p in $ids) { foreach ($t in (Get-Process -Id $p -ErrorAction SilentlyContinue).Threads) { $antes[$t.Id] = [H]::Tiempo($t.Id) } }
$r = [Diagnostics.Stopwatch]::StartNew(); Start-Sleep $Seg; $pasa = $r.Elapsed.Ticks
$antes.Keys | ForEach-Object { [pscustomobject]@{ n = [H]::Nombre($_); g = 100 * ([H]::Tiempo($_) - $antes[$_]) / $pasa } } | Sort-Object g -Descending | Select-Object -First 8 |
  ForEach-Object { 'HILO {0:N1} {1}' -f $_.g, $_.n }
'EQUIPO ' + (Get-CimInstance Win32_Processor).LoadPercentage + ' % en total'
