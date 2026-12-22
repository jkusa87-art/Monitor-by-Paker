// Zmyślony laptop z procesorem 2P + 8E: surowe dane w takiej postaci, w jakiej podaje je pomocnik Windows.
const u32 = (s) => (s.charCodeAt(0) | s.charCodeAt(1) << 8 | s.charCodeAt(2) << 16 | s.charCodeAt(3) << 24) >>> 0;
const cpuid = [], put = (...r) => cpuid.push(r);
put(0, 0, 0, 0x20, u32('Genu'), u32('ntel'), u32('ineI'));
const brand = '13th Gen Intel(R) Core(TM) i5-1335U'.padEnd(48, '\0');
for (let i = 0; i < 3; i++) put(0, 0x80000002 + i, 0, ...[0, 1, 2, 3].map((k) => u32(brand.substr(i * 16 + k * 4, 4))));
put(0, 0x80000001, 0, 0, 0, 0x121, (1 << 29) >>> 0);
put(0, 7, 0, 2, (1 << 5 | 1 << 3 | 1 << 8 | 1 << 29) >>> 0, 0, 0); put(0, 7, 1, 1 << 4, 0, 0, 0); put(0, 0x16, 0, 2500, 4600, 100, 0);
const leaf4 = (cpu, sub, type, level, share, ways, sets) => put(cpu, 4, sub, ((share - 1) << 14 | level << 5 | type) >>> 0, ((ways - 1) << 22 | 63) >>> 0, sets - 1, 0);
const apics = [0, 1, 8, 9, 16, 18, 20, 22, 24, 26, 28, 30];
apics.forEach((a, c) => {
  const p = c < 4;
  put(c, 1, 0, 0xB06A3, (a << 24) >>> 0, (1 | 1 << 5 | 1 << 9 | 1 << 12 | 1 << 19 | 1 << 20 | 1 << 25 | 1 << 28) >>> 0, (1 << 23 | 1 << 25 | 1 << 26) >>> 0);
  leaf4(c, 0, 1, 1, 2, p ? 12 : 8, 64); leaf4(c, 1, 2, 1, 2, 8, p ? 64 : 128); leaf4(c, 2, 3, 2, 8, p ? 10 : 16, 2048); leaf4(c, 3, 3, 3, 128, 12, 16384); put(c, 4, 4, 0, 0, 0, 0);
  put(c, 0xB, 0, 1, p ? 2 : 1, 0x100, a); put(c, 0x1A, 0, ((p ? 0x40 : 0x20) << 24) >>> 0, 0, 0, 0);
});
const table = (type, len, set, strs) => { const b = Buffer.alloc(len); b[0] = type; b[1] = len; for (const [o, v, w] of set) { if (w === 4) b.writeUInt32LE(v, o); else if (w === 2) b.writeUInt16LE(v, o); else b[o] = v; } return Buffer.concat([b, strs.length ? Buffer.from(strs.join('\0') + '\0\0', 'latin1') : Buffer.from([0, 0])]); };
const mod = (n) => table(17, 0x5C, [[8, 32, 2], [10, 32, 2], [0x0C, 8192, 2], [0x0E, 0x0B], [0x10, 1], [0x11, 2], [0x12, 0x23], [0x15, 6400, 2], [0x17, 3], [0x18, 4], [0x1A, 5], [0x20, 5200, 2], [0x26, 500, 2]], ['DIMM ' + n, 'BANK ' + n, 'Samsung', '00000000', 'K3LKBKB0BM-MGCP']);
const smbios = Buffer.concat([
  table(0, 0x18, [[4, 1], [5, 2], [8, 3], [0x14, 15], [0x15, 10]], ['Insyde', 'F.10', '03/07/2025']),
  table(1, 0x1B, [[4, 1], [5, 2], [7, 3], [0x1A, 4]], ['HP', 'HP Laptop', '5CD0000XYZ', 'HP Notebook']),
  table(2, 0x0F, [[4, 1], [5, 2], [6, 3]], ['HP', '8BDF', '87.35']), table(126, 4, [], []), table(3, 0x15, [[4, 1], [5, 10]], ['HP']),
  table(4, 0x30, [[4, 1], [0x18, 0x41], [0x19, 0x41], [0x12, 100, 2], [0x14, 4600, 2]], ['U3E1']), table(16, 0x17, [[7, 67108864, 4]], []), mod(0), mod(1), table(127, 4, [], [])]).toString('hex');
module.exports = { kind: 'windows', cpuid, smbios, ucode: '0000000028410000', mhz: 2496, cpuName: '13th Gen Intel(R) Core(TM) i5-1335U', ram: 16771960832,
  chips: ['Intel(R) LPC Controller/eSPI Controller - 519D'], gpu: [{ name: 'Intel(R) Iris(R) Xe Graphics', maker: 'Intel Corporation', driver: '32.0.101.6314', date: '2025-11-02T00:00:00Z', mem: 134217728, pci: 'VEN_8086&DEV_A7A1&SUBSYS_8BDF103C&REV_04', res: '1920 × 1080', hz: 60 }],
  mon: [{ name: '', maker: 'BOE', year: 2022, w: 34, h: 19 }], disks: [{ model: 'SAMSUNG MZVL4512HBLU-00BH1', size: 512110190592, bus: 'NVMe', media: 'SSD', fw: 'HXC70H1Q', serial: 'S6B5000000', ok: true }],
  net: [{ name: 'Intel(R) Wi-Fi 6E AX211 160MHz', speed: 1201000000 }, { name: 'Realtek PCIe GbE Family Controller', speed: 0 }],
  os: { name: 'Microsoft Windows 11 Home', ver: '26H2', build: '26300.10251', arch: '64-bit', inst: '2025-01-10T10:00:00Z', boot: '2026-12-22T07:12:00Z', sb: true, uefi: true } };
