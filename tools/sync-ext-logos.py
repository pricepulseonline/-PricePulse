#!/usr/bin/env python3
"""PricePulse: keep the extension's store + bank icons the SAME as the site's (one source).

Source of truth: site folder logos/store-icons/<slug>.png and logos/bank-icons/<slug>.png.
The extension cannot load them from the site on store pages (store rules block outside images), so it carries
them inside logos.js as 64 px data URIs. This script rebuilds every icon in logos.js that has a source file.

Run after adding or changing an icon in the site folder (from the PricePulse-V283 folder):
    python3 1-site-pricepulse-v250/tools/sync-ext-logos.py
Then reload the extension. Needs Python 3 + Pillow.
"""
import base64, io, os, re, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(HERE)
EXT = os.path.join(os.path.dirname(SITE), '2-extension-2.0.0', '1-extension-folder-load-unpacked', 'logos.js')
SRC = [os.path.join(SITE, 'logos', 'store-icons'), os.path.join(SITE, 'logos', 'bank-icons')]
SIZE = 64


def icon_uri(path):
    im = Image.open(path).convert('RGBA')
    if im.size != (SIZE, SIZE):
        im = im.resize((SIZE, SIZE), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, 'PNG', optimize=True)
    return 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()


def main():
    js = open(EXT, encoding='utf-8').read()
    done, kept = [], []

    def swap(m):
        slug = m.group(1)
        for d in SRC:
            f = os.path.join(d, slug + '.png')
            if os.path.exists(f):
                done.append(slug)
                return f'"{slug}": "{icon_uri(f)}"'
        kept.append(slug)
        return m.group(0)

    out = re.sub(r'"([a-z0-9-]+)":\s*"data:image/[a-z+]+;base64,[A-Za-z0-9+/=]+"', swap, js)
    # icons that exist on the site but not yet in the extension: add them to the store map (I)
    have = set(re.findall(r'"([a-z0-9-]+)":\s*"data:image/', out))
    new = []
    for f in sorted(os.listdir(SRC[0])):
        slug, ext = os.path.splitext(f)
        if ext == '.png' and slug not in have:
            new.append(f'"{slug}": "{icon_uri(os.path.join(SRC[0], f))}"')
    if new:
        out = out.replace('const I={', 'const I={' + ', '.join(new) + ', ', 1)
    open(EXT, 'w', encoding='utf-8').write(out)
    print(f'rebuilt {len(done)} icons from the site, added {len(new)} new, {len(kept)} without a site file: {", ".join(kept) or "-"}')


if __name__ == '__main__':
    sys.exit(main())
