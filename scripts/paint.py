"""Hand-painted style textures for the five cats, in numpy (runs inside Blender's Python).

Everything is painted in display (sRGB) values. Head textures are painted in "front view"
coordinates (X right, V up, both -1..1 across the skull) so each painter reads like the
concept sheet; body textures are painted in (S along the spine in cells, A angle around, 0 = top).
"""
import numpy as np


def hexc(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def lin(c):
    c = np.asarray(c, float)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def sm(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(h, w, cy, cx, seed, tx=False, ty=False):
    rng = np.random.default_rng(seed)
    g = rng.random((cy + 1, cx + 1))
    if ty: g[-1] = g[0]
    if tx: g[:, -1] = g[:, 0]
    y = np.linspace(0, cy, h, endpoint=False); x = np.linspace(0, cx, w, endpoint=False)
    y0 = y.astype(int); x0 = x.astype(int)
    fy = (y - y0)[:, None]; fx = (x - x0)[None, :]
    fy = fy * fy * (3 - 2 * fy); fx = fx * fx * (3 - 2 * fx)
    a = g[y0][:, x0]; b = g[y0][:, x0 + 1]; c = g[y0 + 1][:, x0]; d = g[y0 + 1][:, x0 + 1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def fbm(h, w, cy, cx, seed, octaves=4, tx=False, ty=False):
    out = 0; amp = 1; tot = 0
    for o in range(octaves):
        out = out + amp * noise(h, w, cy * 2 ** o, cx * 2 ** o, seed + o * 17, tx, ty); tot += amp; amp *= .5
    return out / tot


def mix(base, color, m):
    return base * (1 - m[..., None]) + np.asarray(color) * m[..., None]


def tri(x):
    return 2 * np.abs(x - np.floor(x + .5))


def curve(pts, n=6):
    """Catmull-Rom through 2D points."""
    p = np.asarray(pts, float)
    if len(p) < 3: return np.linspace(p[0], p[-1], n + 1)
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); out = []
    for i in range(len(p) - 1):
        a, b, c, d = q[i:i + 4]
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
    out.append(p[-1]); return np.array(out)


def stroke(X, Y, pts, w, taper=(1, 1), soft=.35):
    """Brush stroke mask. taper = width fraction at (start, end)."""
    P = curve(pts); K = len(P) - 1
    pad = w * 2.5
    box = (X > P[:, 0].min() - pad) & (X < P[:, 0].max() + pad) & (Y > P[:, 1].min() - pad) & (Y < P[:, 1].max() + pad)
    out = np.zeros(X.shape)
    if not box.any(): return out
    x = X[box]; y = Y[box]; best = np.full(x.shape, 1e9); tt = np.zeros(x.shape)
    for i in range(K):
        a = P[i]; ab = P[i + 1] - a; L2 = (ab ** 2).sum() + 1e-12
        t = np.clip(((x - a[0]) * ab[0] + (y - a[1]) * ab[1]) / L2, 0, 1)
        d = np.hypot(x - (a[0] + t * ab[0]), y - (a[1] + t * ab[1]))
        m = d < best; best = np.where(m, d, best); tt = np.where(m, (i + t) / K, tt)
    wv = w * (taper[0] + (1 - taper[0]) * sm(0, .4, tt)) * (taper[1] + (1 - taper[1]) * sm(1, .6, tt))
    out[box] = 1 - sm(wv * (1 - soft), wv * (1 + soft) + 1e-5, best)
    return out


def ell(X, Y, cx, cy, rx, ry, rot=0, soft=.15):
    c, s = np.cos(rot), np.sin(rot); dx = X - cx; dy = Y - cy
    u = (dx * c + dy * s) / rx; v = (-dx * s + dy * c) / ry
    return 1 - sm(1 - soft, 1 + soft, np.sqrt(u * u + v * v))


def furry(f, coord, amp=.08, freq=9, edge=.03):
    """Turn a signed field (>0 inside) into a mask with a fur-tufted zigzag edge."""
    return sm(-edge, edge, f + amp * .3 * (tri(coord * freq) - .5))


INK = hexc('#5B2B3A')


def _shade(rgb, X, V, F, wob, amt=.30, tint=(.90, .74, .70)):
    """Painted-in form: warm darker tone toward the lower/outer edge and the back of the head."""
    R = np.sqrt(X * X + (V + .15) ** 2)
    g = sm(.55, 1.15, R + wob * .1) * amt + (1 - F) * amt * .5
    return rgb * (1 - g[..., None] * (1 - np.array(tint)))


def _streak(rgb, st, amt=.07):
    return np.clip(rgb * (1 + (st[..., None] - .5) * 2 * amt), 0, 1)


def _mouth_w(X, V, y0, w=.075, drop=.07, lw=.015, smile=.03):
    m = stroke(X, V, [(0, y0 + .07), (0, y0)], lw * .9)
    for s in (-1, 1):
        m = np.maximum(m, stroke(X, V, [(0, y0), (s * w * .5, y0 - drop), (s * w * 1.2, y0 - drop * .8), (s * w * 1.9, y0 + smile)], lw, (1, .3)))
    return m


def head_tex(name, X, V, F, st, wob, E):
    """E: eye info dict x,v,rx,rv (texture-space radii of the lid disc)."""
    Xw = X + (wob - .5) * .05; Vw = V + (np.roll(wob, 97, 1) - .5) * .05
    ang = np.arctan2(Vw + .45, Xw)
    if name == 'salgu':
        o = hexc('#F2983C'); cream = hexc('#FCEACB'); dk = hexc('#C9621F')
        rgb = np.broadcast_to(o, X.shape + (3,)).copy()
        rgb = mix(rgb, hexc('#F8B55C'), ell(Xw, Vw, 0, .25, .7, .6, soft=.9) * .6)
        m = stroke(Xw, Vw, [(0, 1.0), (0, .8), (.0, .50)], .055, (.7, 0))
        for s in (-1, 1):
            m = np.maximum(m, stroke(Xw, Vw, [(s * .17, .99), (s * .19, .78), (s * .14, .56)], .045, (.7, 0)))
            m = np.maximum(m, stroke(Xw, Vw, [(s * .38, .92), (s * .37, .78), (s * .29, .66)], .04, (.7, 0)))
            m = np.maximum(m, stroke(Xw, Vw, [(s * 1.0, .16), (s * .84, .09), (s * .68, .11)], .04, (.9, 0)))
            m = np.maximum(m, stroke(Xw, Vw, [(s * 1.0, -.12), (s * .86, -.15), (s * .72, -.12)], .04, (.9, 0)))
        rgb = mix(rgb, dk, m * .9 * (F > -.2))
        f = 1 - np.sqrt((Xw / .82) ** 2 + ((Vw + .62) / .48) ** 2)
        bw = .03 + .10 * sm(.34, -.2, Vw)
        f = np.maximum(f, np.where((Vw < .40) & (Vw > -.4), 1 - np.abs(Xw) / bw, -1) * .3)
        rgb = mix(rgb, cream, furry(f, ang, .09, 5.5) * (F > 0))
        ink = stroke(X, V, [(-.60, .40), (-.47, .56), (-.30, .52)], .03, (.4, .8))
        ink = np.maximum(ink, stroke(X, V, [(.26, .44), (.40, .52), (.55, .44)], .024, (.8, .4)))
        ink = np.maximum(ink, _mouth_w(X, V, -.36, smile=.05))
    elif name == 'moka':
        cream = hexc('#F9E8CB'); br = hexc('#9C6B43')
        rgb = np.broadcast_to(cream, X.shape + (3,)).copy()
        g = .10 + .04 * np.sin(Vw * 5) + np.maximum(0, -.12 - Vw) * 3.0
        f = np.minimum(Xw - g, Vw + .50)
        m = furry(f, Vw + Xw, .05, 7, .025)
        m = np.maximum(m, ell(Xw, Vw, -.74, .80, .20, .17, soft=.25))
        m = np.maximum(m, ell(Xw, Vw, -.47, .58, .115, .07, .35, .2))
        m = np.maximum(m, ell(Xw, Vw, -.27, .68, .09, .058, .2, .2))
        rgb = mix(rgb, br, m)
        rgb = mix(rgb, hexc('#EFA596'), ell(X, V, .60, -.15, .17, .09, soft=.9) * .35)
        ink = stroke(X, V, [(-.52, .50), (-.44, .54), (-.36, .52)], .018) * .7
        ink = np.maximum(ink, stroke(X, V, [(.36, .52), (.44, .55), (.52, .51)], .018) * .7)
        for s in (-1, 1):  # long droopy lash lines past the outer corners
            ink = np.maximum(ink, stroke(X, V, [(s * (E['x'] + E['rx'] * .7), E['v'] + .03), (s * (E['x'] + E['rx'] * 1.5), E['v'] - .03)], .02, (1, .2)))
        ink = np.maximum(ink, _mouth_w(X, V, -.13, w=.07, drop=.06, smile=.02))
    elif name == 'huchu':      # v2: clear silver, three bold forehead stripes, two bars on each cheek, and a cream muzzle that reaches right across the cheeks
        g = hexc('#C4C1CD'); cream = hexc('#F8EFDD'); dk = hexc('#7B7584')
        rgb = np.broadcast_to(g, X.shape + (3,)).copy()
        m = stroke(Xw, Vw, [(0, 1.0), (0, .78), (0, .40)], .085, (1, .25), .2)
        for s in (-1, 1):
            m = np.maximum(m, stroke(Xw, Vw, [(s * .25, .99), (s * .26, .78), (s * .23, .46)], .075, (1, .25), .2))
            m = np.maximum(m, stroke(Xw, Vw, [(s * 1.0, .03), (s * .86, -.02), (s * .68, -.03)], .075, (1, .25), .2))
            m = np.maximum(m, stroke(Xw, Vw, [(s * 1.0, -.25), (s * .85, -.28), (s * .66, -.26)], .075, (1, .25), .2))
        rgb = mix(rgb, dk, m * (F > -.2))
        rgb = mix(rgb, cream, sm(-.025, .025, 1 - (np.abs(X / .84) ** 2.8 + np.abs((V + .64) / .55) ** 2.8) ** (1 / 2.8)) * (F > 0))
    elif name == 'bam':
        d = hexc('#4A3540'); cream = hexc('#F7EAD2')
        rgb = np.broadcast_to(d, X.shape + (3,)).copy()
        rgb = mix(rgb, hexc('#5B4350'), ell(Xw, Vw, 0, .35, .8, .6, soft=.9) * .6)
        f = 1 - np.sqrt((Xw / .74) ** 2 + ((Vw + .66) / .56) ** 2)
        m = furry(f, ang, .08, 6) * (F > 0)
        m = np.maximum(m, stroke(Xw, Vw, [(.0, -.10), (.02, .15), (-.03, .40), (-.02, .66)], .045, (1, .1)) * (F > 0))
        rgb = mix(rgb, cream, m)
        ik = stroke(X, V, [(-.56, .47), (-.42, .62), (-.24, .52)], .028, (.5, .9))
        ik = np.maximum(ik, stroke(X, V, [(.20, .40), (.36, .46), (.54, .45)], .026, (.9, .5)))
        rgb = mix(rgb, hexc('#2A1A22'), ik)
        ink = stroke(X, V, [(0, -.22), (0, -.30)], .014)
        ink = np.maximum(ink, stroke(X, V, [(0, -.30), (-.06, -.345), (-.15, -.34)], .015, (1, .4)))
        ink = np.maximum(ink, stroke(X, V, [(0, -.30), (.08, -.36), (.19, -.31), (.25, -.24)], .015, (1, .4)))
    elif name in ('mint', 'kongi'):      # 민트: a dark half-moon on the brow under her cap, cream from the eyes down. 콩이: three pale spots on the brow, a pale green face.
        g, mk, cream, fr = (hexc('#93C3A2'), hexc('#2F6F68'), hexc('#FBEBD3'), hexc('#D9A58C')) if name == 'mint' else (hexc('#6E9A3C'), hexc('#A8D24A'), hexc('#E2EE9A'), hexc('#9CB05A'))
        rgb = np.broadcast_to(g, X.shape + (3,)).copy()
        if name == 'mint': rgb = mix(rgb, mk, sm(-.03, .03, 1 - np.hypot((Xw - .06) / .30, (Vw - .86) / .36)) * (F > -.2))
        else:
            for cx, cy, r in ((.02, .58, .15), (-.27, .52, .09), (.28, .54, .08)): rgb = mix(rgb, mk, sm(-.03, .03, 1 - np.hypot((Xw - cx) / .72, Vw - cy) / r) * (F > 0))
        f = 1 - np.sqrt((Xw / .78) ** 2 + ((Vw + .66) / .60) ** 2)
        f = np.maximum(f, np.where((Vw < .12) & (Vw > -.4), 1 - np.abs(Xw) / (.05 + .12 * sm(.12, -.2, Vw)), -1) * .3)
        rgb = mix(rgb, cream, furry(f, ang, .06, 5, .03) * (F > 0))
        for s in (-1, 1):
            for dx, dy in ((.52, -.36), (.60, -.45), (.47, -.47)): rgb = mix(rgb, fr, ell(X, V, s * dx, dy, .017, .024, soft=.4) * .9 * (F > 0))
    elif name == 'sora':      # 소라: clear sky blue, two little clouds on the brow, the same broad pale muzzle as 후추 and none of her stripes
        g = hexc('#93CDEF'); cream = hexc('#FFFDF6')
        rgb = np.broadcast_to(g, X.shape + (3,)).copy()
        for s in (-1, 1):
            m = ell(X, V, s * .31, .455, .135, .05, soft=.25)
            for dx, dy, r in ((-.085, .0, .065), (0, .05, .09), (.085, .0, .065)): m = np.maximum(m, sm(-.15, .15, 1 - np.hypot((X - s * .31 - dx) / .75, V - .49 - dy) / r))
            rgb = mix(rgb, np.ones(3), m * (F > 0))
        rgb = mix(rgb, cream, sm(-.025, .025, 1 - (np.abs(X / .84) ** 2.8 + np.abs((V + .64) / .55) ** 2.8) ** (1 / 2.8)) * (F > 0))
    elif name == 'jadu':      # 자두: mulberry on top, a lilac ruff from the eyes out to the cheeks, a pale muzzle and a white diamond on the brow
        pu = hexc('#8E4E9C'); li = hexc('#D5A6E0'); cream = hexc('#FBF1F0')
        rgb = np.broadcast_to(pu, X.shape + (3,)).copy()
        rgb = mix(rgb, hexc('#A462B2'), ell(Xw, Vw, 0, .25, .7, .6, soft=.9) * .5)
        rgb = mix(rgb, li, furry(-.04 - Vw + .30 * np.abs(Xw) ** 2, Xw * 2, .07, 6, .03))
        f = 1 - np.sqrt((Xw / .56) ** 2 + ((Vw + .60) / .50) ** 2)
        f = np.maximum(f, np.where((Vw < .34) & (Vw > -.4), 1 - np.abs(Xw) / (.03 + .10 * sm(.34, -.2, Vw)), -1) * .3)
        rgb = mix(rgb, cream, furry(f, ang, .09, 5.5) * (F > 0))
        rgb = mix(rgb, np.ones(3), sm(-.06, .06, 1 - (np.abs(X) / .065 + np.abs(V - .56) / .15)) * (F > 0))
    elif name == 'rosie':     # 로지: smooth rose pink, cream from the cheeks down with a point up between the eyes; no patches, no speckles
        pk = hexc('#EE98AA'); cream = hexc('#FBEAD2')
        rgb = np.broadcast_to(pk, X.shape + (3,)).copy()
        f = 1 - np.sqrt((Xw / .93) ** 2 + ((Vw + .64) / .62) ** 2)
        f = np.maximum(f, np.where((Vw < .32) & (Vw > -.3), 1 - np.abs(Xw) / (.02 + .20 * sm(.32, -.12, Vw)), -1) * .3)
        rgb = mix(rgb, cream, sm(-.025, .025, f) * (F > 0))
        rgb = mix(rgb, hexc('#E87890'), (ell(X, V, .66, -.02, .15, .08, soft=.9) + ell(X, V, -.66, -.02, .15, .08, soft=.9)) * .35)
    elif name == 'gyeoja':    # 겨자: sunflower gold, a broad white muzzle and a narrow blaze up the nose, ochre freckles on the cheeks
        gd = hexc('#EDB840'); cream = hexc('#FFF8EA')
        rgb = np.broadcast_to(gd, X.shape + (3,)).copy()
        rgb = mix(rgb, hexc('#F6CC5C'), ell(Xw, Vw, 0, .35, .8, .6, soft=.9) * .6)
        m = furry(1 - np.sqrt((Xw / .74) ** 2 + ((Vw + .66) / .56) ** 2), ang, .08, 6) * (F > 0)
        m = np.maximum(m, stroke(Xw, Vw, [(.0, -.10), (.01, .15), (-.01, .40), (.0, .72)], .05, (1, .25)) * (F > 0))
        rgb = mix(rgb, cream, m)
        for s in (-1, 1):
            for dx, dy in ((.66, -.14), (.74, -.22), (.62, -.25)): rgb = mix(rgb, hexc('#B87A1E'), ell(X, V, s * dx, dy, .016, .022, soft=.4) * .9 * (F > 0))
    elif name == 'dari':      # 다리: cobalt, navy round the folded ear, an ice-pale blaze zigzagging down the brow into a pale muzzle
        ice = hexc('#E6EEFB'); co = hexc('#3F5FC4'); nv = hexc('#2C2F80')
        rgb = np.broadcast_to(ice, X.shape + (3,)).copy()
        cx = .02 + .11 * (tri(Vw * 2.3 + .15) - .5); hw = .12
        vb = -.14 - .22 * np.abs(Xw) ** 1.5
        mo = furry(np.minimum((cx - hw) - Xw, Vw - vb), Vw * 1.3 - Xw, .05, 7)
        md = furry(np.minimum(Xw - (cx + hw), Vw - vb), Vw * 1.3 + Xw, .05, 7)
        rgb = mix(rgb, co, np.maximum(mo, md)); rgb = mix(rgb, nv, md * sm(-.04, .04, Vw - .30 + .55 * (Xw - .55) + (wob - .5) * .1))
    else:  # tori
        cream = hexc('#FCECD2'); o = hexc('#F0923A'); dk = hexc('#5C4047')
        rgb = np.broadcast_to(cream, X.shape + (3,)).copy()
        cx = .03 + .05 * np.sin(Vw * 4.5); hw = .075 + .02 * np.sin(Vw * 8 + 1)
        vb = -.14 - .22 * np.abs(Xw) ** 1.5
        mo = furry(np.minimum((cx - hw) - Xw, Vw - vb), Vw * 1.3 - Xw, .05, 7)
        md = furry(np.minimum(Xw - (cx + hw), Vw - vb), Vw * 1.3 + Xw, .05, 7)
        rgb = mix(rgb, o, mo); rgb = mix(rgb, dk, md)
        rgb = mix(rgb, hexc('#F3A093'), (ell(X, V, .58, -.34, .16, .085, soft=.9) + ell(X, V, -.58, -.34, .16, .085, soft=.9)) * .5)
        ink = np.zeros(X.shape)
        for s in (-1, 1):
            ink = np.maximum(ink, stroke(X, V, [(s * .26, .50), (s * .40, .58), (s * .54, .50)], .02, (.6, .6)))
            ox = s * (E['x'] + E['rx'] * .84); oy = E['v'] + E['rv'] * .25
            ink = np.maximum(ink, stroke(X, V, [(ox, oy), (ox + s * .09, oy + .10)], .02, (1, .2)))
        # open smile with tongue and one little fang
        mth = ell(X, V, 0, -.52, .15, .13, soft=.12) * (V < -.445 + .02 * np.cos(X * 20))
        ink = np.maximum(ink, stroke(X, V, [(0, -.39), (0, -.44)], .013))
        ink = np.maximum(ink, stroke(X, V, [(-.21, -.40), (-.11, -.455), (0, -.44), (.11, -.455), (.21, -.40)], .015, (.4, .4)))
        ink = np.maximum(ink, (ell(X, V, 0, -.52, .165, .145, soft=.08) - ell(X, V, 0, -.52, .15, .13, soft=.08)).clip(0, 1) * (V < -.45))
    for i, s in enumerate((-1, 1)):      # fur around the eye matches the eyelid shells
        pass
    rgb = _shade(rgb, X, V, F, wob, .10)
    return np.clip(rgb, 0, 1)


def body_tex(name, S, A, st, wob):
    """S: canonical spine coordinate (cells). A: angle around (0 = top). Mid tile S in [1.25,2.25] is periodic."""
    a = np.abs(A); Sw = S + (wob - .5) * .04
    per = 2 * np.pi * S
    if name in ('salgu', 'huchu'):
        base, belly, dk = (hexc('#F2983C'), hexc('#FCEACB'), hexc('#C9621F')) if name == 'salgu' else (hexc('#93898B'), hexc('#D3C6BA'), hexc('#5F5661'))
        rgb = np.broadcast_to(base, S.shape + (3,)).copy()
        w = (.07 if name == 'salgu' else .08) * sm(.24, .70, a) * (1 + .25 * np.sin(per + 1))
        q = (((2 * (Sw + .30 * (a - .3))) + .5) % 1 - .5) / 2
        rgb = mix(rgb, dk, (1 - sm(w * .6, w * 1.3 + 1e-4, np.abs(q))) * .92)
        hw = .25 + .035 * np.sin(per) + .65 * sm(.95, .35, S)
        rgb = mix(rgb, belly, furry(hw - a, S, .07, 7, .03))
    elif name == 'bam':
        rgb = np.broadcast_to(hexc('#473340'), S.shape + (3,)).copy()
        rgb = mix(rgb, hexc('#5B4350'), sm(.9, .0, a) * .35)
        rgb = mix(rgb, hexc('#F7EAD2'), furry(np.minimum(.30 - a, .62 - S), A, .08, 3, .04))
    elif name == 'moka':
        rgb = np.broadcast_to(hexc('#F9E8CB'), S.shape + (3,)).copy()
        f = np.maximum(.20 - np.hypot((((S - .15) % 1) - .5) / .30, (A - 1.45) / .62) * .2, .2 - np.hypot((((S - .65) % 1) - .5) / .22, (A + 1.6) / .5) * .2)
        f = np.maximum(f, .2 - np.hypot((S - 3.0) / .42, (A - .9) / .8) * .2)
        rgb = mix(rgb, hexc('#9C6B43'), furry(f, S * 2 + A, .022, 6, .012))
    else:  # tori: calico saddle on the back (top), cream sides
        rgb = np.broadcast_to(hexc('#FCECD2'), S.shape + (3,)).copy()
        Aw = A + (wob - .5) * .5
        def patch(c, ca, rs, ra, per1=True):
            ds = (((S - c + .5) % 1) - .5) if per1 else (S - c)
            return furry(1 - np.hypot(ds / rs, (Aw - ca) / ra), S * 2 + A, .10, 6, .05)
        org = np.maximum(patch(.86, .55, .30, .80), patch(.42, -1.15, .20, .45))
        org = np.maximum(org, patch(.72, -.35, .26, .60, False))
        drk = np.maximum(patch(.34, -.30, .33, .85), patch(3.12, .35, .30, .9, False))
        rgb = mix(rgb, hexc('#F0923A'), org); rgb = mix(rgb, hexc('#5C4047'), drk)
    rgb = _streak(rgb, st, .06)
    g = sm(.75, 1.9, a) * .26     # painted form: warm darker flanks
    rgb = rgb * (1 - g[..., None] * (1 - np.array([.88, .72, .70])))
    return np.clip(rgb, 0, 1)


def eye_tex(name, n=192):
    q = np.linspace(-1, 1, n); X, Y = np.meshgrid(q, q); r = np.hypot(X, Y)
    spec = dict(
        salgu=('#F7F0CC', '#557F2B', '#A8C74E', '#35561E', .37, (.40, .62), '#24161A'),
        moka=('#F6E9C8', '#B5741F', '#EDBE52', '#7A4A16', .40, (.46, .50), '#2A1810'),
        huchu=('#F8F2F5', '#7B4FAE', '#CDA6E8', '#4A2C6E', .50, (.50, .74), '#2A1836'),
        bam=('#F3C431', '#E0A01E', '#F8D648', '#B67A14', .66, (.24, .28), '#33202A'),
        tori=('#FBF4DE', '#A85A1B', '#EBA33F', '#6E3912', .45, (.50, .68), '#331A16'))[name]
    scl, top, bot, rim, ir, pup, pc = spec
    rgb = np.broadcast_to(hexc(scl), X.shape + (3,)).copy()
    rgb = mix(rgb, hexc(scl) * .86, sm(.3, .9, r))
    iris = 1 - sm(ir * .94, ir * 1.02, r)
    g = sm(-ir, ir * .8, -Y)
    ic = mix(np.broadcast_to(hexc(top), X.shape + (3,)).copy(), hexc(bot), g * sm(.15, .95, r / ir))
    ic = mix(ic, hexc(rim), sm(ir * .78, ir, r) * .8)
    ang = np.arctan2(Y, X); ic = ic * (1 + (tri(ang * 9) - .5)[..., None] * .07)
    rgb = mix(rgb, ic, iris)
    rgb = mix(rgb, hexc(pc), ell(X, Y, 0, 0, ir * pup[0], ir * pup[1], soft=.12))
    rgb = rgb * (1 - (sm(.0, ir * 1.1, Y) * .22)[..., None])       # lid shadow
    rgb = mix(rgb, np.ones(3), ell(X, Y, -ir * .34, ir * .42, ir * .24, ir * .24, soft=.2))
    rgb = mix(rgb, np.ones(3), ell(X, Y, ir * .34, -ir * .40, ir * .10, ir * .10, soft=.3) * .9)
    return np.clip(rgb, 0, 1)


def cloth_tex(main, second, stitch, n=256):
    """Atlas: left half main fabric with stitched hems, right half secondary panel (lapel/pocket)."""
    v = np.linspace(0, 1, n); u = np.linspace(0, 2, 2 * n); U, Vv = np.meshgrid(u, v)
    left = U < 1; uu = U % 1
    rgb = np.where(left[..., None], hexc(main), hexc(second)) * np.ones(U.shape + (3,))
    weave = fbm(n, 2 * n, 40, 80, 5, 2); fold = fbm(n, 2 * n, 2, 10, 9, 3)
    k = np.where(left, 1., .25)[..., None]
    rgb = rgb * (1 + (weave[..., None] - .5) * .08 * k) * (1 - (sm(.45, .8, fold) * .16)[..., None] * np.array([.6, .9, .8]) * k)
    rgb = rgb * (1 - ((sm(.3, .0, uu) + sm(.7, 1., uu)) * .14)[..., None])
    edge = np.minimum(np.minimum(uu, 1 - uu), np.minimum(Vv, 1 - Vv))
    along = np.where(np.minimum(uu, 1 - uu) < np.minimum(Vv, 1 - Vv), Vv, uu)
    dash = (np.abs(edge - .055) < .012) & ((along * 22) % 1 < .6)
    rgb = mix(rgb, hexc(stitch), dash * .85)
    return np.clip(rgb, 0, 1)


def body_tile(name, n=512):
    """Flat-colour body pattern, seamless: S wraps every 2 cells along the spine, A wraps around the body (0 = belly)."""
    S, A = np.meshgrid(np.linspace(0, 2, n, endpoint=False), np.linspace(-np.pi, np.pi, n // 2)); a = np.abs(A)
    wob = (fbm(n // 2, n, 3, 4, 11, 2, tx=True) - .5)
    dS = lambda c: (S - c + 1) % 2 - 1
    dA = lambda c: (A - c + np.pi) % (2 * np.pi) - np.pi
    spot = lambda cs, ca, rs, ra: sm(1.06, .94, np.hypot(dS(cs) / rs, dA(ca) / ra) + wob * .25)
    if name in ('salgu', 'huchu'):
        base, belly, dk = (hexc('#F2983C'), hexc('#FCEACB'), hexc('#C9621F')) if name == 'salgu' else (hexc('#C4C1CD'), hexc('#F8EFDD'), hexc('#7B7584'))
        rgb = np.broadcast_to(base, S.shape + (3,)).copy()
        q = np.abs(((S * 2 + .22 * np.cos(A) + wob * .12) % 1) - .5)                 # four bold bands per tile, tapering toward the belly
        sg = name == 'salgu'                                                       # 후추's bars are fatter and run further in over a narrower belly
        rgb = mix(rgb, dk, sm(.02, -.02, q - (.17 * sm(.95, 1.7, a) if sg else .20 * sm(.36, .62, a))))
        rgb = mix(rgb, belly, sm(.04, -.04, a - (.68 + wob * .2 if sg else .50 + wob * .12)))
    elif name == 'bam':
        rgb = np.broadcast_to(hexc('#473340'), S.shape + (3,)).copy()
    elif name == 'moka':
        rgb = np.broadcast_to(hexc('#F9E8CB'), S.shape + (3,)).copy()
        rgb = mix(rgb, hexc('#9C6B43'), np.maximum(spot(.45, 1.7, .36, 1.0), spot(1.45, -1.5, .30, .9)))
        rgb = mix(rgb, hexc('#9C6B43'), sm(.02, -.02, np.abs(((S * 3 + .12 + wob * .1) % 1) - .5) - .10 * sm(2.1, 2.7, a)))      # brown bars across the back: what shows when she sits as a loaf
    elif name in ('mint', 'kongi', 'sora', 'jadu', 'gyeoja'):      # one coat colour with a paler belly: narrow on some, right round the flanks on others
        base, belly, w = dict(mint=('#93C3A2', '#FBEBD3', 1.5), kongi=('#6E9A3C', '#E8F0A4', 1.15), sora=('#93CDEF', '#FFFDF6', 1.0), jadu=('#8E4E9C', '#DDB6E6', .34), gyeoja=('#EDB840', '#F6D068', .5))[name]
        rgb = np.broadcast_to(hexc(base), S.shape + (3,)).copy()
        rgb = mix(rgb, hexc(belly), sm(.04, -.04, a - (w + wob * .15)))
    elif name == 'rosie':      # smooth pink, one big cream patch on the haunch
        rgb = np.broadcast_to(hexc('#EE98AA'), S.shape + (3,)).copy()
        rgb = mix(rgb, hexc('#FBEAD2'), spot(1.5, .7, .40, .9))
    elif name == 'dari':       # cobalt with navy patches over the back, a pale belly
        rgb = np.broadcast_to(hexc('#3F5FC4'), S.shape + (3,)).copy()
        rgb = mix(rgb, hexc('#2C2F80'), np.maximum(np.maximum(spot(.40, 2.3, .40, 1.0), spot(1.55, 1.5, .26, .7)), np.maximum(spot(1.30, -2.2, .40, 1.0), spot(.45, -1.3, .22, .6))))
        rgb = mix(rgb, hexc('#E6EEFB'), sm(.04, -.04, a - (.45 + wob * .15)))
    else:
        rgb = np.broadcast_to(hexc('#FCECD2'), S.shape + (3,)).copy()
        rgb = mix(rgb, hexc('#F0923A'), np.maximum(spot(.40, 1.9, .40, 1.1), spot(1.55, 1.2, .26, .7)))
        rgb = mix(rgb, hexc('#5C4047'), np.maximum(spot(1.30, -1.9, .40, 1.1), spot(.35, -1.2, .22, .6)))
    return np.clip(rgb, 0, 1)
