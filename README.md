<img src="assets/KN0CK0UT_Logo_hell.svg" width="520" alt="KN0CK0UT">

Drum-Machine für macOS: eigenständige App, Audio Unit und VST3.

## Installieren

1. Unter **Releases** die Datei `KN0CK0UT-macOS.zip` laden und im Ordner *Downloads* entpacken.
2. Terminal öffnen, einfügen, Enter:

```bash
cd ~/Downloads/KN0CK0UT && xattr -dr com.apple.quarantine . && mkdir -p ~/Applications ~/Library/Audio/Plug-Ins/{Components,VST3} && ditto KN0CK0UT.app ~/Applications/KN0CK0UT.app && ditto KN0CK0UT.component ~/Library/Audio/Plug-Ins/Components/KN0CK0UT.component && ditto KN0CK0UT.vst3 ~/Library/Audio/Plug-Ins/VST3/KN0CK0UT.vst3 && open ~/Applications/KN0CK0UT.app
```

Das nimmt die Download-Sperre weg (die App ist nicht bei Apple notarisiert), installiert alles und startet die App. In der DAW danach die Plugins neu einlesen lassen.

## In der DAW

- Läuft der Host, folgt KN0CK0UT Tempo und Position. Abschaltbar unten rechts mit **Host-Sync**.
- MIDI-Noten 36–51 und 60–75 spielen Pad 1–16, Noten 24–31 schalten Pattern A–H.
- **MIDI Out** sendet die Schläge als Noten 60–75.
- Loop, Stems, MIDI und Song unten aus der Leiste direkt in die Spur ziehen.
- Jedes Pad kann auf Main oder Out 2–8 gehen (Kanal & Effekte, Ausgang).
- Automatisierbar: Master-Lautstärke, DJ-Filter und pro Pad Pegel, Panorama, Tonhöhe, Filter, Hall, Delay, Stumm. Die Werte wirken als Versatz auf die Einstellungen in der Oberfläche.

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `Source/Engine.h` | Synthese, Sequencer, Stimmen, Kanalzüge, Master |
| `Source/Bank.h` | Klangbibliothek, Projektformat, Export |
| `Source/Processor.*`, `Editor.*` | Plugin-Hülle, Fenster, Brücke zur Oberfläche |
| `ui/` | Oberfläche, identisch mit dem Browser-Prototyp |
| `tests/` | Vergleich der C++-Engine mit der JS-Fassung, Host-Verhalten |

Selbst bauen: Repository klonen und `Build KN0CK0UT.command` doppelklicken. Der Builder holt Updates, baut, installiert und startet die App.
