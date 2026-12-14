#!/usr/bin/env python3
"""Cache-busting: put a content hash on every script/style URL so phones never run a mix of old and new files.
Run before each push:  python3 tools/stamp.py"""
import hashlib, pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
files = sorted(list((root / 'js').glob('*.js')) + list((root / 'css').glob('*.css')) + [root / 'index.html'])
strip = lambda t: re.sub(r'\?v=[0-9a-f]{8}', '', t)
h = hashlib.sha256(b''.join(strip(f.read_text()).encode() for f in files)).hexdigest()[:8]
pats = [re.compile(r"""((?:from\s+|import\(\s*)['"]\.{1,2}/[\w./-]+?\.js)(?:\?v=[0-9a-f]{8})?(['"])"""),
        re.compile(r"""((?:src|href)=["'](?:js|css)/[\w./-]+?\.(?:js|css))(?:\?v=[0-9a-f]{8})?(["'])""")]
for f in files:
    t = f.read_text(); n = t
    for p in pats: n = p.sub(lambda m: f"{m.group(1)}?v={h}{m.group(2)}", n)
    if n != t: f.write_text(n)
print('stamped', h)
