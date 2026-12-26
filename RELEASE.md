## Monitor 0.2.12

Odczyt czujników nie żąda automatycznie podwyższenia uprawnień przy pierwszym uruchomieniu ani na podstawie dawnego ustawienia domyślnego. Możesz świadomie włączyć rozszerzony odczyt jako administrator w Ustawieniach; system nadal kontroluje zgodę UAC. Bez omijania zasad wykonywania PowerShell. Zachowano tryb podstawowy i dotychczasowe funkcje.

Sensor reading no longer requests elevation by default or from legacy default settings. Administrator sensor reading is an explicit opt-in in Settings and still requires the operating system's UAC approval. No PowerShell execution-policy bypass. Basic mode and existing features remain available.
