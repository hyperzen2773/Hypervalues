# Run from the repo root (next to neon.css): python3 apply_neon.py   (safe to re-run)
import glob, re
tag = '<link rel="stylesheet" href="neon.css">'
n = 0
for f in glob.glob('*.html'):
    s = open(f, encoding='utf-8').read()
    if 'neon.css' in s or 'href="style.css"' not in s:
        continue
    s2 = re.sub(r'(<link[^>]*href="style\.css"[^>]*>)', lambda m: m.group(1) + '\n    ' + tag, s, count=1)
    open(f, 'w', encoding='utf-8').write(s2); n += 1
print('linked neon.css in', n, 'pages')
# index.html has the Custom Results button twice: drop the second one
f = 'index.html'
s = open(f, encoding='utf-8').read()
pat = re.compile(r'[ \t]*<button[^>]*mode=custom[^>]*>Custom Results</button>\r?\n')
ms = list(pat.finditer(s))
if len(ms) > 1:
    s = s[:ms[-1].start()] + s[ms[-1].end():]
    open(f, 'w', encoding='utf-8').write(s); print('removed duplicate Custom Results button')
