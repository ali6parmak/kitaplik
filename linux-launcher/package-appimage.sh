#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd -- "$SCRIPT_DIR/.." && pwd)"
BINARY="$SCRIPT_DIR/target/release/kitaplik-linux"
DESKTOP_TEMPLATE="$SCRIPT_DIR/kitaplik.desktop.in"
ICON_ROOT="$PROJECT_ROOT/src-tauri/icons"
VERSION="${VERSION:-0.1.0}"
ARCH="$(uname -m)"
case "$ARCH" in
  x86_64|amd64) APPIMAGE_ARCH="x86_64" ;;
  aarch64|arm64) APPIMAGE_ARCH="aarch64" ;;
  *) echo "Desteklenmeyen mimari: $ARCH" >&2; exit 1 ;;
esac

if [ ! -x "$BINARY" ]; then
  echo "Başlatıcı bulunamadı: $BINARY" >&2
  echo "Önce şunu çalıştırın: npm run linux:build" >&2
  exit 1
fi

CACHE_DIR="${XDG_CACHE_HOME:-$HOME/.cache}/kitaplik-appimage"
TOOL="$CACHE_DIR/appimagetool-${APPIMAGE_ARCH}.AppImage"
mkdir -p "$CACHE_DIR"
if [ ! -x "$TOOL" ]; then
  echo "appimagetool indiriliyor…"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL -o "$TOOL" "https://github.com/AppImage/appimagetool/releases/download/continuous/appimagetool-${APPIMAGE_ARCH}.AppImage"
  elif command -v wget >/dev/null 2>&1; then
    wget -qO "$TOOL" "https://github.com/AppImage/appimagetool/releases/download/continuous/appimagetool-${APPIMAGE_ARCH}.AppImage"
  else
    echo "curl veya wget bulunamadı; appimagetool indirilemiyor." >&2
    exit 1
  fi
  chmod +x "$TOOL"
fi

APP_DIR="$SCRIPT_DIR/dist/AppDir"
rm -rf "$APP_DIR"
mkdir -p "$APP_DIR/usr/bin" "$APP_DIR/usr/share/applications"
for size in 32 64 128 256 512; do
  mkdir -p "$APP_DIR/usr/share/icons/hicolor/${size}x${size}/apps"
done
install -m 755 "$BINARY" "$APP_DIR/usr/bin/kitaplik-linux"
install -m 644 "$ICON_ROOT/32x32.png" "$APP_DIR/usr/share/icons/hicolor/32x32/apps/kitaplik.png"
install -m 644 "$ICON_ROOT/64x64.png" "$APP_DIR/usr/share/icons/hicolor/64x64/apps/kitaplik.png"
install -m 644 "$ICON_ROOT/128x128.png" "$APP_DIR/usr/share/icons/hicolor/128x128/apps/kitaplik.png"
install -m 644 "$ICON_ROOT/128x128@2x.png" "$APP_DIR/usr/share/icons/hicolor/256x256/apps/kitaplik.png"
install -m 644 "$ICON_ROOT/icon.png" "$APP_DIR/usr/share/icons/hicolor/512x512/apps/kitaplik.png"
install -m 644 "$ICON_ROOT/icon.png" "$APP_DIR/kitaplik.png"
sed 's|@EXEC@|kitaplik-linux|g' "$DESKTOP_TEMPLATE" > "$APP_DIR/kitaplik.desktop"
install -m 644 "$APP_DIR/kitaplik.desktop" "$APP_DIR/usr/share/applications/kitaplik.desktop"
cat > "$APP_DIR/AppRun" <<'APPRUN'
#!/bin/sh
HERE="$(dirname "$(readlink -f "$0")")"
exec "$HERE/usr/bin/kitaplik-linux" "$@"
APPRUN
chmod +x "$APP_DIR/AppRun"

mkdir -p "$SCRIPT_DIR/dist"
OUTPUT="$SCRIPT_DIR/dist/Kitaplik-${VERSION}-${APPIMAGE_ARCH}.AppImage"
ARCH="$APPIMAGE_ARCH" APPIMAGE_EXTRACT_AND_RUN=1 "$TOOL" "$APP_DIR" "$OUTPUT"
install -m 755 "$BINARY" "$SCRIPT_DIR/dist/kitaplik-linux-${APPIMAGE_ARCH}"
echo "AppImage hazır: $OUTPUT"
