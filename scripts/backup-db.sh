#!/bin/zsh
# A consistent copy of the museum database, once a day (launchd:
# ~/Library/LaunchAgents/com.mymuseo.backup.plist). Keeps the last 7 days in
# ~/My Museo 備份. To restore: stop the servers, copy one back over
# .data/museo.sqlite.
export PATH="/opt/homebrew/bin:/usr/bin:/bin"
cd "${0:A:h}/.."
dest="$HOME/My Museo 備份"
mkdir -p "$dest"
file="$dest/museo-$(date +%Y-%m-%d).sqlite"
sqlite3 .data/museo.sqlite ".backup '$file'" || exit 1
[[ $(sqlite3 "$file" "PRAGMA integrity_check;") == ok ]] || { echo "backup failed integrity check"; rm -f "$file"; exit 1; }
gzip -f "$file"
ls -1t "$dest"/museo-*.sqlite.gz | tail -n +8 | xargs rm -f 2>/dev/null
echo "backed up $(du -h "$file.gz" | cut -f1) to $file.gz"
