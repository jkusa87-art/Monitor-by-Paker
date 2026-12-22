# Monitor by Paker / Monitor by Paker — pokaże, co dzieje się w Twoim sprzęcie

[English](README.en.md)

Monitor sprzętu z rodziny Paker: temperatury, obciążenie, zegary, wentylatory, napięcia i bateria na jednym ekranie.

| Funkcja | Windows | Linux | Android |
|---|:--:|:--:|:--:|
| Temperatury procesora i karty graficznej | ✔ (z PawnIO) | ✔ | część |
| Obciążenie i pamięć | ✔ | ✔ | pamięć |
| Wentylatory, napięcia, moc | ✔ | ✔ | — |
| Dyski (temperatura, miejsce) | ✔ | ✔ (NVMe/SATA przez hwmon) | miejsce |
| Bateria | ✔ | ✔ | ✔ |
| Wykres na żywo, alarmy, eksport CSV | ✔ | ✔ | ✔ |
| Widżet na pulpicie | ✔ | ✔ | — |

## Skąd bierzemy odczyty
- **Windows**: pomocnik `PakerSensors.exe` używa biblioteki [LibreHardwareMonitorLib](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) (licencja MPL-2.0). Pomocnik jest uruchamiany jako administrator (okno UAC) i przesyła odczyty do programu lokalnym potokiem o losowej nazwie. Nie zapisuje plików i nie łączy się z siecią.
- Temperatury procesora i część czujników płyty głównej wymagają sterownika **PawnIO** (https://pawnio.eu, albo `winget install PawnIO`). Program go **nie instaluje** – decyzja należy do Ciebie. Bez niego działa reszta (obciążenie, pamięć, karta graficzna, dyski, bateria).
- Programy zabezpieczające i anty-cheaty mogą ostrzegać przed sterownikami do odczytu sprzętu – to dotyczy PawnIO i podobnych narzędzi (HWMonitor, LibreHardwareMonitor).
- **Linux**: pliki `/sys/class/hwmon`, `/sys/class/thermal`, `/sys/class/power_supply`, `/proc/stat`, `/proc/meminfo`; opcjonalnie `nvidia-smi` dla kart NVIDIA (uruchamiane bez powłoki).
- **Android** nie daje aplikacjom pełnego dostępu do czujników procesora: pokazujemy baterię (poziom, temperaturę, napięcie, prąd), pamięć, miejsce i strefy termiczne, jeśli system na to pozwala.

## Alarmy
Reguły „gdy temperatura ≥ próg przez N sekund”. Ostrzeżenie w programie, opcjonalnie dźwięk i powiadomienie systemowe. Alarm wygasa dopiero po spadku o 2 stopnie poniżej progu (histereza).

## Prywatność
Odczyty nie są nigdzie wysyłane. Z internetu program pobiera tylko listę innych programów Paker na dolny pasek (pakersoft.com; na Androidzie lista jest wbudowana). Historia odczytów (do 3600 próbek) jest tylko w pamięci i znika po zamknięciu.

## Uruchomienie
- Komputer: `cd desktop && npm install && npm run sync && npm start` (w Windows pomocnika zbuduj: `dotnet publish desktop/helper-src -c Release -o desktop/helper-bin`)
- Android: `./sync.sh && cd android && gradle assembleDebug` (JDK 17 + Android SDK)
- Testy: `node tests/test.js`

## Wydanie
Wypchnij tag `vX.Y.Z` — workflow `Release` zbuduje pomocnika, instalator Windows (`Monitor-Windows.exe`), AppImage i APK.

Licencje: program GPL v3; LibreHardwareMonitorLib – MPL-2.0 (kod: https://github.com/LibreHardwareMonitor/LibreHardwareMonitor).
