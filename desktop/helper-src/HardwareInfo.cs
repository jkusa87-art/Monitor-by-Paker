// Opis sprzętu: rozkaz CPUID, tablice SMBIOS i WMI. Program tylko czyta; surowe dane tłumaczy interfejs (shared/hw.js).
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Management;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using Microsoft.Win32;

internal static class HardwareInfo
{
    [DllImport("kernel32.dll", SetLastError = true)] private static extern uint GetSystemFirmwareTable(uint provider, uint id, byte[] buffer, uint size);
    [DllImport("kernel32.dll", SetLastError = true)] private static extern IntPtr VirtualAlloc(IntPtr address, UIntPtr size, uint type, uint protect);
    [DllImport("kernel32.dll", SetLastError = true)] private static extern bool VirtualProtect(IntPtr address, UIntPtr size, uint protect, out uint old);
    [DllImport("kernel32.dll")] private static extern bool VirtualFree(IntPtr address, UIntPtr size, uint type);
    [DllImport("kernel32.dll")] private static extern IntPtr GetCurrentThread();
    [DllImport("kernel32.dll")] private static extern UIntPtr SetThreadAffinityMask(IntPtr thread, UIntPtr mask);
    [DllImport("kernel32.dll")] private static extern bool GetFirmwareType(out uint type);
    [UnmanagedFunctionPointer(CallingConvention.Winapi)] private delegate void CpuidCall(uint leaf, uint sub, [Out] uint[] result);

    // push rbx; mov eax,ecx; mov ecx,edx; cpuid; mov [r8..],eax/ebx/ecx/edx; pop rbx; ret
    private static readonly byte[] Code64 = { 0x53, 0x89, 0xC8, 0x89, 0xD1, 0x0F, 0xA2, 0x41, 0x89, 0x00, 0x41, 0x89, 0x58, 0x04, 0x41, 0x89, 0x48, 0x08, 0x41, 0x89, 0x50, 0x0C, 0x5B, 0xC3 };
    // 32 bity (stdcall): push ebx; push edi; mov eax,[esp+12]; mov ecx,[esp+16]; mov edi,[esp+20]; cpuid; mov [edi..],eax/ebx/ecx/edx; pop edi; pop ebx; ret 12
    private static readonly byte[] Code32 = { 0x53, 0x57, 0x8B, 0x44, 0x24, 0x0C, 0x8B, 0x4C, 0x24, 0x10, 0x8B, 0x7C, 0x24, 0x14, 0x0F, 0xA2, 0x89, 0x07, 0x89, 0x5F, 0x04, 0x89, 0x4F, 0x08, 0x89, 0x57, 0x0C, 0x5F, 0x5B, 0xC2, 0x0C, 0x00 };
    private static byte[] Code { get { return IntPtr.Size == 8 ? Code64 : Code32; } }

    private static string Hex(byte[] b, int from)
    {
        var sb = new StringBuilder(b.Length * 2);
        for (int i = from; i < b.Length; i++) sb.Append(b[i].ToString("x2"));
        return sb.ToString();
    }

