; Instalator „Monitor by Paker” – NSIS 3, kodowanie UTF-8
Unicode true
ManifestDPIAware true
!define APPNAME "Monitor by Paker"
!define EXE "Monitor by Paker.exe"
!ifndef VERSION
  !define VERSION "0.2.18"
!endif
!ifndef SRCDIR
  !define SRCDIR "dist\win-unpacked"
!endif
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\PakerMonitor"

!ifdef LEGACY ; 32 bity, Windows 7 i nowsze
OutFile "Monitor-Windows7.exe"
InstallDir "$PROGRAMFILES32\Monitor by Paker"
!else
OutFile "Monitor-Setup-${VERSION}.exe"
InstallDir "$PROGRAMFILES64\Monitor by Paker"
!endif
InstallDirRegKey HKLM "${UNINSTKEY}" "InstallLocation"
RequestExecutionLevel admin
SetCompressor /SOLID lzma
SetCompressorDictSize 64
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APPNAME}"
VIAddVersionKey "FileDescription" "Instalator ${APPNAME}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Copyright © 2026 PakerSoft (pakersoft.com) – licencja GPL v3"
VIAddVersionKey "CompanyName" "Paker"

!include "MUI2.nsh"
!include "x64.nsh"
!include "FileFunc.nsh"
!include "LogicLib.nsh"
!ifdef LEGACY
  !include "WinVer.nsh"
!endif
!include "nsDialogs.nsh"
!include "skroty.nsh"

!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "welcome.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "welcome.bmp"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "header.bmp"
!define MUI_ABORTWARNING
!define MUI_LANGDLL_REGISTRY_ROOT "HKLM"
!define MUI_LANGDLL_REGISTRY_KEY "Software\Paker\Monitor"
!define MUI_LANGDLL_REGISTRY_VALUENAME "InstallerLanguage"

!define MUI_WELCOMEPAGE_TITLE "$(T_WELCOME)"
!ifdef LEGACY
  !define MUI_WELCOMEPAGE_TEXT "$(T_WELCOME_TEXT)$\r$\n$\r$\n$(T_WIN7)"
!else
  !define MUI_WELCOMEPAGE_TEXT "$(T_WELCOME_TEXT)"
!endif

!define MUI_PAGE_CUSTOMFUNCTION_SHOW WelcomeAnimShow
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE WelcomeAnimLeave
!insertmacro MUI_PAGE_WELCOME
Page custom LangPageShow LangPageLeave

; ───── animowany ekran powitalny (4 klatki, kolejność tam i z powrotem) ─────
Var AnimIdx
Var AnimImg
Function WelcomeAnimShow
  InitPluginsDir
  File "/oname=$PLUGINSDIR\wa1.bmp" "welcome-1.bmp"
  File "/oname=$PLUGINSDIR\wa2.bmp" "welcome-2.bmp"
  File "/oname=$PLUGINSDIR\wa3.bmp" "welcome-3.bmp"
  File "/oname=$PLUGINSDIR\wa4.bmp" "welcome-4.bmp"
  StrCpy $AnimIdx 0
  StrCpy $AnimImg ""
  ${NSD_CreateTimer} WelcomeAnimTick 200
FunctionEnd
Function WelcomeAnimTick
  Push $0
  IntOp $AnimIdx $AnimIdx + 1
  ${If} $AnimIdx >= 6
    StrCpy $AnimIdx 0
  ${EndIf}
  ${If} $AnimIdx > 3
    IntOp $0 7 - $AnimIdx
  ${Else}
    IntOp $0 $AnimIdx + 1
  ${EndIf}
  ${If} $AnimImg != ""
    ${NSD_FreeImage} $AnimImg
  ${EndIf}
  ${NSD_SetStretchedImage} $mui.WelcomePage.Image "$PLUGINSDIR\wa$0.bmp" $AnimImg
  Pop $0
FunctionEnd
Function WelcomeAnimLeave
  ${NSD_KillTimer} WelcomeAnimTick
FunctionEnd

!insertmacro MUI_PAGE_LICENSE "license.txt"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES

