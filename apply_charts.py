# Run from the repo root (next to charts.js): python3 apply_charts.py   (safe to re-run)
import re
f = 'results.html'
s = open(f, encoding='utf-8').read()
if 'charts.js' in s:
    print('already applied'); raise SystemExit
# 1. container, placed right after the results panel
s, n1 = re.subn(r'(\n[ \t]*<div class="button-container">)', r'\n        <div id="hv-charts"></div>\n\1', s, count=1)
# 2. script
s, n2 = re.subn(r'(<script src="share_image\.js"></script>)', r'\1\n    <script src="charts.js"></script>', s, count=1)
# 3. hook at the end of render()
s, n3 = re.subn(r'(function render\(\)\s*\{[^}]*?fitNames\(\);)', r'\1\n            if (typeof HVCharts !== "undefined") HVCharts.update(answers);', s, count=1)
print('container', n1, 'script', n2, 'hook', n3)
if not (n1 and n2 and n3):
    print('something did not match: send me results.html'); raise SystemExit(1)
open(f, 'w', encoding='utf-8').write(s)
