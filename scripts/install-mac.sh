#!/usr/bin/env bash
# Optional one-command installer for macOS when using an unsigned Digital Monty .app / .dmg.
# Usage: ./scripts/install-mac.sh "/path/to/Digital Monty.app"
set -euo pipefail

APP_SRC="${1:-}"
APP_DEST="/Applications/Digital Monty.app"

if [[ -z "$APP_SRC" ]]; then
  if [[ -d "/Volumes/Digital Monty/Digital Monty.app" ]]; then
    APP_SRC="/Volumes/Digital Monty/Digital Monty.app"
  elif [[ -d "./Digital Monty.app" ]]; then
    APP_SRC="./Digital Monty.app"
  else
    echo "Usage: $0 \"/path/to/Digital Monty.app\""
    echo "Tip: Open the Digital Monty .dmg first, then re-run this script."
    exit 1
  fi
fi

if [[ ! -d "$APP_SRC" ]]; then
  echo "Error: '$APP_SRC' not found."
  exit 1
fi

echo "Installing Digital Monty to $APP_DEST ..."
rm -rf "$APP_DEST"
cp -R "$APP_SRC" "$APP_DEST"

echo "Clearing macOS Gatekeeper quarantine flag (unsigned app)..."
xattr -cr "$APP_DEST"

read -r -p "Launch Digital Monty automatically at login? [y/N] " ADD_LOGIN
if [[ "$ADD_LOGIN" =~ ^[Yy]$ ]]; then
  PLIST_DIR="$HOME/Library/LaunchAgents"
  PLIST_PATH="$PLIST_DIR/com.digitalmonty.app.plist"
  mkdir -p "$PLIST_DIR"
  cat > "$PLIST_PATH" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.digitalmonty.app</string>
  <key>ProgramArguments</key>
  <array>
    <string>/Applications/Digital Monty.app/Contents/MacOS/digital-monty</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
</dict>
</plist>
EOF
  launchctl unload "$PLIST_PATH" 2>/dev/null || true
  launchctl load "$PLIST_PATH"
  echo "Added Login Item at $PLIST_PATH"
fi

echo "Launching Digital Monty!"
open "$APP_DEST"