!define MUI_FINISHPAGE_TITLE "$(T_FINISH)"
!define MUI_FINISHPAGE_TEXT "$(T_FINISH_TEXT)"
!define MUI_FINISHPAGE_RUN ""
!define MUI_FINISHPAGE_RUN_TEXT "$(T_RUN)"
!define MUI_FINISHPAGE_RUN_FUNCTION RunAsUser
!define MUI_PAGE_CUSTOMFUNCTION_SHOW FinishImgShow
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!define LP_FULL
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Polish"
!insertmacro MUI_LANGUAGE "German"
!insertmacro MUI_LANGUAGE "French"
!insertmacro MUI_LANGUAGE "Spanish"
!insertmacro MUI_LANGUAGE "Italian"
!insertmacro MUI_LANGUAGE "PortugueseBR"
!insertmacro MUI_LANGUAGE "Dutch"
!insertmacro MUI_LANGUAGE "Czech"
!insertmacro MUI_LANGUAGE "Slovak"
!insertmacro MUI_LANGUAGE "Ukrainian"
!insertmacro MUI_LANGUAGE "Russian"
!insertmacro MUI_LANGUAGE "Turkish"
!insertmacro MUI_LANGUAGE "SimpChinese"
!include "langpage.nsh"
!ifdef LEGACY
  !include "win7.nsh"
!endif
!insertmacro MUI_RESERVEFILE_LANGDLL