    private static string Cpuid()
    {
        var sb = new StringBuilder("[");
        IntPtr mem = VirtualAlloc(IntPtr.Zero, (UIntPtr)4096, 0x3000, 0x04);
        if (mem == IntPtr.Zero) return "[]";
        try
        {
            Marshal.Copy(Code, 0, mem, Code.Length);
            uint old;
            if (!VirtualProtect(mem, (UIntPtr)4096, 0x20, out old)) return "[]";
            var call = (CpuidCall)Marshal.GetDelegateForFunctionPointer(mem, typeof(CpuidCall));
            bool first = true;
            var r = new uint[4];
            Action<int, uint, uint> put = (cpu, leaf, sub) =>
            {
                call(leaf, sub, r);
                if (!first) sb.Append(',');
                first = false;
                sb.Append('[').Append(cpu).Append(',').Append(leaf).Append(',').Append(sub);
                foreach (uint x in r) sb.Append(',').Append(x);
                sb.Append(']');
            };
            call(0, 0, r); uint max = r[0];
            call(0x80000000, 0, r); uint maxExt = r[0];
            int n = Math.Min(Environment.ProcessorCount, IntPtr.Size * 8);
            Thread.BeginThreadAffinity();
            IntPtr thread = GetCurrentThread();
            UIntPtr before = UIntPtr.Zero;
            for (int c = 0; c < n; c++)
            {
                UIntPtr prev = SetThreadAffinityMask(thread, (UIntPtr)(1UL << c));
                if (prev == UIntPtr.Zero) continue;
                if (before == UIntPtr.Zero) before = prev;
                Thread.Sleep(0);
                if (c == 0)
                {
                    put(c, 0, 0);
                    if (max >= 7) { put(c, 7, 0); put(c, 7, 1); }
                    if (max >= 0x16) put(c, 0x16, 0);
                    foreach (uint l in new uint[] { 0x80000001, 0x80000002, 0x80000003, 0x80000004 }) if (l <= maxExt) put(c, l, 0);
                }
                put(c, 1, 0);
                if (max >= 4) for (uint s = 0; s < 5; s++) put(c, 4, s);
                if (max >= 0xB) put(c, 0xB, 0);
                if (max >= 0x1A) put(c, 0x1A, 0);
                if (maxExt >= 0x8000001E) { for (uint s = 0; s < 4; s++) put(c, 0x8000001D, s); put(c, 0x8000001E, 0); }
            }
            if (before != UIntPtr.Zero) SetThreadAffinityMask(thread, before);
            Thread.EndThreadAffinity();
        }
        finally { VirtualFree(mem, UIntPtr.Zero, 0x8000); }
        return sb.Append(']').ToString();
    }

    private static string Smbios()
    {
        const uint rsmb = 0x52534D42;
        uint size = GetSystemFirmwareTable(rsmb, 0, null, 0);
        if (size < 16 || size > 180000) return "";
        var b = new byte[size];
        return GetSystemFirmwareTable(rsmb, 0, b, size) == size ? Hex(b, 8) : "";
    }

    private static List<Dictionary<string, object>> Query(string scope, string wql)
    {
        var list = new List<Dictionary<string, object>>();
        try
        {
            using (var s = new ManagementObjectSearcher(new ManagementScope(scope), new ObjectQuery(wql), new EnumerationOptions { Timeout = TimeSpan.FromSeconds(15), ReturnImmediately = true, Rewindable = false }))
            using (var found = s.Get())
                foreach (ManagementBaseObject o in found)
                {
                    var d = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
                    foreach (PropertyData p in o.Properties) d[p.Name] = p.Value;
                    list.Add(d);
                    o.Dispose();
                }
        }
        catch (Exception) { /* brak klasy albo uprawnień – pole zostaje puste */ }
        return list;
    }

