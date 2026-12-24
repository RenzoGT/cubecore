# Samples what one Chrome window presents, from outside the page.
# powershell -File capture.ps1 <browser pid> <milliseconds>
# Prints "ready", then one line per colour change: <epoch ms> <rrggbb>, then "end <samples> <longest gap ms>".
param([int]$BrowserPid, [int]$Milliseconds)
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System; using System.Drawing; using System.Runtime.InteropServices; using System.Text;
public static class WindowCapture {
  delegate bool Each(IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each e, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr w, out uint p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr w);
  [DllImport("user32.dll")] static extern int GetClassName(IntPtr w, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr w, out R r);
  [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr w, IntPtr dc, uint f);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  struct R { public int L, T, Rt, B; }
  static long Now() { return (DateTime.UtcNow.Ticks - 621355968000000000L) / 10000; }
  public static void Run(int pid, int ms) {
    SetProcessDPIAware();
    IntPtr found = IntPtr.Zero; int best = 0;
    EnumWindows((w, l) => { uint p; GetWindowThreadProcessId(w, out p); var s = new StringBuilder(64); GetClassName(w, s, 64); R r; GetWindowRect(w, out r); int area = (r.Rt - r.L) * (r.B - r.T);
      if (p == pid && IsWindowVisible(w) && s.ToString() == "Chrome_WidgetWin_1" && area > best) { best = area; found = w; } return true; }, IntPtr.Zero);
    if (found == IntPtr.Zero) { Console.WriteLine("no window"); return; }
    R rect; GetWindowRect(found, out rect); int W = rect.Rt - rect.L, H = rect.B - rect.T;
    using (var image = new Bitmap(W, H)) using (var g = Graphics.FromImage(image)) {
      Console.WriteLine("ready " + W + "x" + H); Console.Out.Flush();
      long end = Now() + ms, last = Now(), gap = 0; int n = 0; string before = "";
      while (Now() < end) {
        IntPtr dc = g.GetHdc(); bool ok = PrintWindow(found, dc, 2); g.ReleaseHdc(dc);
        long t = Now(); n++; if (t - last > gap) gap = t - last; last = t;
        var c = image.GetPixel(W / 2, H * 2 / 3); string now = ok ? c.R.ToString("x2") + c.G.ToString("x2") + c.B.ToString("x2") : "failed";
        if (now != before) { Console.WriteLine(t + " " + now); before = now; }
      }
      Console.WriteLine("end " + n + " " + gap);
    }
  }
}
'@
[WindowCapture]::Run($BrowserPid, $Milliseconds)
