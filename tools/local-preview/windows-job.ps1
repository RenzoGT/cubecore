$ErrorActionPreference = 'Stop'

try {
    Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;

public static class PreviewJob {
    [StructLayout(LayoutKind.Sequential)]
    struct Limits {
        public long ProcessTime, JobTime;
        public uint Flags;
        public UIntPtr MinimumWorkingSet, MaximumWorkingSet;
        public uint ActiveProcesses;
        public UIntPtr Affinity;
        public uint Priority, Scheduling;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct IoCounters {
        public ulong Read, Write, Other, ReadBytes, WriteBytes, OtherBytes;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct ExtendedLimits {
        public Limits Basic;
        public IoCounters Io;
        public UIntPtr ProcessMemory, JobMemory, PeakProcessMemory, PeakJobMemory;
    }

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern IntPtr CreateJobObject(IntPtr attributes, IntPtr name);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool SetInformationJobObject(IntPtr job, int kind, ref ExtendedLimits info, int size);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll")]
    static extern IntPtr GetCurrentProcess();
    [DllImport("kernel32.dll")]
    static extern bool CloseHandle(IntPtr handle);

    public static void OwnProcessTree() {
        // The anonymous, non-inheritable handle belongs to this helper alone.
        IntPtr job = CreateJobObject(IntPtr.Zero, IntPtr.Zero);
        if (job == IntPtr.Zero) throw new Win32Exception();
        var info = new ExtendedLimits();
        info.Basic.Flags = 0x2000; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        if (!SetInformationJobObject(job, 9, ref info, Marshal.SizeOf(info)) ||
            !AssignProcessToJobObject(job, GetCurrentProcess())) {
            int error = Marshal.GetLastWin32Error();
            CloseHandle(job);
            throw new Win32Exception(error);
        }
        // Windows closes the handle on helper exit or termination.
    }

    public static string Arguments(string[] args) {
        var result = new StringBuilder();
        foreach (string arg in args) {
            if (result.Length > 0) result.Append(' ');
            if (arg.Length > 0 && arg.IndexOfAny(new[] {' ', '\t', '"'}) < 0) {
                result.Append(arg);
                continue;
            }
            result.Append('"');
            int slashes = 0;
            foreach (char ch in arg) {
                if (ch == '\\') { slashes++; continue; }
                result.Append('\\', ch == '"' ? slashes * 2 + 1 : slashes);
                result.Append(ch);
                slashes = 0;
            }
            result.Append('\\', slashes * 2).Append('"');
        }
        return result.ToString();
    }
}
'@
    [PreviewJob]::OwnProcessTree()
} catch {
    [Console]::Error.WriteLine('CUBECORE_PREVIEW_JOB_FAILED')
    [Environment]::Exit(125)
}

[Console]::InputEncoding = [Text.Encoding]::UTF8
$inputJson = [Console]::In.ReadToEnd()
if (!$inputJson) { [Environment]::Exit(0) }
try {
    $command = ConvertFrom-Json -InputObject $inputJson
    $info = New-Object System.Diagnostics.ProcessStartInfo
    $info.FileName = $command.executable
    $info.Arguments = [PreviewJob]::Arguments([string[]]$command.arguments)
    $info.WorkingDirectory = [Environment]::CurrentDirectory
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardError = $true
    $child = [Diagnostics.Process]::Start($info)
    $stdout = $child.StandardOutput.BaseStream.CopyToAsync([Console]::OpenStandardOutput())
    $stderr = $child.StandardError.BaseStream.CopyToAsync([Console]::OpenStandardError())
    $child.WaitForExit()
    [Threading.Tasks.Task]::WaitAll([Threading.Tasks.Task[]]@($stdout, $stderr))
    [Environment]::Exit($child.ExitCode)
} catch {
    if ($_.Exception.GetBaseException() -is [ComponentModel.Win32Exception]) {
        switch ($_.Exception.GetBaseException().NativeErrorCode) {
            2 { [Console]::Error.WriteLine('CUBECORE_PREVIEW_SPAWN_MISSING') }
            5 { [Console]::Error.WriteLine('CUBECORE_PREVIEW_SPAWN_DENIED') }
        }
    }
    [Environment]::Exit(126)
}
