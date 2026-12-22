// PakerSensors — pomocnik programu „Monitor by Paker” (Windows).
// Czyta czujniki biblioteką LibreHardwareMonitorLib (MPL-2.0, https://github.com/LibreHardwareMonitor/LibreHardwareMonitor)
// i wysyła je jako wiersze JSON przez nazwany potok utworzony przez program. Niczego nie zapisuje na dysku ani nie łączy się z siecią.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.IO.Pipes;
using System.Security.Principal;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using LibreHardwareMonitor.Hardware;

internal static class Program
{
    private static readonly Regex PipeName = new Regex("^paker-monitor-[0-9a-f]{16,64}$", RegexOptions.Compiled);

    private static string Esc(string s)
    {
        var sb = new StringBuilder(s.Length + 2);
        sb.Append('"');
        foreach (char c in s)
        {
            if (c == '"' || c == '\\') { sb.Append('\\').Append(c); }
            else if (c < 0x20) { sb.Append(' '); }
            else { sb.Append(c); }
        }
        return sb.Append('"').ToString();
    }

    private static void Collect(IHardware hw, StringBuilder sb, ref bool first, ref bool cpuTemp)
    {
        hw.Update();
        foreach (ISensor s in hw.Sensors)
        {
            if (!s.Value.HasValue) continue;
            float v = s.Value.Value;
            if (float.IsNaN(v) || float.IsInfinity(v)) continue;
            if (hw.HardwareType == HardwareType.Cpu && s.SensorType == SensorType.Temperature && v > 0) cpuTemp = true;
            if (!first) sb.Append(',');
            first = false;
            sb.Append('[').Append(Esc(s.Identifier.ToString())).Append(',')
              .Append(Esc(hw.Name)).Append(',')
              .Append(Esc(hw.HardwareType.ToString())).Append(',')
              .Append(Esc(s.SensorType.ToString())).Append(',')
              .Append(Esc(s.Name)).Append(',')
              .Append(v.ToString("R", CultureInfo.InvariantCulture)).Append(']');
        }
        foreach (IHardware sub in hw.SubHardware) Collect(sub, sb, ref first, ref cpuTemp);
    }

    private static bool ParentAlive(int pid)
    {
        if (pid <= 0) return true;
        try { return !Process.GetProcessById(pid).HasExited; }
        catch (Exception) { return false; }
    }

    private static int Main(string[] args)
    {
        string pipe = null;
        int interval = 1000, parent = 0;
        for (int i = 0; i + 1 < args.Length; i += 2)
        {
            if (args[i] == "--pipe") pipe = args[i + 1];
            else if (args[i] == "--interval") int.TryParse(args[i + 1], out interval);
            else if (args[i] == "--parent") int.TryParse(args[i + 1], out parent);
        }
        if (pipe == null || !PipeName.IsMatch(pipe)) return 2;
        if (interval < 500) interval = 500;
        if (interval > 10000) interval = 10000;

        bool admin = false;
        try { admin = new WindowsPrincipal(WindowsIdentity.GetCurrent()).IsInRole(WindowsBuiltInRole.Administrator); } catch (Exception) { }

        var computer = new Computer
        {
            IsCpuEnabled = true,
            IsGpuEnabled = true,
            IsMemoryEnabled = true,
            IsMotherboardEnabled = true,
            IsStorageEnabled = true,
            IsControllerEnabled = true,
            IsBatteryEnabled = true,
            IsNetworkEnabled = true,
        };
        try { computer.Open(); } catch (Exception) { /* działamy z tym, co się da */ }

        try
        {
            using (var client = new NamedPipeClientStream(".", pipe, PipeDirection.Out))
            {
                client.Connect(8000);
                using (var w = new StreamWriter(client, new UTF8Encoding(false)) { AutoFlush = true, NewLine = "\n" })
                {
                    // opis sprzętu i liczniki systemu czyta osobny wątek, żeby nie opóźniały czujników
                    string info = null, extra = "", cpuName = "CPU";
                    bool sent = false;
                    foreach (IHardware hw in computer.Hardware) if (hw.HardwareType == HardwareType.Cpu) { cpuName = hw.Name; break; }
                    var side = new Thread(() =>
                    {
                        try { Volatile.Write(ref info, HardwareInfo.Json(Esc)); } catch (Exception) { Volatile.Write(ref info, "{}"); }
                        while (true)
                        {
                            try { Volatile.Write(ref extra, HardwareInfo.Counters(Esc).Replace("\"@cpu\"", Esc(cpuName))); } catch (Exception) { }
                            Thread.Sleep(Math.Max(interval, 2000));
                        }
                    }) { IsBackground = true };
                    side.SetApartmentState(ApartmentState.MTA);
                    side.Start();
                    while (ParentAlive(parent))
                    {
                        var sb = new StringBuilder(16384);
                        bool first = true, cpuTemp = false;
                        foreach (IHardware hw in computer.Hardware)
                        {
                            try { Collect(hw, sb, ref first, ref cpuTemp); } catch (Exception) { /* pojedynczy czujnik nie zatrzymuje reszty */ }
                        }
                        string more = Volatile.Read(ref extra);
                        if (more.Length > 0) { if (!first) sb.Append(','); sb.Append(more); }
                        string line = "{\"v\":1,\"driver\":" + (cpuTemp ? "true" : "false") + ",\"admin\":" + (admin ? "true" : "false") + ",\"s\":[" + sb + "]}";
                        w.WriteLine(line);
                        string about = Volatile.Read(ref info);
                        if (!sent && about != null) { w.WriteLine("{\"v\":1,\"i\":" + about + "}"); sent = true; }
                        Thread.Sleep(interval);
                    }
                }
            }
        }
        catch (IOException) { /* program zamknął potok */ }
        catch (TimeoutException) { return 3; }
        finally { try { computer.Close(); } catch (Exception) { } }
        return 0;
    }
}
