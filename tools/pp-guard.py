#!/usr/bin/env python3
"""PricePulse GUARD (7 Dec 2026) - run before any work is called "done".

    python3 tools/pp-guard.py          # check only (exit 1 if anything is wrong)
    python3 tools/pp-guard.py --sync   # copy the shared files site -> extension, then check

1. ONE SYSTEM: files that site and extension share must be byte-identical
   (the site copy is the master; --sync copies it to the extension).
3. ONE PLAN DATA: the plan fallback in script.js / extension content.js / popup.js = the SQL seed.
2. ONE PALETTE: every colour in site + extension code must be a palette colour,
   a lighter / darker shade of one (mixed with white / dark / black), a neutral grey,
   or a listed brand colour. A NEW colour needs the owner's OK first:
   add it to EXTRA_OK below only after he says yes.
"""
import os, re, sys, shutil, colorsys, hashlib

SITE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXT = os.path.join(os.path.dirname(SITE), '2-extension-2.0.0', '1-extension-folder-load-unpacked')

# ---- 1. shared files: site master -> extension copy
SHARED = [
    ('engine.js', 'engine.js'),                 # price maths (E.kit): deal score, lowest, target, alert words
    ('logo-icon.png', 'icons/logo-mark.png'),   # the logo
]

# ---- 2. palette (owner-approved, 6-7 Dec 2026)
PALETTE = {
    '18D49D': 'green (logo, bright)', '148362': 'green ink (green text/button on white)',
    '10211B': 'dark green', 'E8B954': 'gold', '8A6514': 'gold ink (gold text on white)',
    'E5484D': 'red (warning / remove / price up)', '5B655F': 'grey text',
    'FFFFFF': 'white', '000000': 'black',
}
BRAND = {  # other companies' own colours (logos / buttons of their apps) - never used for our UI
    '229ED9', '0088CC', '4285F4', 'EA4335', 'FBBC05', '34A853', '25D366', 'C13584', '1877F2',
    'FF9900', '2874F0', 'FFE11B', 'E42529', 'FF3F6C', 'E30613', 'F5B301', 'FFD23F', 'E3242B', 'EF3340',
}
EXTRA_OK = set()   # owner-approved extra colours go here (ask first!)
SKIP_FILES = {'logos.js', 'price-data.js', 'sw.js'}
SKIP_DIRS = ('supabase', 'tools', 'logos', 'mail', 'node_modules')

def rgb(h): return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))
BASES = [rgb(h) for h in PALETTE] + [rgb(h) for h in EXTRA_OK]
ANCHORS = [(255, 255, 255), (16, 33, 27), (0, 0, 0)]

def on_segment(c, a, b, tol=9.0):
    ax = [b[i] - a[i] for i in range(3)]; L2 = sum(x * x for x in ax)
    if not L2: return False
    t = max(0, min(1, sum((c[i] - a[i]) * ax[i] for i in range(3)) / L2))
    p = [a[i] + t * ax[i] for i in range(3)]
    return sum((c[i] - p[i]) ** 2 for i in range(3)) ** .5 <= tol

def colour_ok(h):
    h = h.upper()
    if h in PALETTE or h in BRAND or h in EXTRA_OK: return True
    c = rgb(h); _, l, s = colorsys.rgb_to_hls(*[x / 255 for x in c])
    if s < 0.14 or l > 0.975 or l < 0.06: return True             # neutral grey / near white / near black
    return any(on_segment(c, b, a) for b in BASES for a in ANCHORS) or \
           any(on_segment(c, BASES[i], BASES[j]) for i in range(len(BASES)) for j in range(i + 1, len(BASES)))

BRAND_LINE = re.compile(r'(?i)google|amazon|myntra|flipkart|whatsapp|telegram|instagram|facebook|twitter|youtube')
def colour_problems():
    out = []
    for root in (SITE, EXT):
        for dp, dn, fn in os.walk(root):
            if any(s in dp.replace(root, '') for s in SKIP_DIRS): continue
            for f in fn:
                if not f.endswith(('.css', '.js', '.html')) or f in SKIP_FILES: continue
                p = os.path.join(dp, f)
                for n, L in enumerate(open(p, encoding='utf-8', errors='ignore'), 1):
                    if len(re.findall(r"\w+\s*:\s*['\"]#[0-9a-fA-F]{3,6}", L)) >= 4: continue   # store / brand colour maps
                    if BRAND_LINE.search(L) and len(L) < 400: continue
                    found = [m.group(1) for m in re.finditer(r'#([0-9a-fA-F]{6})\b', L)]
                    found += ['%02X%02X%02X' % tuple(map(int, m.groups())) for m in re.finditer(r'rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)', L)]
                    for h in found:
                        if not colour_ok(h): out.append((os.path.relpath(p, os.path.dirname(SITE)), n, '#' + h.upper()))
    return out

def md5(p): return hashlib.md5(open(p, 'rb').read()).hexdigest()

# ---- 3. plan data (12 Dec 2026): the JS fallback copies must be the SQL seed of the "membership" setting, word for word
PLAN_SEED = ('supabase-plans-v3.sql', '$json$')
PLAN_COPIES = [os.path.join(SITE, 'script.js'), os.path.join(EXT, 'content.js'), os.path.join(EXT, 'popup.js')]
def plan_problems():
    import json
    out = []
    try: seed = json.loads(open(os.path.join(SITE, PLAN_SEED[0]), encoding='utf-8').read().split(PLAN_SEED[1])[1])
    except Exception as e: return ['cannot read the seed in ' + PLAN_SEED[0] + ': ' + str(e)]
    for p in PLAN_COPIES:
        t = open(p, encoding='utf-8').read(); m = re.search(r'/\*PLAN-FALLBACK\*/(.*?)/\*END-PLAN-FALLBACK\*/', t, re.S)
        if not m: out.append(os.path.relpath(p, os.path.dirname(SITE)) + ': no PLAN-FALLBACK block'); continue
        try: same = json.loads(m.group(1)) == seed
        except Exception as e: same = False
        if not same: out.append(os.path.relpath(p, os.path.dirname(SITE)) + ': differs from the SQL seed')
    return out

def main():
    bad = 0
    if '--sync' in sys.argv:
        for s, e in SHARED:
            shutil.copyfile(os.path.join(SITE, s), os.path.join(EXT, e)); print('synced', s, '->', e)
    print('1) ONE SYSTEM (site = extension)')
    for s, e in SHARED:
        a, b = os.path.join(SITE, s), os.path.join(EXT, e)
        if not os.path.exists(b) or md5(a) != md5(b): bad += 1; print('   NOT SAME:', s, '<->', e, '(run with --sync after checking)')
        else: print('   ok', s)
    print('2) ONE PALETTE (no new colour without the owner\'s OK)')
    probs = colour_problems()
    for p, n, h in probs[:80]: print('   NEW COLOUR', h, 'in', p + ':' + str(n))
    if probs: bad += 1; print('   ->', len(probs), 'colour(s) outside the palette. Use a palette colour or ask the owner.')
    else: print('   ok - only palette colours')
    print('3) ONE PLAN DATA (JS fallback = SQL seed)')
    pp = plan_problems()
    for x in pp: print('   PLAN DATA:', x)
    if pp: bad += 1
    else: print('   ok - site + extension fallback = supabase-plans-v3.sql seed')
    print('RESULT:', 'FAIL' if bad else 'PASS'); sys.exit(1 if bad else 0)

if __name__ == '__main__': main()