LangString APPTITLE ${LANG_POLISH} "Monitor by Paker"
LangString T_WELCOME ${LANG_POLISH} "Monitor by Paker"
LangString T_WELCOME_TEXT ${LANG_POLISH} "Monitor temperatur, obciążenia, zegarów, wentylatorów, napięć i baterii: lista czujników, wykres na żywo, alarmy przegrzania, historia z eksportem do CSV i widżet na pulpicie. Windows korzysta z LibreHardwareMonitor, Linux z /sys, Android pokazuje to, co udostępnia system.$\r$\n$\r$\nProgram niczego nie wysyła z Twojego komputera. W Windows odczyt czujników wymaga uprawnień administratora (okno UAC), a temperatury procesora – sterownika PawnIO, którego program nie instaluje."
LangString T_FINISH_TEXT ${LANG_POLISH} "Monitor by Paker jest zainstalowany.$\r$\n$\r$\nProgram niczego nie wysyła z Twojego komputera. W Windows odczyt czujników wymaga uprawnień administratora (okno UAC), a temperatury procesora – sterownika PawnIO, którego program nie instaluje."
LangString T_RUN ${LANG_POLISH} "Uruchom Monitor by Paker"
LangString M_SHORTCUT ${LANG_POLISH} "pokaże, co dzieje się w Twoim sprzęcie"
LangString APPTITLE ${LANG_ENGLISH} "Monitor by Paker"
LangString T_WELCOME ${LANG_ENGLISH} "Monitor by Paker"
LangString T_WELCOME_TEXT ${LANG_ENGLISH} "Monitor for temperatures, load, clocks, fans, voltages and battery: a sensor list, live chart, overheating alarms, history with CSV export and a desktop widget. Windows uses LibreHardwareMonitor, Linux reads /sys, Android shows what the system exposes.$\r$\n$\r$\nThe program sends nothing from your computer. On Windows, reading sensors needs administrator rights (a UAC prompt), and processor temperatures need the PawnIO driver, which the program does not install."
LangString T_FINISH_TEXT ${LANG_ENGLISH} "Monitor by Paker is installed.$\r$\n$\r$\nThe program sends nothing from your computer. On Windows, reading sensors needs administrator rights (a UAC prompt), and processor temperatures need the PawnIO driver, which the program does not install."
LangString T_RUN ${LANG_ENGLISH} "Run Monitor by Paker"
LangString M_SHORTCUT ${LANG_ENGLISH} "shows what your hardware is doing"
LangString APPTITLE ${LANG_GERMAN} "Hardware-Monitor by Paker"
LangString T_WELCOME ${LANG_GERMAN} "Hardware-Monitor by Paker"
LangString T_WELCOME_TEXT ${LANG_GERMAN} "Monitor für Temperaturen, Auslastung, Takte, Lüfter, Spannungen und Akku: Sensorliste, Live-Diagramm, Überhitzungsalarme, Verlauf mit CSV-Export und Desktop-Widget. Windows nutzt LibreHardwareMonitor, Linux liest /sys, Android zeigt, was das System bereitstellt.$\r$\n$\r$\nDas Programm sendet nichts von Ihrem Computer. Unter Windows braucht das Auslesen der Sensoren Administratorrechte (UAC-Abfrage), die Prozessortemperaturen den PawnIO-Treiber, den das Programm nicht installiert."
LangString T_FINISH_TEXT ${LANG_GERMAN} "Hardware-Monitor by Paker wurde installiert.$\r$\n$\r$\nDas Programm sendet nichts von Ihrem Computer. Unter Windows braucht das Auslesen der Sensoren Administratorrechte (UAC-Abfrage), die Prozessortemperaturen den PawnIO-Treiber, den das Programm nicht installiert."
LangString T_RUN ${LANG_GERMAN} "Hardware-Monitor by Paker starten"
LangString M_SHORTCUT ${LANG_GERMAN} "zeigt, was Ihre Hardware gerade macht"
LangString APPTITLE ${LANG_FRENCH} "Moniteur by Paker"
LangString T_WELCOME ${LANG_FRENCH} "Moniteur by Paker"
LangString T_WELCOME_TEXT ${LANG_FRENCH} "Moniteur de températures, charge, fréquences, ventilateurs, tensions et batterie : liste des capteurs, graphique en direct, alarmes de surchauffe, historique avec export CSV et widget de bureau. Windows utilise LibreHardwareMonitor, Linux lit /sys, Android affiche ce que le système expose.$\r$\n$\r$\nLe programme n’envoie rien depuis votre ordinateur. Sous Windows, la lecture des capteurs demande les droits d’administrateur (fenêtre UAC) et les températures du processeur le pilote PawnIO, que le programme n’installe pas."
LangString T_FINISH_TEXT ${LANG_FRENCH} "Moniteur by Paker est installé.$\r$\n$\r$\nLe programme n’envoie rien depuis votre ordinateur. Sous Windows, la lecture des capteurs demande les droits d’administrateur (fenêtre UAC) et les températures du processeur le pilote PawnIO, que le programme n’installe pas."
LangString T_RUN ${LANG_FRENCH} "Lancer Moniteur by Paker"
LangString M_SHORTCUT ${LANG_FRENCH} "montre ce que fait votre matériel"
LangString APPTITLE ${LANG_SPANISH} "Monitor by Paker"
LangString T_WELCOME ${LANG_SPANISH} "Monitor by Paker"
LangString T_WELCOME_TEXT ${LANG_SPANISH} "Monitor de temperaturas, carga, frecuencias, ventiladores, voltajes y batería: lista de sensores, gráfico en vivo, alarmas de sobrecalentamiento, historial con exportación a CSV y widget de escritorio. Windows usa LibreHardwareMonitor, Linux lee /sys y Android muestra lo que expone el sistema.$\r$\n$\r$\nEl programa no envía nada desde tu equipo. En Windows, leer los sensores requiere permisos de administrador (aviso UAC) y las temperaturas del procesador el controlador PawnIO, que el programa no instala."
LangString T_FINISH_TEXT ${LANG_SPANISH} "Monitor by Paker está instalado.$\r$\n$\r$\nEl programa no envía nada desde tu equipo. En Windows, leer los sensores requiere permisos de administrador (aviso UAC) y las temperaturas del procesador el controlador PawnIO, que el programa no instala."
LangString T_RUN ${LANG_SPANISH} "Ejecutar Monitor by Paker"
LangString M_SHORTCUT ${LANG_SPANISH} "muestra qué hace tu equipo"
LangString APPTITLE ${LANG_ITALIAN} "Monitor by Paker"
LangString T_WELCOME ${LANG_ITALIAN} "Monitor by Paker"
LangString T_WELCOME_TEXT ${LANG_ITALIAN} "Monitor di temperature, carico, frequenze, ventole, tensioni e batteria: elenco dei sensori, grafico in tempo reale, allarmi di surriscaldamento, cronologia con esportazione CSV e widget sul desktop. Windows usa LibreHardwareMonitor, Linux legge /sys, Android mostra ciò che espone il sistema.$\r$\n$\r$\nIl programma non invia nulla dal tuo computer. In Windows la lettura dei sensori richiede i permessi di amministratore (finestra UAC) e le temperature del processore il driver PawnIO, che il programma non installa."
LangString T_FINISH_TEXT ${LANG_ITALIAN} "Monitor by Paker è installato.$\r$\n$\r$\nIl programma non invia nulla dal tuo computer. In Windows la lettura dei sensori richiede i permessi di amministratore (finestra UAC) e le temperature del processore il driver PawnIO, che il programma non installa."
LangString T_RUN ${LANG_ITALIAN} "Avvia Monitor by Paker"
LangString M_SHORTCUT ${LANG_ITALIAN} "mostra cosa fa il tuo hardware"
LangString APPTITLE ${LANG_PORTUGUESEBR} "Monitor by Paker"
LangString T_WELCOME ${LANG_PORTUGUESEBR} "Monitor by Paker"
LangString T_WELCOME_TEXT ${LANG_PORTUGUESEBR} "Monitor de temperaturas, carga, frequências, ventoinhas, tensões e bateria: lista de sensores, gráfico em tempo real, alarmes de sobreaquecimento, histórico com exportação CSV e widget no ambiente de trabalho. O Windows usa o LibreHardwareMonitor, o Linux lê /sys e o Android mostra o que o sistema disponibiliza.$\r$\n$\r$\nO programa não envia nada do seu computador. No Windows, ler os sensores exige permissões de administrador (aviso UAC) e as temperaturas do processador exigem o controlador PawnIO, que o programa não instala."
LangString T_FINISH_TEXT ${LANG_PORTUGUESEBR} "Monitor by Paker foi instalado.$\r$\n$\r$\nO programa não envia nada do seu computador. No Windows, ler os sensores exige permissões de administrador (aviso UAC) e as temperaturas do processador exigem o controlador PawnIO, que o programa não instala."
LangString T_RUN ${LANG_PORTUGUESEBR} "Executar Monitor by Paker"
LangString M_SHORTCUT ${LANG_PORTUGUESEBR} "mostra o que o seu hardware está a fazer"
LangString APPTITLE ${LANG_DUTCH} "Monitor by Paker"
LangString T_WELCOME ${LANG_DUTCH} "Monitor by Paker"
LangString T_WELCOME_TEXT ${LANG_DUTCH} "Monitor voor temperaturen, belasting, kloksnelheden, ventilatoren, spanningen en batterij: sensorlijst, live grafiek, oververhittingsalarmen, geschiedenis met CSV-export en bureaubladwidget. Windows gebruikt LibreHardwareMonitor, Linux leest /sys en Android toont wat het systeem aanbiedt.$\r$\n$\r$\nHet programma verstuurt niets vanaf uw computer. Onder Windows vraagt het lezen van sensoren beheerdersrechten (UAC-melding) en de processortemperaturen het PawnIO-stuurprogramma, dat het programma niet installeert."
LangString T_FINISH_TEXT ${LANG_DUTCH} "Monitor by Paker is geïnstalleerd.$\r$\n$\r$\nHet programma verstuurt niets vanaf uw computer. Onder Windows vraagt het lezen van sensoren beheerdersrechten (UAC-melding) en de processortemperaturen het PawnIO-stuurprogramma, dat het programma niet installeert."
LangString T_RUN ${LANG_DUTCH} "Monitor by Paker starten"
LangString M_SHORTCUT ${LANG_DUTCH} "laat zien wat uw hardware doet"
LangString APPTITLE ${LANG_CZECH} "Monitor by Paker"
LangString T_WELCOME ${LANG_CZECH} "Monitor by Paker"
LangString T_WELCOME_TEXT ${LANG_CZECH} "Monitor teplot, zátěže, frekvencí, ventilátorů, napětí a baterie: seznam senzorů, graf naživo, alarmy přehřátí, historie s exportem do CSV a widget na ploše. Windows používá LibreHardwareMonitor, Linux čte /sys a Android ukazuje to, co systém poskytuje.$\r$\n$\r$\nProgram nic neodesílá z vašeho počítače. Ve Windows čtení senzorů vyžaduje práva správce (okno UAC) a teploty procesoru ovladač PawnIO, který program neinstaluje."
LangString T_FINISH_TEXT ${LANG_CZECH} "Monitor by Paker je nainstalován.$\r$\n$\r$\nProgram nic neodesílá z vašeho počítače. Ve Windows čtení senzorů vyžaduje práva správce (okno UAC) a teploty procesoru ovladač PawnIO, který program neinstaluje."
LangString T_RUN ${LANG_CZECH} "Spustit Monitor by Paker"
LangString M_SHORTCUT ${LANG_CZECH} "ukáže, co dělá váš počítač"
LangString APPTITLE ${LANG_SLOVAK} "Monitor by Paker"
LangString T_WELCOME ${LANG_SLOVAK} "Monitor by Paker"
LangString T_WELCOME_TEXT ${LANG_SLOVAK} "Monitor teplôt, záťaže, frekvencií, ventilátorov, napätí a batérie: zoznam senzorov, graf naživo, alarmy prehriatia, história s exportom do CSV a widget na ploche. Windows používa LibreHardwareMonitor, Linux číta /sys a Android ukazuje to, čo systém poskytuje.$\r$\n$\r$\nProgram nič neodosiela z vášho počítača. Vo Windows čítanie senzorov vyžaduje práva správcu (okno UAC) a teploty procesora ovládač PawnIO, ktorý program neinštaluje."
LangString T_FINISH_TEXT ${LANG_SLOVAK} "Monitor by Paker je nainštalovaný.$\r$\n$\r$\nProgram nič neodosiela z vášho počítača. Vo Windows čítanie senzorov vyžaduje práva správcu (okno UAC) a teploty procesora ovládač PawnIO, ktorý program neinštaluje."
LangString T_RUN ${LANG_SLOVAK} "Spustiť Monitor by Paker"
LangString M_SHORTCUT ${LANG_SLOVAK} "ukáže, čo robí váš počítač"
LangString APPTITLE ${LANG_UKRAINIAN} "Монітор by Paker"
LangString T_WELCOME ${LANG_UKRAINIAN} "Монітор by Paker"
LangString T_WELCOME_TEXT ${LANG_UKRAINIAN} "Монітор температур, навантаження, частот, вентиляторів, напруг і батареї: список датчиків, графік наживо, сигнали перегріву, історія з експортом у CSV і віджет на робочому столі. Windows використовує LibreHardwareMonitor, Linux читає /sys, Android показує те, що надає система.$\r$\n$\r$\nПрограма нічого не надсилає з вашого комп’ютера. У Windows зчитування датчиків потребує прав адміністратора (вікно UAC), а температури процесора – драйвера PawnIO, який програма не встановлює."
LangString T_FINISH_TEXT ${LANG_UKRAINIAN} "Монітор by Paker встановлено.$\r$\n$\r$\nПрограма нічого не надсилає з вашого комп’ютера. У Windows зчитування датчиків потребує прав адміністратора (вікно UAC), а температури процесора – драйвера PawnIO, який програма не встановлює."
LangString T_RUN ${LANG_UKRAINIAN} "Запустити Монітор by Paker"
LangString M_SHORTCUT ${LANG_UKRAINIAN} "покаже, що відбувається з вашим обладнанням"
LangString APPTITLE ${LANG_RUSSIAN} "Монитор by Paker"
LangString T_WELCOME ${LANG_RUSSIAN} "Монитор by Paker"
LangString T_WELCOME_TEXT ${LANG_RUSSIAN} "Монитор температур, нагрузки, частот, вентиляторов, напряжений и батареи: список датчиков, график в реальном времени, сигналы перегрева, история с экспортом в CSV и виджет на рабочем столе. Windows использует LibreHardwareMonitor, Linux читает /sys, Android показывает то, что предоставляет система.$\r$\n$\r$\nПрограмма ничего не отправляет с вашего компьютера. В Windows чтение датчиков требует прав администратора (окно UAC), а температуры процессора – драйвера PawnIO, который программа не устанавливает."
LangString T_FINISH_TEXT ${LANG_RUSSIAN} "Монитор by Paker установлен.$\r$\n$\r$\nПрограмма ничего не отправляет с вашего компьютера. В Windows чтение датчиков требует прав администратора (окно UAC), а температуры процессора – драйвера PawnIO, который программа не устанавливает."
LangString T_RUN ${LANG_RUSSIAN} "Запустить Монитор by Paker"
LangString M_SHORTCUT ${LANG_RUSSIAN} "покажет, что происходит с вашим железом"
LangString APPTITLE ${LANG_TURKISH} "Monitör by Paker"
LangString T_WELCOME ${LANG_TURKISH} "Monitör by Paker"
LangString T_WELCOME_TEXT ${LANG_TURKISH} "Sıcaklık, yük, saat hızı, fan, voltaj ve pil izleyicisi: sensör listesi, canlı grafik, aşırı ısınma alarmları, CSV dışa aktarmalı geçmiş ve masaüstü widget’ı. Windows LibreHardwareMonitor kullanır, Linux /sys okur, Android sistemin sunduğunu gösterir.$\r$\n$\r$\nProgram bilgisayarınızdan hiçbir şey göndermez. Windows’ta sensörleri okumak yönetici hakları (UAC penceresi), işlemci sıcaklıkları ise programın kurmadığı PawnIO sürücüsünü gerektirir."
LangString T_FINISH_TEXT ${LANG_TURKISH} "Monitör by Paker yüklendi.$\r$\n$\r$\nProgram bilgisayarınızdan hiçbir şey göndermez. Windows’ta sensörleri okumak yönetici hakları (UAC penceresi), işlemci sıcaklıkları ise programın kurmadığı PawnIO sürücüsünü gerektirir."
LangString T_RUN ${LANG_TURKISH} "Monitör by Paker uygulamasını çalıştır"
LangString M_SHORTCUT ${LANG_TURKISH} "donanımınızın ne yaptığını gösterir"
LangString APPTITLE ${LANG_SIMPCHINESE} "硬件监控 by Paker"
LangString T_WELCOME ${LANG_SIMPCHINESE} "硬件监控 by Paker"
LangString T_WELCOME_TEXT ${LANG_SIMPCHINESE} "温度、负载、频率、风扇、电压和电池监控：传感器列表、实时图表、过热警报、可导出 CSV 的历史记录和桌面小组件。Windows 使用 LibreHardwareMonitor，Linux 读取 /sys，Android 显示系统开放的数据。$\r$\n$\r$\n程序不会从您的电脑发送任何内容。在 Windows 上读取传感器需要管理员权限（UAC 提示），处理器温度还需要 PawnIO 驱动，程序不会安装该驱动。"
LangString T_FINISH_TEXT ${LANG_SIMPCHINESE} "硬件监控 by Paker 已安装。$\r$\n$\r$\n程序不会从您的电脑发送任何内容。在 Windows 上读取传感器需要管理员权限（UAC 提示），处理器温度还需要 PawnIO 驱动，程序不会安装该驱动。"
LangString T_RUN ${LANG_SIMPCHINESE} "运行 硬件监控 by Paker"
LangString M_SHORTCUT ${LANG_SIMPCHINESE} "显示硬件的实时状态"
Name "$(APPTITLE)"
BrandingText "$(APPTITLE) ${VERSION}"
LangString T_FINISH ${LANG_POLISH} "Gotowe"
LangString T_FINISH ${LANG_ENGLISH} "Done"
LangString M_X64 ${LANG_POLISH} "Ten program wymaga 64-bitowego Windows 10 lub 11."
LangString M_X64 ${LANG_ENGLISH} "This program requires 64-bit Windows 10 or 11."

