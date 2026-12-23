"""Makes every font of this site except Inter, and is the source of the two Chinese ones, which come from
Fandol (GPL v3 with font exception).

    python3 make_fonts.py TEX_FONTS_DIR      e.g. /usr/local/texlive/2024/texmf-dist/fonts

Needs fontTools and brotli. Run it again whenever a Chinese heading, lead news line, the first sentence on
the cover or the closing sentence changes: the Chinese fonts hold only the characters used there."""
import glob, os, re, sys
from fontTools.ttLib import TTFont
from fontTools.subset import Subsetter, Options
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.t2CharStringPen import T2CharStringPen


def grow(contour, dx, dy):
    """Moves every point outward along its normal: dy thickens horizontals, dx thickens stems."""
    pts = [p for _, a in contour for p in a]
    if len(pts) > 1 and pts[0] == pts[-1]:
        pts = pts[:-1]
        closed = True
    else:
        closed = False
    n, out = len(pts), []

    def unit(a, b):
        x, y = b[0] - a[0], b[1] - a[1]
        d = (x * x + y * y) ** .5
        return (x / d, y / d) if d > 1e-6 else None
    for i, p in enumerate(pts):
        a = b = None
        for k in range(1, n):
            a = a or unit(pts[(i - k) % n], p)
            b = b or unit(p, pts[(i + k) % n])
            if a and b:
                break
        if not (a and b):
            out.append(p)
            continue
        x, y = a[1] + b[1], -a[0] - b[0]
        m = x * x + y * y
        s = 2 / m if m > .9 else 2 / .9     # a sharp corner stays sharp, but does not shoot out
        out.append((p[0] + x * s * dx, p[1] + y * s * dy))
    if closed:
        out.append(out[0])
    it, res = iter(out), []
    for op, a in contour:
        res.append((op, tuple(next(it) for _ in a)))
    return res


def area(contour):
    p = [a[-1] for _, a in contour]
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1])) / 2


def contours(gs, name):
    pen, cur, out = DecomposingRecordingPen(gs), [], []
    gs[name].draw(pen)
    for op, a in pen.value:
        if op in ('closePath', 'endPath'):
            out.append(cur)
            cur = []
        else:
            cur.append((op, a))
    return out


def make(src, dst, family, text, dx, dy, lift):
    f = TTFont(src)
    o = Options()
    o.layout_features, o.name_IDs, o.notdef_outline, o.hinting, o.desubroutinize = [], ['*'], True, False, True
    s = Subsetter(o)
    s.populate(text=text)
    s.subset(f)
    gs, cff = f.getGlyphSet(), f['CFF '].cff
    top = cff.topDictIndex[0]
    marks, new = {f.getBestCmap().get(ord(c)) for c in '，。、；：'}, {}
    for g in f.getGlyphOrder():
        out, cs = T2CharStringPen(gs[g].width, None), contours(gs, g)
        mark = g in marks                   # Fandol's comma and full stop are faint and stand far right
        x, y = (0, 0) if g == '.notdef' else (9, 9) if mark else (dx, dy)
        if cs and max(map(area, cs), key=abs) < 0:      # a few outlines run the other way round
            x, y = -x, -y
        for c in cs:
            for op, a in grow(c, x, y):
                getattr(out, op)(*[(px - 50 * mark, py + lift) for px, py in a])
            out.closePath()
        new[g] = out
    for g, pen in new.items():
        old = top.CharStrings[g]
        cs = pen.getCharString(private=old.private, globalSubrs=old.globalSubrs)
        old.program, old.bytecode = cs.program, None
    # nominalWidthX is per private dict: drop it, so the width written above holds
    for fd in (top.FDArray if hasattr(top, 'FDArray') else [top]):
        fd.Private.nominalWidthX = fd.Private.defaultWidthX = 0
    h, o2 = f['hhea'], f['OS/2']
    h.ascent, h.descent, h.lineGap = 880, -120, 0
    o2.sTypoAscender, o2.sTypoDescender, o2.sTypoLineGap = 880, -120, 0
    for r in f['name'].names:
        if r.nameID in (1, 3, 4, 6, 16):
            r.string = family.replace(' ', '') if r.nameID == 6 else family
    f.flavor = 'woff2'
    f.save(dst)
    print(dst, len(f.getGlyphOrder()), 'glyphs')