    private static string S(Dictionary<string, object> d, string k)
    {
        object v;
        if (!d.TryGetValue(k, out v) || v == null) return "";
        var words = v as ushort[];
        if (words != null) { var sb = new StringBuilder(); foreach (ushort c in words) if (c != 0) sb.Append((char)c); return sb.ToString().Trim(); }
        return Convert.ToString(v, CultureInfo.InvariantCulture).Trim();
    }
    private static double N(Dictionary<string, object> d, string k) { double v; return double.TryParse(S(d, k), NumberStyles.Any, CultureInfo.InvariantCulture, out v) ? v : 0; }
    private static string Date(Dictionary<string, object> d, string k)
    {
        try { return ManagementDateTimeConverter.ToDateTime(S(d, k)).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ", CultureInfo.InvariantCulture); } catch (Exception) { return ""; }
    }
    private static string Num(double v) { return v.ToString("R", CultureInfo.InvariantCulture); }
    private static string Obj(params string[] kv)
    {
        var sb = new StringBuilder("{");
        for (int i = 0; i + 1 < kv.Length; i += 2) { if (i > 0) sb.Append(','); sb.Append('"').Append(kv[i]).Append("\":").Append(kv[i + 1]); }
        return sb.Append('}').ToString();
    }
    private static string Arr(List<string> l) { return "[" + string.Join(",", l.ToArray()) + "]"; }
    private static object Reg(string key, string name) { try { using (var k = Registry.LocalMachine.OpenSubKey(key)) return k == null ? null : k.GetValue(name); } catch (Exception) { return null; } }

    private static double VideoMemory(string name, double fallback)
    {
        const string cls = @"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}";
        for (int i = 0; i < 12; i++)
        {
            string k = cls + "\\" + i.ToString("0000");
            if (!string.Equals(Reg(k, "DriverDesc") as string, name, StringComparison.OrdinalIgnoreCase)) continue;
            object v = Reg(k, "HardwareInformation.qwMemorySize");
            if (v is long && (long)v > 0) return (long)v;
        }
        return fallback;
    }

    public static string Json(Func<string, string> esc)
    {
        var part = new List<string>();
        Action<string, Func<string>> add = (k, f) => { try { string v = f(); if (v != null) { part.Add(k); part.Add(v); } } catch (Exception) { /* jedno źródło nie zatrzymuje reszty */ } };
        const string cpuKey = @"HARDWARE\DESCRIPTION\System\CentralProcessor\0", nt = @"SOFTWARE\Microsoft\Windows NT\CurrentVersion", cim = @"root\cimv2";
        add("cpuid", Cpuid);
        add("smbios", () => esc(Smbios()));
        add("ucode", () => { var b = Reg(cpuKey, "Update Revision") as byte[]; return b == null ? null : esc(Hex(b, 0)); });
        add("mhz", () => { object v = Reg(cpuKey, "~MHz"); return v is int ? Num((int)v) : null; });
        add("cpuName", () => esc(Convert.ToString(Reg(cpuKey, "ProcessorNameString"))));
        add("chips", () =>
        {
            var l = new List<string>();
            foreach (var d in Query(cim, "SELECT Name FROM Win32_PnPEntity WHERE PNPClass='System' AND (Name LIKE '%LPC%' OR Name LIKE '%Chipset%' OR Name LIKE '%Host Bridge%' OR Name LIKE '%eSPI%' OR Name LIKE '%SMBus%')"))
                if (l.Count < 5 && !l.Contains(esc(S(d, "Name")))) l.Add(esc(S(d, "Name")));
            return Arr(l);
        });
        add("gpu", () =>
        {
            var l = new List<string>();
            foreach (var d in Query(cim, "SELECT * FROM Win32_VideoController"))
            {
                double w = N(d, "CurrentHorizontalResolution"), h = N(d, "CurrentVerticalResolution");
                l.Add(Obj("name", esc(S(d, "Name")), "maker", esc(S(d, "AdapterCompatibility")), "driver", esc(S(d, "DriverVersion")), "date", esc(Date(d, "DriverDate")), "mem", Num(VideoMemory(S(d, "Name"), N(d, "AdapterRAM"))),
                    "pci", esc(S(d, "PNPDeviceID").Split('\\').Length > 1 ? S(d, "PNPDeviceID").Split('\\')[1] : ""), "res", esc(w > 0 ? w + " × " + h : ""), "hz", Num(N(d, "CurrentRefreshRate"))));
            }
            return Arr(l);
        });
        add("mon", () =>
        {
            var l = new List<string>();
            var dims = Query(@"root\wmi", "SELECT InstanceName, MaxHorizontalImageSize, MaxVerticalImageSize FROM WmiMonitorBasicDisplayParams");
            foreach (var d in Query(@"root\wmi", "SELECT * FROM WmiMonitorID WHERE Active=TRUE"))
            {
                double w = 0, h = 0;
                foreach (var x in dims) if (S(x, "InstanceName") == S(d, "InstanceName")) { w = N(x, "MaxHorizontalImageSize"); h = N(x, "MaxVerticalImageSize"); }
                l.Add(Obj("name", esc(S(d, "UserFriendlyName")), "maker", esc(S(d, "ManufacturerName")), "year", Num(N(d, "YearOfManufacture")), "w", Num(w), "h", Num(h)));
            }
            return Arr(l);
        });
        add("disks", () =>
        {
            var l = new List<string>();
            string[] bus = { "", "SCSI", "ATAPI", "ATA", "IEEE 1394", "SSA", "Fibre Channel", "USB", "RAID", "iSCSI", "SAS", "SATA", "SD", "MMC", "", "", "", "NVMe" };
            foreach (var d in Query(@"root\Microsoft\Windows\Storage", "SELECT * FROM MSFT_PhysicalDisk"))
            {
                int b = (int)N(d, "BusType"), m = (int)N(d, "MediaType");
                l.Add(Obj("model", esc(S(d, "FriendlyName")), "size", Num(N(d, "Size")), "bus", esc(b >= 0 && b < bus.Length ? bus[b] : ""), "media", esc(m == 3 ? "HDD" : m == 4 ? "SSD" : ""), "fw", esc(S(d, "FirmwareVersion")), "serial", esc(S(d, "SerialNumber")), "ok", S(d, "HealthStatus") == "" ? "null" : N(d, "HealthStatus") == 0 ? "true" : "false"));
            }
            if (l.Count == 0)
                foreach (var d in Query(cim, "SELECT Model, Size, FirmwareRevision, SerialNumber FROM Win32_DiskDrive"))
                    l.Add(Obj("model", esc(S(d, "Model")), "size", Num(N(d, "Size")), "fw", esc(S(d, "FirmwareRevision")), "serial", esc(S(d, "SerialNumber"))));
            return Arr(l);
        });
        add("net", () =>
        {
            var l = new List<string>();
            foreach (var d in Query(cim, "SELECT Name, Speed, NetConnectionStatus FROM Win32_NetworkAdapter WHERE PhysicalAdapter=TRUE"))
                if (l.Count < 12) l.Add(Obj("name", esc(S(d, "Name")), "speed", Num(N(d, "NetConnectionStatus") == 2 ? N(d, "Speed") : 0)));
            return Arr(l);
        });
        double ram = 0;
        add("os", () =>
        {
            foreach (var d in Query(cim, "SELECT Caption, OSArchitecture, InstallDate, LastBootUpTime, TotalVisibleMemorySize FROM Win32_OperatingSystem"))
            {
                ram = N(d, "TotalVisibleMemorySize") * 1024;
                object sb = Reg(@"SYSTEM\CurrentControlSet\Control\SecureBoot\State", "UEFISecureBootEnabled");
                uint fw = 0; try { GetFirmwareType(out fw); } catch (Exception) { }
                return Obj("name", esc(S(d, "Caption")), "ver", esc(Convert.ToString(Reg(nt, "DisplayVersion"))), "build", esc(Convert.ToString(Reg(nt, "CurrentBuildNumber")) + "." + Convert.ToString(Reg(nt, "UBR"))),
                    "arch", esc(S(d, "OSArchitecture")), "inst", esc(Date(d, "InstallDate")), "boot", esc(Date(d, "LastBootUpTime")), "sb", sb is int ? ((int)sb == 1 ? "true" : "false") : "null", "uefi", fw == 2 ? "true" : fw == 1 ? "false" : "null");
            }
            return null;
        });
        part.Add("ram"); part.Add(Num(ram));
        return Obj(part.ToArray());
    }

    // Odczyty, które Windows podaje bez sterownika: temperatury stref ACPI i rzeczywisty zegar procesora.
    public static string Counters(Func<string, string> esc)
    {
        var l = new List<string>();
        foreach (var d in Query(@"root\cimv2", "SELECT Name, Temperature, HighPrecisionTemperature FROM Win32_PerfFormattedData_Counters_ThermalZoneInformation"))
        {
            double k = N(d, "HighPrecisionTemperature") > 0 ? N(d, "HighPrecisionTemperature") / 10 : N(d, "Temperature");
            if (k < 253 || k > 420) continue;
            string name = S(d, "Name");
            l.Add("[" + esc("tz/" + name) + ",\"Strefy termiczne\",\"Motherboard\",\"Temperature\"," + esc(name.Replace("\\_TZ.", "")) + "," + Num(Math.Round(k - 273.15, 1)) + "]");
        }
        foreach (var d in Query(@"root\cimv2", "SELECT PercentProcessorPerformance, ProcessorFrequency FROM Win32_PerfFormattedData_Counters_ProcessorInformation WHERE Name='_Total'"))
        {
            double f = N(d, "ProcessorFrequency") * N(d, "PercentProcessorPerformance") / 100;
            if (f > 50 && f < 12000) l.Add("[\"win/cpuclock\",\"@cpu\",\"Cpu\",\"Clock\",\"Zegar procesora\"," + Num(Math.Round(f, 1)) + "]");
        }
        return string.Join(",", l.ToArray());
    }
}