LangString T_FINISH ${LANG_GERMAN} "Fertig"
LangString M_X64 ${LANG_GERMAN} "Dieses Programm benötigt Windows 10 oder 11 (64 Bit)."
LangString T_FINISH ${LANG_FRENCH} "Terminé"
LangString M_X64 ${LANG_FRENCH} "Ce programme nécessite Windows 10 ou 11 en 64 bits."
LangString T_FINISH ${LANG_SPANISH} "Listo"
LangString M_X64 ${LANG_SPANISH} "Este programa requiere Windows 10 u 11 de 64 bits."
LangString T_FINISH ${LANG_ITALIAN} "Fine"
LangString M_X64 ${LANG_ITALIAN} "Questo programma richiede Windows 10 o 11 a 64 bit."
LangString T_FINISH ${LANG_PORTUGUESEBR} "Concluído"
LangString M_X64 ${LANG_PORTUGUESEBR} "Este programa requer Windows 10 ou 11 de 64 bits."
LangString T_FINISH ${LANG_DUTCH} "Klaar"
LangString M_X64 ${LANG_DUTCH} "Dit programma vereist 64-bits Windows 10 of 11."
LangString T_FINISH ${LANG_CZECH} "Hotovo"
LangString M_X64 ${LANG_CZECH} "Tento program vyžaduje 64bitový Windows 10 nebo 11."
LangString T_FINISH ${LANG_SLOVAK} "Hotovo"
LangString M_X64 ${LANG_SLOVAK} "Tento program vyžaduje 64-bitový Windows 10 alebo 11."
LangString T_FINISH ${LANG_UKRAINIAN} "Готово"
LangString M_X64 ${LANG_UKRAINIAN} "Для програми потрібна 64-бітна Windows 10 або 11."
LangString T_FINISH ${LANG_RUSSIAN} "Готово"
LangString M_X64 ${LANG_RUSSIAN} "Для программы нужна 64-разрядная Windows 10 или 11."
LangString T_FINISH ${LANG_TURKISH} "Bitti"
LangString M_X64 ${LANG_TURKISH} "Bu program 64 bit Windows 10 veya 11 gerektirir."
LangString T_FINISH ${LANG_SIMPCHINESE} "完成"
LangString M_X64 ${LANG_SIMPCHINESE} "本程序需要 64 位 Windows 10 或 11。"

