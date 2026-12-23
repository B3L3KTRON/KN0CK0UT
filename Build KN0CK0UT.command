#!/bin/bash
# KN0CK0UT – Mac-Builder: baut App, AU und VST3, installiert sie und startet die App.
# Start: einmal im Terminal  bash "Build KN0CK0UT.command"  (oder Doppelklick, wenn per git geklont)
# Braucht nur die kostenlosen Command Line Tools, CMake holt er bei Bedarf selbst.
set -uo pipefail
cd "$(dirname "$0")" || exit 1
ROOT="$PWD"; B="$ROOT/build-mac"; LOG="$B/builder.log"; mkdir -p "$B"; : > "$LOG"
RED=$'\e[38;2;224;54;15m'; DIM=$'\e[2m'; X=$'\e[0m'
step(){ echo "${RED}●${X} $*"; }
die(){ echo; echo "${RED}✕ $*${X}"; echo "${DIM}Protokoll: $LOG${X}"; read -n1 -rsp "Taste drücken zum Schließen …"; exit 1; }
run(){ local t="$1"; shift; "$@" >>"$LOG" 2>&1 & local p=$! s=$SECONDS; while kill -0 $p 2>/dev/null; do printf "\r  %s ${DIM}%ds${X}  " "$t" $((SECONDS-s)); sleep .5; done; wait $p; local r=$?; printf "\r\033[K"; return $r; }

echo; echo "  KN0CK${RED}0${X}UT  ${DIM}Mac-Builder${X}"; echo
if ! xcrun --find clang++ >/dev/null 2>&1; then xcode-select --install >/dev/null 2>&1; die "Bitte die Command Line Tools im Fenster installieren und den Builder danach neu starten."; fi
step "Werkzeuge"
CMAKE="$(command -v cmake || true)"
for c in /Applications/CMake.app/Contents/bin/cmake /opt/homebrew/bin/cmake /usr/local/bin/cmake "$B/.tools/bin/cmake"; do [ -z "$CMAKE" ] && [ -x "$c" ] && CMAKE="$c"; done
if [ -z "$CMAKE" ]; then
    run "lade CMake" /usr/bin/python3 -m venv "$B/.tools" || die "Python-Umgebung nicht möglich."
    run "lade CMake" "$B/.tools/bin/pip" install -q cmake || die "CMake-Download fehlgeschlagen (Internet?)."
    CMAKE="$B/.tools/bin/cmake"
fi
[ -d .git ] && { step "Neuesten Stand holen"; git pull --ff-only >>"$LOG" 2>&1 || echo "  ${DIM}kein Update möglich, baue vorhandenen Stand${X}"; }
step "Konfigurieren ${DIM}(beim ersten Mal wird JUCE geladen)${X}"
run "konfiguriere" "$CMAKE" -S . -B "$B/cmake" -G "Unix Makefiles" -DCMAKE_BUILD_TYPE=Release -DCMAKE_OSX_ARCHITECTURES="$(uname -m)" || die "Konfiguration fehlgeschlagen."
step "Bauen ${DIM}(erstes Mal einige Minuten)${X}"
run "baue" "$CMAKE" --build "$B/cmake" --target KN0CK0UT_All --parallel "$(sysctl -n hw.ncpu)" || die "Build fehlgeschlagen. Schick mir die letzten Zeilen aus dem Protokoll."
step "Installieren"
A="$B/cmake/KN0CK0UT_artefacts/Release"; P="$HOME/Library/Audio/Plug-Ins"; mkdir -p "$P/Components" "$P/VST3" "$HOME/Applications"
put(){ rm -rf "$2"; ditto "$1" "$2" && codesign --force --deep -s - "$2" >>"$LOG" 2>&1 || die "Konnte $2 nicht installieren."; }
put "$A/AU/KN0CK0UT.component" "$P/Components/KN0CK0UT.component"
put "$A/VST3/KN0CK0UT.vst3" "$P/VST3/KN0CK0UT.vst3"
put "$A/Standalone/KN0CK0UT.app" "$HOME/Applications/KN0CK0UT.app"
killall -9 AudioComponentRegistrar >/dev/null 2>&1
if run "prüfe Audio Unit" auval -v aumu Kn0k B3LK; then echo "  Audio Unit validiert"; else echo "  ${DIM}auval meldet ein Problem, siehe Protokoll${X}"; fi
echo; echo "${RED}●${X} Fertig. KN0CK0UT startet."; open "$HOME/Applications/KN0CK0UT.app"
