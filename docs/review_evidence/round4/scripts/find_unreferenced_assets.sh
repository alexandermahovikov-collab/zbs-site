cd "/Users/alexandrmakhovikov/Claude Workspace/Coding Projects/zbs_site"
HTML=$(cat $(find dist -name '*.html') dist/assets/css/site.css dist/assets/js/main.js 2>/dev/null)
find dist/assets -type f \( -name '*.png' -o -name '*.webp' -o -name '*.svg' -o -name '*.gif' -o -name '*.jpg' -o -name '*.avif' \) | while read f; do
  b=$(basename "$f")
  case "$HTML" in *"$b"*) ;; *) echo "UNREFERENCED  $(du -h "$f" | cut -f1)  ${f#dist/assets/}";; esac
done