; Uruchomienie programu na koncie użytkownika (bez uprawnień administratora) – przez Eksploratora.
Function RunAsUser
  Exec '"$WINDIR\explorer.exe" "$INSTDIR\${EXE}"'
FunctionEnd

Var FinImg
Function FinishImgShow
  InitPluginsDir
  File "/oname=$PLUGINSDIR\fin.bmp" "welcome.bmp"
  ${NSD_SetStretchedImage} $mui.FinishPage.Image "$PLUGINSDIR\fin.bmp" $FinImg
FunctionEnd

Section "Program" SecMain
  SectionIn RO
  SetShellVarContext all
  ; zamknij działającą wersję (aktualizacja)
  nsExec::Exec 'taskkill /im "${EXE}" /f'
  Sleep 400
  ; folder instalacji zawsze kończy się na „Monitor by Paker” – odinstalowanie nie usunie cudzych plików
  ${GetFileName} "$INSTDIR" $0
  ${If} $0 != "Monitor by Paker"
    StrCpy $INSTDIR "$INSTDIR\Monitor by Paker"
  ${EndIf}
!ifdef LEGACY
  !insertmacro PakerInnaKopia "${UNINSTKEY}"
!endif
  SetOutPath "$INSTDIR"
  ; stary interfejs usuwany, by nie zostały nieużywane pliki po aktualizacji
  Delete "$INSTDIR\Uninstall Monitor by Paker.exe"
  Delete "$DESKTOP\Monitor by Paker.lnk"
  File /r /x "*.pdb" "${SRCDIR}\*.*"
  File "license.txt"
  WriteUninstaller "$INSTDIR\Odinstaluj.exe"

  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\App Paths\${EXE}" "" "$INSTDIR\${EXE}"
  Delete "$SMPROGRAMS\Hardware-Monitor by Paker.lnk"
  Delete "$SMPROGRAMS\Moniteur by Paker.lnk"
  Delete "$SMPROGRAMS\Monitor by Paker.lnk"
  Delete "$SMPROGRAMS\Monitör by Paker.lnk"
  Delete "$SMPROGRAMS\Монитор by Paker.lnk"
  Delete "$SMPROGRAMS\Монітор by Paker.lnk"
  Delete "$SMPROGRAMS\硬件监控 by Paker.lnk"
  Delete "$SMPROGRAMS\Monitor by Paker.lnk"
  CreateShortCut "$SMPROGRAMS\$(APPTITLE).lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0 SW_SHOWNORMAL "" "$(M_SHORTCUT)"

  WriteRegStr HKLM "${UNINSTKEY}" "DisplayName" "$(APPTITLE)"
  WriteRegStr HKLM "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\${EXE},0"
  WriteRegStr HKLM "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKLM "${UNINSTKEY}" "Publisher" "pakersoft.com"
  WriteRegStr HKLM "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKLM "${UNINSTKEY}" "UninstallString" '"$INSTDIR\Odinstaluj.exe"'
  WriteRegStr HKLM "${UNINSTKEY}" "QuietUninstallString" '"$INSTDIR\Odinstaluj.exe" /S'
  WriteRegDWORD HKLM "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKLM "${UNINSTKEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKLM "${UNINSTKEY}" "EstimatedSize" "$0"

  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

; po cichej aktualizacji z programu (/S /RUN) – uruchom nową wersję na koncie użytkownika
Function .onInstSuccess
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "/RUN" $R1
  ${IfNot} ${Errors}
    Exec '"$WINDIR\explorer.exe" "$INSTDIR\${EXE}"'
  ${EndIf}
FunctionEnd

Function .onInit
  Call LangParse
!ifdef LEGACY
  ${IfNot} ${AtLeastWin7}
    MessageBox MB_ICONSTOP "$(M_WIN7)"
    Abort
  ${EndIf}
  ${If} ${RunningX64} ; ten sam wpis co wydanie 64-bitowe, żeby widział go Menedżer
    SetRegView 64
  ${EndIf}
!else
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "$(M_X64)"
    Abort
  ${EndIf}
  SetRegView 64
!endif
FunctionEnd

Function un.onInit
  !insertmacro MUI_UNGETLANGUAGE
  ${If} ${RunningX64}
    SetRegView 64
  ${EndIf}
FunctionEnd

Section "Uninstall"
  SetShellVarContext all
  nsExec::Exec 'taskkill /im "${EXE}" /f'
  Sleep 300
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\App Paths\${EXE}"
  DeleteRegKey HKLM "Software\Paker\Monitor"
  !insertmacro PakerUsunSkroty "$INSTDIR\${EXE}" all
  Delete "$SMPROGRAMS\Hardware-Monitor by Paker.lnk"
  Delete "$SMPROGRAMS\Moniteur by Paker.lnk"
  Delete "$SMPROGRAMS\Monitor by Paker.lnk"
  Delete "$SMPROGRAMS\Monitör by Paker.lnk"
  Delete "$SMPROGRAMS\Монитор by Paker.lnk"
  Delete "$SMPROGRAMS\Монітор by Paker.lnk"
  Delete "$SMPROGRAMS\硬件监控 by Paker.lnk"
  Delete "$SMPROGRAMS\Monitor by Paker.lnk"
  !include "uninstall-files.nsh"
  Delete "$INSTDIR\license.txt"
  Delete "$INSTDIR\Odinstaluj.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKLM "${UNINSTKEY}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd
