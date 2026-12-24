#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd -- "$SCRIPT_DIR/.." && pwd)"
BINARY="$SCRIPT_DIR/target/release/kitaplik-linux"
ICON_ROOT="$PROJECT_ROOT/src-tauri/icons"
DESKTOP_TEMPLATE="$SCRIPT_DIR/kitaplik.desktop.in"

mode="user"
action="install"
for argument in "$@"; do
  case "$argument" in
    --system) mode="system" ;;
    --user) mode="user" ;;
    --uninstall) action="uninstall" ;;
    --help|-h)
      cat <<'USAGE'
Kullanım: ./linux-launcher/install.sh [--user|--system] [--uninstall]

  --user        Bu kullanıcı için ~/.local altına kurar (varsayılan).
  --system      Tüm kullanıcılar için /usr/local altına kurar (sudo gerekir).
  --uninstall   Önceki kurulumu kaldırır.

Önce `npm run linux:build` ile başlatıcıyı derleyin.
USAGE
      exit 0
      ;;
    *)
      echo "Bilinmeyen seçenek: $argument" >&2
      exit 2
      ;;
  esac
done

if [ "$mode" = "system" ]; then
  PREFIX="/usr/local"
  BIN_DIR="$PREFIX/bin"
  SHARE_DIR="$PREFIX/share"
  EXEC_PATH="$BIN_DIR/kitaplik-linux"
else
  BIN_DIR="${XDG_BIN_HOME:-$HOME/.local/bin}"
  SHARE_DIR="${XDG_DATA_HOME:-$HOME/.local/share}"
  EXEC_PATH="$BIN_DIR/kitaplik-linux"
fi
APPLICATION_DIR="$SHARE_DIR/applications"
ICON_BASE="$SHARE_DIR/icons/hicolor"
DESKTOP_TARGET="$APPLICATION_DIR/kitaplik.desktop"

remove_installed() {
  rm -f "$BIN_DIR/kitaplik-linux" "$DESKTOP_TARGET"
  for size in 32 64 128 256 512; do
    rm -f "$ICON_BASE/${size}x${size}/apps/kitaplik.png"
  done
  command -v update-desktop-database >/dev/null 2>&1 && \
    update-desktop-database "$APPLICATION_DIR" >/dev/null 2>&1 || true
  echo "Kitaplık kaldırıldı."
}

if [ "$action" = "uninstall" ]; then
  remove_installed
  exit 0
fi

if [ ! -x "$BINARY" ]; then
  echo "Başlatıcı bulunamadı: $BINARY" >&2
  echo "Önce şunu çalıştırın: npm run linux:build" >&2
  exit 1
fi

mkdir -p "$BIN_DIR" "$APPLICATION_DIR"
install -m 755 "$BINARY" "$BIN_DIR/kitaplik-linux"

install_icon() {
  local source_file="$1"
  local size="$2"
  install -D -m 644 "$source_file" "$ICON_BASE/${size}x${size}/apps/kitaplik.png"
}
install_icon "$ICON_ROOT/32x32.png" 32
install_icon "$ICON_ROOT/64x64.png" 64
install_icon "$ICON_ROOT/128x128.png" 128
install_icon "$ICON_ROOT/128x128@2x.png" 256
install_icon "$ICON_ROOT/icon.png" 512

TMP_DESKTOP="$(mktemp)"
trap 'rm -f "$TMP_DESKTOP"' EXIT
sed "s|@EXEC@|$EXEC_PATH|g" "$DESKTOP_TEMPLATE" > "$TMP_DESKTOP"
install -m 644 "$TMP_DESKTOP" "$DESKTOP_TARGET"

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$APPLICATION_DIR" >/dev/null 2>&1 || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -q -t "$ICON_BASE" >/dev/null 2>&1 || true
fi

echo "Kitaplık kuruldu."
echo "  Uygulama: $BIN_DIR/kitaplik-linux"
echo "  Menü girişi: $DESKTOP_TARGET"
if [ "$mode" = "user" ] && [[ ":$PATH:" != *":$BIN_DIR:"* ]]; then
  echo "Not: $BIN_DIR PATH'inizde değil; uygulamayı menüden veya tam yoluyla açabilirsiniz."
fi