def cut(src, dst, family, text, features=('kern', 'liga', 'lnum', 'ccmp', 'mark', 'locl'), swash=None):
    """A smaller copy of a Latin face under a name of its own. swash: the only capitals to keep a swash form."""
    f = TTFont(src)
    if swash:
        gsub = f['GSUB'].table
        for r in gsub.FeatureList.FeatureRecord:
            if r.FeatureTag == 'swsh':
                for i in r.Feature.LookupListIndex:
                    for s in gsub.LookupList.Lookup[i].SubTable:
                        s = getattr(s, 'ExtSubTable', s)
                        s.mapping = {k: v for k, v in s.mapping.items() if k in swash}
    o = Options()
    o.layout_features, o.name_IDs, o.notdef_outline, o.hinting = list(features), [0, 1, 2, 3, 4, 5, 6, 13, 14], True, False
    s = Subsetter(o)
    s.populate(text=text)
    s.subset(f)
    for r in f['name'].names:
        if r.nameID in (1, 3, 4, 6):
            r.string = family.replace(' ', '') if r.nameID == 6 else family
    if 'CFF ' in f:
        cff = f['CFF '].cff
        cff.fontNames[0] = family.replace(' ', '')
        for k in ('FullName', 'FamilyName'):
            if hasattr(cff.topDictIndex[0], k):
                setattr(cff.topDictIndex[0], k, family)
    f.flavor = 'woff2'
    f.save(dst)
    print(dst, os.path.getsize(dst), 'bytes')


if __name__ == '__main__':
    tex, out = sys.argv[1], os.path.dirname(os.path.abspath(__file__)) + '/'
    site = out + '../../'
    ascii_ = ''.join(map(chr, range(32, 127)))
    latin = ascii_ + ''.join(map(chr, range(0xc0, 0x100))) + '\u00a0\u00a9\u00ab\u00b7\u00bb\u00d7\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026'
    cut(tex + '/truetype/production/spectral/Spectral-Regular.ttf', out + 'cy-serif.woff2', 'CY Serif', latin)
    cut(tex + '/truetype/production/spectral/Spectral-Medium.ttf', out + 'cy-serif-medium.woff2', 'CY Serif Medium', latin)
    cut(tex + '/opentype/ibm/plex/IBMPlexMono-Regular.otf', out + 'cy-mono.woff2', 'CY Mono', ascii_ + '\u00a0\u2013\u2014')
    cut(tex + '/opentype/public/ebgaramond/EBGaramond-MediumItalic.otf', out + 'cy-hand.woff2', 'CY Hand', 'Chen Yang Write to me.', ('kern', 'liga', 'swsh'), {'Y'})

    text = lambda s: re.sub(r'<[^>]+>', '', s)
    song = '，。、：；！？（）《》“”‘’—…·'
    for p in glob.glob(site + '*_zh.html') + glob.glob(site + 'papers/*_zh.html'):
        s = re.sub(r'<script.*?</script>', '', open(p, encoding='utf8').read(), flags=re.S)
        for r in (r'<h[1-3][^>]*>(.*?)</h[1-3]>', r'class="(?:hero-lede|footer-line)">(.*?)</p>', r'class="news-lead">(.*?)</div>', r'<li class="(?:now|school)".*?<strong>(.*?)</strong>'):
            song += ''.join(map(text, re.findall(r, s, re.S)))
    han = ''.join(sorted(c for c in set(song) if ord(c) >= 0x2e80 or c in '“”‘’—…·'))
    fandol = tex + '/opentype/public/fandol/'
    make(fandol + 'FandolSong-Regular.otf', out + 'cy-song.woff2', 'CY Song', han, 4.5, 9, 34)
    make(fandol + 'FandolKai-Regular.otf', out + 'cy-kai.woff2', 'CY Kai', '杨辰欢迎来信', 5, 6, 34)
