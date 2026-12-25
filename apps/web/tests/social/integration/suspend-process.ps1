# Suspends or resumes one renderer of the Chrome that a test started.
# powershell -File suspend-process.ps1 <browser pid> <renderer pid> <suspend|resume>
param([int]$BrowserPid, [int]$RendererPid, [string]$Action)
$ErrorActionPreference = 'Stop'
$found = Get-CimInstance Win32_Process -Filter "ProcessId=$RendererPid"
if (-not $found -or $found.ParentProcessId -ne $BrowserPid -or $found.CommandLine -notmatch '--type=renderer') { throw "Not a renderer of this Chrome" }
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class Suspension {
  [DllImport("ntdll.dll")] public static extern int NtSuspendProcess(IntPtr process);
  [DllImport("ntdll.dll")] public static extern int NtResumeProcess(IntPtr process);
}
'@
$handle = (Get-Process -Id $RendererPid).Handle
$result = if ($Action -eq 'suspend') { [Suspension]::NtSuspendProcess($handle) } else { [Suspension]::NtResumeProcess($handle) }
if ($result -ne 0) { throw "$Action failed: $result" }
