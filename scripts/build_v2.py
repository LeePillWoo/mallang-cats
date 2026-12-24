"""The twelve cats' second models: 살구's trial (rounder heads with one big soft ruff, cupped ears, painted pads, stripes and cloth) carried over to everybody.

  blender --background --factory-startup --python scripts/build_v2.py [-- names... | all]

Writes assets/v2/cat-N.glb and, when all twelve are built together, blender/cats-v2.blend. The first models (assets/cat-N.glb, cats.blend) are never touched.
Same contract with cats.js as build_soft.py (part names, _param, userData), so the game poses them alike. What a model wants drawn or sized differently from the
CATS table there (its face, how thick its tail is) rides along in the body's userData.cat (JSON).

One set of tools — head(), ear(), leg(), tail(), Body, Cloth — and one row per cat in V2. Everything small is PAINTED (an atlas per cat) rather than built from
little lumps: a lump gets an ink outline of its own, and at the size of the game (a cell is ~70 px) a paw full of outlined pads or a coat full of buttons is a smear.
Patterns, colours and proportions start from the first models' tables (paint.py, build_cats.py), so each stays the same cat.
"""
import bpy, sys, os, math, json
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import paint as P
from paint import hexc, sm, stroke, ell
import build_soft as BS
from build_cats import MB, quads, cr3, sweep, blob, nrm, Head, build_nose, build_whiskers, build_glasses, build_flap, uv_r, material, CATS, ROOT
from build_soft import PB, Soft, Wear, anchor

OUT = os.path.join(ROOT, 'assets', 'v2'); os.makedirs(OUT, exist_ok=True)
full = lambda c, like: np.broadcast_to(hexc(c).astype(np.float32), like.shape + (3,)).copy()


def mix(base, color, m):                                             # paint.mix, touching only the rows where there is something to lay on (most marks are small)
    m = np.asarray(m); r = np.flatnonzero(m.any(1)) if m.ndim == 2 else ()
    if not len(r): return base if m.ndim == 2 else P.mix(base, color, m)
    a, b = r[0], r[-1] + 1; k = m[a:b, :, None].astype(base.dtype); out = base.copy(); c = np.asarray(color, base.dtype); out[a:b] = base[a:b] * (1 - k) + (c[a:b] if c.ndim == 3 else c) * k; return out


def bake(name, rgb):
    h, w, _ = rgb.shape; img = bpy.data.images.new(name, w, h, alpha=False)
    img.pixels.foreach_set(np.concatenate([np.clip(rgb, 0, 1), np.ones((h, w, 1))], -1).astype(np.float32).ravel()); img.pack(); return img


half = lambda a: (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4                       # painted at twice the size and halved: clean edges



# ---------------------------------------------------------------- the atlas: each part paints its own tile, uv given back in the atlas
class Atlas:
    W, H = 1024, 1280; T = dict(leg=(0, 0, 512, 256), hind=(512, 0, 512, 256), tail=(0, 256, 1024, 128), ear_L=(0, 384, 256, 256), ear_R=(256, 384, 256, 256), prop=(512, 384, 256, 256), dot=(768, 384, 64, 64), cloth=(0, 640, 1024, 640))

    def __init__(s): s.px = np.ones((s.H, s.W, 3))

    def grid(s, k): _, _, w, h = s.T[k]; return np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)

    def put(s, k, rgb): x, y, w, h = s.T[k]; s.px[y:y + h, x:x + w] = rgb

    def uv(s, k, u, v):
        x, y, w, h = s.T[k]; e = 1.6                                                                    # keep off the tile's edge, so nothing bleeds in
        return np.stack([(x + e + np.asarray(u) * (w - 2 * e)) / s.W, (y + e + np.asarray(v) * (h - 2 * e)) / s.H], -1)

    def white(s, mb): w = s.uv('dot', .5, .5); mb.uv = [np.broadcast_to(w, u.shape).copy() for u in mb.uv]; return mb      # a mesh coloured by its vertices alone


def leg(at, key, L, rad, c):
    """A plump leg along +X: a soft forearm that swells into a paw with three toes to its outline. Pads (under) and toe lines (over) are painted, bars and mitten too. rad: (x share, half width, half height)."""
    K, M = 22, 18; x0 = -.12; e = (1 - np.cos(np.linspace(0, np.pi, K))) / 2; tt = .35 * np.linspace(0, 1, K) + .65 * e; tt = .002 + .9965 * tt      # rings crowd toward both round ends
    x = x0 + (L - x0) * tt; R = np.array(rad)
    def size(xx):
        t = (xx - x0) / (L - x0); a = np.interp(t, np.linspace(0, 1, 60), np.convolve(np.pad(np.interp(np.linspace(0, 1, 60), R[:, 0], R[:, 1]), 6, 'edge'), np.ones(13) / 13, 'valid'))
        b = np.interp(t, R[:, 0], R[:, 2]); ends = np.sqrt(np.clip(1 - np.clip((t - .74) / .26, 0, 1) ** 2.3, 0, 1)) * np.sqrt(np.clip(1 - np.clip((.30 - t) / .30, 0, 1) ** 2.2, 0, 1)); return a * ends, b * ends
    a, b = size(x); ph = np.linspace(0, 2 * np.pi, M + 1); XX, PH = np.meshgrid(x, ph, indexing='ij'); aa, bb = a[:, None], b[:, None]
    y = aa * np.cos(PH); z = bb * np.sin(PH); pw = max(r[1] for r in rad[2:]); tip = sm(.62, 1., (XX - x0) / (L - x0))
    XX = XX + tip * (.026 * np.abs(np.cos(np.clip(y / pw, -1, 1) * 1.5 * np.pi)) - .02 * (y / pw) ** 2)
    V = np.stack([XX, y, z], -1).reshape(-1, 3); U, W = np.meshgrid(tt, ph / (2 * np.pi), indexing='ij')
    V = np.vstack([V, [x0 - .001, 0, 0], [XX[-1].mean() + .002, 0, 0]]); uv = at.uv(key, np.append(U.ravel(), [0, 1]), np.append(W.ravel(), [.5, .5])); n = K * (M + 1)
    F = quads(K, M + 1) + [(n, j + 1, j) for j in range(M)] + [(n + 1, (K - 1) * (M + 1) + j, (K - 1) * (M + 1) + j + 1) for j in range(M)]
    # paint
    u, v = at.grid(key); px = x0 + (L - x0) * u; pa, _ = size(px); p_ = v * 2 * np.pi; py = pa * np.cos(p_); px = px + sm(.62, 1., u) * (.026 * np.abs(np.cos(np.clip(py / pw, -1, 1) * 1.5 * np.pi)) - .02 * (py / pw) ** 2); under = np.sin(p_) < 0
    rgb = full(c['fur'], u); rgb = mix(rgb, hexc(c['lt']), sm(.2, 1, np.abs(np.sin(p_))) * .5)
    cut = x0 + (L - x0) * c.get('cut', .50) + .016 * np.sin(p_ * 5)                                                # where the white mitten starts
    for c_ in (.24, .40) if c.get('bar') else (): rgb = mix(rgb, hexc(c['bar']), sm(.022, .012, np.abs(px - (x0 + (L - x0) * c_) - .012 * np.sin(p_ * 2))) * .92)
    rgb = mix(rgb, hexc(c['paw']), sm(-.012, .012, px - cut))
    if c.get('cuff'): rgb = mix(rgb, hexc(c['cuff']), sm(.024, .014, np.abs(px - cut + .02)))
    big = P.sm(-.10, .10, 1 - (np.abs((px - (L - .150)) / .050) ** 2.4 + np.abs(py / .066) ** 2.4))
    pad = big
    for dy, dx, r in ((-.088, -.070, .025), (-.032, -.034, .027), (.032, -.034, .027), (.088, -.070, .025)): pad = np.maximum(pad, P.sm(-.14, .14, 1 - np.hypot((px - (L + dx)) / r, (py - dy) / r)))
    rgb = np.where(under[..., None], mix(rgb, hexc(c.get('pad', '#F28F94')), pad), rgb)
    rgb = np.where(under[..., None], mix(rgb, hexc(c.get('pad2', '#FBC0BC')), P.sm(-.2, .2, 1 - np.hypot((px - (L - .138)) / .020, (py - .022) / .026)) * .8), rgb)
    toe = np.maximum(*[stroke(px, py, [(L - .06, s * .044), (L - .02, s * .047), (L + .02, s * .05)], .0048, (.4, 1)) for s in (-1, 1)])
    rgb = np.where(under[..., None], rgb, mix(rgb, hexc(c.get('toe', '#D9A08A')), toe * .9)); at.put(key, rgb)
    return MB().add(V, F, uv)


def tail(at, c):
    """Round where it leaves the cat. A slim one is fattest past the middle and drawn to a soft point; a plume (c['plume']) is a fox's brush, slim at the root, swelling
    to two thirds of the way and rounded off, flatter than wide. kind: bars | tip (another colour from `at` on, its edge a zigzag of fur) | plain."""
    r0, plume = c['r'], c.get('plume'); K, M = 34, 14; T, PH = np.meshgrid(np.linspace(0, 1, K), np.linspace(-np.pi / 2, 1.5 * np.pi, M + 1), indexing='ij'); t, ph = T.ravel(), PH.ravel(); ph0 = ph
    root = np.sqrt(np.clip(1 - np.clip(1 - t / .08, 0, 1) ** 2, .02, 1))
    if plume: r = np.maximum(r0 * (.62 + .38 * sm(0, .55, t)) * np.clip(1 - sm(.68, 1., t) ** 2.2, 0, 1) ** .5, .010) * root; cx, sx = np.cos(ph), np.sin(ph) * .74; r = r * np.hypot(cx, sx); ph = np.arctan2(sx, cx)
    else: r = r0 * (.80 + .22 * np.sin(np.pi * np.clip(t * .95, 0, 1))) * np.sqrt(np.clip(1 - sm(.70, 1., t) ** 1.7, .004, 1)) * root
    Pm = np.stack([t, ph, r], -1); V = np.stack([r * np.cos(ph), -(BS.Y0 + BS.LC + t * .9), .12 + r * np.sin(ph)], -1); n = len(Pm)
    V = np.vstack([V, [0, -(BS.Y0 + BS.LC), .12], [0, -(BS.Y0 + BS.LC + .9), .12]]); Pm = np.vstack([Pm, [0, 0, 0], [1, 0, 0]])
    F = quads(K, M + 1) + [(n, j, j + 1) for j in range(M)] + [(n + 1, (K - 1) * (M + 1) + j + 1, (K - 1) * (M + 1) + j) for j in range(M)]
    u, v = at.grid('tail'); rgb = mix(full(c['fur'], u), hexc(c['lt']), sm(-.2, 1, -np.cos(v * 2 * np.pi)) * .7)                # lit along the top
    if c['kind'] == 'bars':
        q = np.abs(((u + .010 * np.sin(v * 4 * np.pi)) * c.get('n', 6.2) + .42) % 1 - .5); rgb = mix(rgb, hexc(c['tip']), np.maximum(sm(.03, -.03, q - c.get('bw', .17)), sm(-.012, .012, u - .90)) * .92)
    elif c['kind'] == 'tip':
        e = u - c['at'] - .045 * (P.tri(v * 5) - .5); rgb = mix(rgb, hexc(c['tip']), sm(-.008, .008, e)); rgb = mix(rgb, hexc(c.get('tip2', c['tip'])), sm(.02, .2, e) * sm(-.2, 1, -np.cos(v * 2 * np.pi)) * .8)
    at.put('tail', rgb); return PB().add(V, F, at.uv('tail', Pm[:, 0], np.append((ph0 + np.pi / 2) / (2 * np.pi), [.5, .5])), None, Pm)


def ear(H, at, side, c):
    """A broad ear with a rounded tip, cupped: its inside is painted pink, deeper at the root, with a pale brush of fur at the inner edge.
    fold: bent over at `fold_t` of its height by so many degrees, so its back shows."""
    key = 'ear_' + 'LR'[side > 0]; x, v, splay, h, w = c['x'], c['v'], c['splay'], c['h'], c['w']
    base, _ = H.at(side * x, v); base = base - [0, 0, .07]; sp = math.radians(splay); td = nrm(np.array([side * math.sin(sp), math.cos(sp), -.06])); nd = np.array([side * .22, 0, 1.]); nd = nrm(nd - td * (nd @ td)); ud = np.cross(td, nd)
    if ud[0] * side < 0: ud = -ud                                                                     # outward
    ts = np.concatenate([[-.30, -.12], 1 - (1 - np.linspace(0, 1, 11)) ** 1.9])[:-1]; M = 18; ph = np.linspace(0, 2 * np.pi, M + 1); V = []; UV = []
    wide = lambda t: w * np.clip(1 - np.clip(t, 0, 1) ** 1.25, 0, 1) ** .74 * (1 + .06 * np.sin(np.pi * np.clip(t, 0, 1)))
    for t in ts:
        wt = wide(t); co, s_ = np.cos(ph), np.sin(ph); T = .036 * (1 - max(t, 0)) + .020; nn = -.30 * wt * (1 - co * co) + T * np.sign(s_) * np.abs(s_) ** .6
        V.append(base + td * (t * h) + ud * (wt * co + .10 * max(t, 0) ** 1.5 * h)[:, None] + nd * nn[:, None])
        UV.append(np.stack([.5 + .25 * co, np.full(M + 1, (t + .3) / 1.3)], -1) + np.where(s_[:, None] >= 0, [0, 0], [10, 0]))
    V = np.concatenate(V); UV = np.concatenate(UV); n = len(V); K = len(ts)
    V = np.vstack([V, base + td * h * 1.005 + ud * .10 * h, base - td * .3 * h]); UV = np.vstack([UV, [10.5, 1], [10.5, 0]])
    if 'fold' in c:
        hinge = base + td * c['fold_t'] * h; r = V - hinge; rt, rn = r @ td, r @ nd; A = math.radians(c['fold']) * sm(c['fold_t'] - .14, c['fold_t'] + .30, rt / h + c['fold_t'])
        V = hinge + np.outer(r @ ud, ud) + np.outer(rt * np.cos(A) - rn * np.sin(A), td) + np.outer(rt * np.sin(A) + rn * np.cos(A), nd)
    F = quads(K, M + 1) + [(n, (K - 1) * (M + 1) + j, (K - 1) * (M + 1) + j + 1) for j in range(M)] + [(n + 1, j + 1, j) for j in range(M)]
    back = UV[:, 0] > 5; u = np.where(back, .02 + 0 * UV[:, 0], UV[:, 0])                                           # (the back is one flat colour: the tile's edge)
    g, vv = at.grid(key); t = vv * 1.3 - .3; q = (g - .5) * 4                                    # q: -1 inner edge .. 1 outer edge
    rgb = full(c['back'], g); rgb = mix(rgb, hexc(c.get('tip', c['back'])), sm(.42, .56, t + .05 * P.tri(g * 9))); rim = sm(.0, .06, .84 - np.abs(q)) * sm(.86, .78, t)
    pk = mix(full(c.get('pink', '#F7AAA2'), g), hexc(c.get('deep', '#E8837E')), sm(.45, -.05, t)); rgb = rgb * (1 - rim[..., None]) + pk * rim[..., None]
    fur = np.zeros(g.shape)
    for c0, c1, t1 in ((-.72, -.34, .50), (-.52, -.04, .40), (-.28, .24, .30)): fur = np.maximum(fur, stroke(q, t, [(c0, -.05), (c0 + .1, t1 * .5), (c1, t1)], .12, (1, .0), .15))
    at.put(key, mix(rgb, hexc(c.get('fur', '#FFDACB')), fur * .75 * (np.abs(q) < .97)))
    return MB().add(V, F, at.uv(key, u, np.clip(UV[:, 1], 0, 1))), H.at(side * x, v)[0]


def lock(root, d, L, w, curl, c0, c1, nz):
    """One big soft lock of the ruff: a flattened leaf that bends as it goes and ends in a point. nz: which way it faces."""
    K, M = 8, 7; t = np.linspace(0, 1, K); d = nrm(d); sd = nrm(np.cross(nz, d)); C = root + np.outer(t, d) * L + np.outer(t * t, sd) * curl
    T = nrm(np.gradient(C, axis=0)); wd = w * np.clip((1 - t ** 1.8), .03, 1) ** .8 * (.86 + .3 * np.sin(np.pi * np.minimum(1, t * 1.3))); ph = np.linspace(0, 2 * np.pi, M, endpoint=False)
    V = []; N = []; Cc = []
    for i in range(K):
        s_ = nrm(np.cross(nz, T[i]))
        for p_ in ph: V.append(C[i] + s_ * wd[i] * math.cos(p_) + nz * wd[i] * .42 * math.sin(p_)); N.append(s_ * math.cos(p_) + nz * (math.sin(p_) + .9)); Cc.append(P.mix(c0, c1, np.array(float(sm(.25, .95, t[i])))))
    V.append(C[-1] + T[-1] * w * .10); N.append(T[-1] + nz * .6); Cc.append(c1); n = K * M
    return np.array(V), quads(K, M, True) + [(n, n - M + j, n - M + (j + 1) % M) for j in range(M)] + [tuple(range(M))[::-1]], nrm(np.array(N)), np.array(Cc)


# A lock of the ruff: X, V on the skull; the way it points, degrees; length; half width; how much it bends, + = upward
def head(H, c):
    NR, NS = 34, 50; mb = MB(); th = np.linspace(0, np.pi, NR + 1)[1:-1]; ph = np.linspace(0, 2 * np.pi, NS, endpoint=False); TH, PH = np.meshgrid(th, ph, indexing='ij')
    d = np.vstack([np.stack([np.sin(TH) * np.cos(PH), np.sin(TH) * np.sin(PH), np.cos(TH)], -1).reshape(-1, 3), [0, 0, 1], [0, 0, -1]]); r = uv_r(np.concatenate([TH.ravel(), [0, np.pi]])); pv = np.concatenate([PH.ravel(), [0, 0]])
    F = quads(NR - 1, NS, True); a = (NR - 1) * NS
    for j in range(NS): j2 = (j + 1) % NS; F += [(a, j, j2), (a + 1, (NR - 2) * NS + j2, (NR - 2) * NS + j)]
    mb.add(H.surf(d), F, .5 + .5 * np.stack([r * np.cos(pv), r * np.sin(pv)], -1)); norms = []
    for crown, rows in ((0, c.get('ruff', [])), (1, c.get('crown', []))):
        for X, V, ang, L, w, cu, *col in rows:
            for sg in ((1,) if crown else (-1, 1)):
                dr = H.dir_of(sg * X, V); root = H.surf(dr[None])[0]; a_ = math.radians(ang if sg > 0 else 180 - ang); dv = np.array([math.cos(a_), math.sin(a_), .02])
                c0, c1 = col[sg > 0] if col else c['crowncol'] if crown else c['ruffcol']
                tv, tf, tn, tc = lock(root - dv * .075 + np.array([0, 0, .05 if crown else .02]), dv, L + .075, w, cu * (1 if crown else sg), hexc(c0), hexc(c1), np.array([0, 0, 1.]))
                mb.add(tv, tf, (.012, .012), tc); norms.append((mb.n - len(tv), tn))                    # (their uv is the white corner of the head's picture)
    return mb, norms


def set_normals(o, norms=()):
    me = o.data
    n = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('normal', n); N = n.reshape(-1, 3).copy()
    P_ = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P_); _, inv = np.unique(np.round(P_.reshape(-1, 3), 5), axis=0, return_inverse=True); inv = inv.ravel()
    S_ = np.zeros((inv.max() + 1, 3)); np.add.at(S_, inv, N); N = nrm(S_[inv])                         # a painted part is cut open along one line: both lips of the cut share one normal, or the ink splits there
    for it in norms: N[it[0]:it[0] + len(it[1])] = it[1]
    me.normals_split_custom_set_from_vertices(N.tolist())


class Body(Soft):
    """The same sections with softer proportions: sloping shoulders, a dip at the waist, a rounder tummy and fuller hips."""
    def __init__(s, ga=1., gh=1.):
        super().__init__(ga, gh); u = s.u; g = lambda c, w: np.exp(-((u - c) / w) ** 2); k = 1 - .035 * g(.42, .13) + .055 * g(.74, .16) - .03 * g(.05, .1); s.a = s.a * k; s.h = s.h * (1 + .05 * g(.68, .16)); s.lift = s.lift * k


# ---------------------------------------------------------------- coats
def head_tex(name, c, X, V, F, R, wob):
    """The pattern (the first model's, or painted here where the old one carried ink), then the same finish on everybody: sun on the brow, a pale ring round each eye that lifts it off the coat, blush."""
    Xw = X + (wob - .5) * .04; Vw = V + (np.roll(wob, 97, 1) - .5) * .04; ang = np.arctan2(Vw + .45, Xw); front = F > 0
    if name == 'salgu':
        rgb = mix(full('#F59A3C', X), hexc('#F6A045'), sm(.55, .85, np.abs(X))); m = stroke(Xw, Vw, [(0, 1.02), (0, .82), (0, .50)], .062, (.9, 0), .2)      # three broad tapering stripes on the brow, two more by each ear
        for s in (-1, 1):
            for pts, w in (([(s * .20, 1.0), (s * .215, .80), (s * .155, .54)], .055), ([(s * 1.02, .20), (s * .88, .11), (s * .73, .10)], .05), ([(s * 1.02, -.08), (s * .90, -.14), (s * .76, -.13)], .05)): m = np.maximum(m, stroke(Xw, Vw, pts, w, (.9, 0), .2))
        rgb = mix(rgb, hexc('#D0661F'), m * .92 * (F > -.2)); lit = m
        f = 1 - np.sqrt((Xw / .80) ** 2 + ((Vw + .64) / .49) ** 2); f = np.maximum(f, np.where((Vw < .44) & (Vw > -.4), 1 - np.abs(Xw) / (.035 + .15 * sm(.42, -.2, Vw)), -1) * .3); mz = P.furry(f, ang, .07, 5, .025) * front
        rgb = mix(rgb, hexc('#FFF0D6'), mz)
    elif name == 'bam':        # a wide cream muzzle and a thin crooked blaze
        rgb = full('#4A3642', X); mz = P.furry(1 - np.sqrt((Xw / .74) ** 2 + ((Vw + .66) / .56) ** 2), ang, .07, 5, .025) * front
        mz = np.maximum(mz, stroke(Xw, Vw, [(.0, -.10), (.03, .15), (-.04, .40), (.0, .70)], .055, (1.6, .1), .2) * front); rgb = mix(rgb, hexc('#FBEFD9'), mz); lit = 0 * X
    else:
        rgb = P.head_tex(name, X, V, F, None, wob, dict(x=.4, v=.1, rx=.25, rv=.3, lid=None)); rgb = rgb / (1 - (sm(.55, 1.15, np.sqrt(X * X + (V + .15) ** 2) + wob * .1) * .10 + (1 - F) * .05)[..., None] * (1 - np.array([.90, .74, .70]))); lit = mz = 0 * X
    keep = np.clip(1 - lit - mz, 0, 1)
    rgb = mix(rgb, hexc(c['lt']), ell(Xw, Vw, 0, .22, .62, .55, soft=.95) * c.get('sun', .6) * keep * (np.abs(rgb - hexc(c['fur'])).max(-1) < .12))
    e = c['eye']
    if c.get('ring'):
        for s, k in zip((-1, 1), c['ring'] if isinstance(c['ring'], tuple) else (c['ring'],) * 2): rgb = mix(rgb, hexc(k), ell(Xw, Vw, s * (e['x'] - .015), e['v'] + .045, .30, .25, soft=.7) * c.get('ringk', .55) * front * (1 - mz * .5))
    for s in (-1, 1): rgb = mix(rgb, hexc(c.get('blush', '#FF9C86')), ell(X, V, s * c.get('bx', .66), c.get('bv', -.26), .19, .12, soft=.95) * c.get('bk', .5) * front)
    return rgb * (1 - ((1 - F) * .14)[..., None] * (1 - np.array([.85, .66, .58])))


def body_tex(name, c, w=1024, h=512):
    """s runs 0..2 cells from the neck and wraps, A round the body (0 = belly)."""
    S, A = np.meshgrid(np.linspace(0, 2, w, endpoint=False), np.linspace(-np.pi, np.pi, h)); a = np.abs(A); wob = P.fbm(h, w, 4, 6, 11, 3, tx=True) - .5
    if name in ('salgu', 'huchu'):
        sg = name == 'salgu'; dk, cr = ('#D0661F', '#FFF0D6') if sg else ('#7B7584', '#F8EFDD')
        rgb = mix(full(c['fur'], S), hexc(c['lt']), sm(1.55, .7, a) * .7); rgb = mix(rgb, hexc('#EA8430' if sg else '#B4B0C0'), sm(1.7, 2.6, a) * .45)
        q = np.abs(((S + .13 * (a - 1.2) + wob * .06) / .40 + .30) % 1 - .5) * .40; wd = (.078 if sg else .086) * sm(*((.80, 1.75) if sg else (.42, 1.0)), a) * (1 - .25 * sm(2.4, 3.1, a))      # bars drawn to a point on the flank, slanting back
        rgb = mix(rgb, hexc(dk), sm(.012, -.012, q - wd) * .92); rgb = mix(rgb, hexc(dk), sm(.03, -.03, np.abs(a - np.pi) - .10) * .75)
        hw = (.66 if sg else .50) + .10 * np.sin(S * np.pi + .4) + wob * .15; rgb = mix(rgb, hexc(cr), sm(-.035, .035, hw - a + .055 * (P.tri(S * 7) - .5)))
        rgb = mix(rgb, hexc('#FFDDBB' if sg else '#F6DCD2'), ell(S, A, 1.52, 0, .42, .42, soft=.95) * .55)                    # a warm round tummy
        return rgb
    g = np.asarray(P.body_tile(name, w), np.float32); k = sm(-2.4, -2.9, A)[..., None]; g = g * (1 - k) + g[::-1] * k      # one side copied over the back's middle line, so the pattern meets itself there
    up = np.abs(g - hexc(c['fur'])).max(-1) < .04                              # the coat's own colour, not its markings
    g = mix(g, hexc(c['lt']), np.exp(-((a - 1.35) / .6) ** 2) * .55 * up)                                       # lit along both flanks, so a plain coat is round
    return mix(g, hexc(c.get('tummy', '#FFD9BB')), ell(S, A, 1.40, 0, .42, .42, soft=.95) * c.get('tk', .3))


# ---------------------------------------------------------------- clothes
class Cloth(Wear):
    """Wear, with one garment's surface painted: `paint(y, p, b)` colours it (y in cells from the neck as the game will show it, p the angle from the middle of the belly, b from the middle of the back;
    x = .42 × angle is about a cell), sheet() lays a slab of it. Loose pieces keep plain colours. ck: how much the game shortens clothes on a body this short."""
    def __init__(s, B, at, ck=1., p0=-np.pi, smax=1.6): super().__init__(B); s.at, s.ck, s.p0, s.smax, s.pic = at, ck, p0, smax, False

    def paint(s, fn):
        u, v = s.at.grid('cloth'); p = s.p0 + u * 2 * np.pi; w = lambda x: np.arctan2(np.sin(x), np.cos(x)); s.at.put('cloth', fn(v * s.smax * s.ck, w(p), w(p - np.pi)))

    def _add(s, Pm, F, col):
        uv = s.at.uv('cloth', np.clip((Pm[:, 1] - s.p0) / (2 * np.pi), 0, 1), np.clip(Pm[:, 0] / s.smax, 0, 1)) if s.pic else s.at.uv('dot', .5, .5)
        s.mb.add(s.B.pos(Pm, s.cells), F, uv, None if s.pic else col, Pm)

    def sheet(s, S, PSI, off, th): s.pic = True; s.grid(S, PSI, off, th, None); s.pic = False

    def lobe(s, s0, psi0, off0, w, h, col, dk):                      # one loop of a bow: pinched at the knot, swelling outward, pleated. w across (its sign: which side), h along the spine
        _, F, d = blob((0, 0, 0), (1, 1, 1), nr=9, ns=14); k = np.sign(w); q = sm(-1, .55, d[:, 0] * k); pl = (np.abs(np.cos(d[:, 1] * 7)) < .42) * (1 - sm(.25, .8, q))
        s._add(np.stack([s0 + d[:, 1] * h * (.30 + .70 * q) / s.ck, psi0 + (d[:, 0] * k + 1) * w / .42 * .5 * 1.0, off0 + abs(w) * .30 * (.5 + .5 * q) * (1 + d[:, 2])], -1), F, mix(np.broadcast_to(hexc(col), (len(d), 3)).copy(), hexc(dk), pl * .8 + .25 * (1 - q) * (1 - pl)))


def box(y, x, cy, cx, hy, hx, r=.03):                                 # signed distance to a rounded box, < 0 inside
    qy, qx = np.abs(y - cy) - hy + r, np.abs(x - cx) - hx + r; return np.hypot(np.maximum(qy, 0), np.maximum(qx, 0)) + np.minimum(np.maximum(qy, qx), 0) - r


fill = lambda rgb, d, col, k=1.: mix(rgb, hexc(col), sm(.006, -.006, d) * k)
line = lambda rgb, d, col, w=.012, k=1.: mix(rgb, hexc(col), sm(w + .005, w - .005, np.abs(d)) * k)


def pocket(rgb, y, x, cy, cx, hy, hx, col, dk, lt=None):                 # a patch pocket: a soft shadow, the patch, its hem, a stitched line
    d = box(y, x, cy, cx, hy, hx, min(hx, hy) * .5); rgb = mix(rgb, hexc(dk), sm(.035, -.01, d) * .45); rgb = fill(rgb, d, col); rgb = line(rgb, d, dk, .008, .8)
    top = np.abs(y - (cy - hy + .045)); return mix(rgb, hexc(lt or dk), sm(.012, .006, top) * (d < -.012) * .9)


def button(rgb, y, x, cy, cx, r, col, dk, holes=True):
    d = np.hypot(y - cy, x - cx) - r; rgb = mix(rgb, hexc(dk), sm(.022, -.004, d) * .8); rgb = fill(rgb, d, col); rgb = mix(rgb, np.ones(3), sm(.6, .2, np.hypot(y - cy + r * .35, x - cx + r * .3) / r) * .45)
    if holes:
        for q in (-1, 1): rgb = fill(rgb, np.hypot(y - cy, x - cx - q * r * .32) - r * .17, dk)
    return rgb


def flower(rgb, y, x, cy, cx, r, col, mid):
    for k in range(5): rgb = fill(rgb, np.hypot(y - cy - r * .62 * math.cos(k * 1.2566), x - cx - r * .62 * math.sin(k * 1.2566)) - r * .46, col)
    return fill(rgb, np.hypot(y - cy, x - cx) - r * .32, mid)


T = lambda n: np.linspace(0, 1, n)[:, None]
J = lambda n, a=-1, b=1: np.linspace(a, b, n)[None, :]


def vest(W, main, lt, dk, gold, L=1.09, bpsi=-.50, bs=(.945, 1.055), pock=(.70, .16, .98, .24), belt=True, wide=.62):
    """An open waistcoat with lapels, points at the hem, pocket flaps and two buttons."""
    t = T(9); gap = .06 + wide * (1 - np.clip(t / .55, 0, 1)) ** 1.5 + .30 * np.clip((t - .84) / .16, 0, 1) ** 1.3; psi = gap + (2 * np.pi - 2 * gap) * J(37, 0, 1); front = np.exp(-((np.minimum(psi, 2 * np.pi - psi) - .42) / .30) ** 2)
    end = lambda p: .12 + (L - .13) + .13 * np.exp(-((np.abs(p) - .42) / .30) ** 2)                      # where the hem is, round the body

    def pic(y, p, b):
        y = y / W.ck; x = .42 * p; rgb = full(main, y); rgb = mix(rgb, hexc(lt), np.exp(-((np.abs(p) - 1.4) / .5) ** 2) * .30)
        rgb = fill(rgb, end(p) - .055 - y, lt); rgb = line(rgb, end(p) - .055 - y, dk, .007, .7)                                       # a paler band along the hem
        ps, ph, pp, pw = pock
        for q in (-1, 1): d = box(y, x, ps + ph / 2, q * pp * .42, ph / 2, pw * .42, .04); rgb = mix(rgb, hexc(dk), sm(.03, -.01, d) * .5); rgb = fill(rgb, d, lt); rgb = line(rgb, d, dk, .007, .8)
        if belt: d = box(y, .42 * b, .80, 0, .045, .30, .03); rgb = fill(rgb, d, lt); rgb = line(rgb, d, dk, .007, .8); rgb = line(rgb, np.where(y > .85, b * .42, 1), dk, .007, .7)      # a half belt behind and the pleat under it: nothing hard on it, he lies on it
        return rgb
    W.paint(pic); W.sheet(.12 + (L - .13 + .13 * front) * t, psi, .012, .045)
    for k in (-1, 1): tt = T(6); w = J(3, 0, 1); W.grid(.12 + .47 * tt + 0 * w, k * (.09 + wide * (1 - tt) ** 1.5 + w * (.30 * np.sin(np.pi * (tt * .82 + .18)) ** .8 + .02)), .048, .022, hexc(lt))
    for sv in bs: W.ball(sv, bpsi, .045, .044, hexc(gold), (1, 1, .5))


def blaze(B, at, L, w, col):                                           # a white bib of fur on the chest, its edge in soft points
    W = Cloth(B, at); t = T(16); W.grid(L * t + 0 * J(11), J(11) * w * np.sin(np.pi * (.30 + .70 * t)) ** .8 * (1 + .16 * (P.tri(t * 4.5) - .5)), .005, .010, hexc(col)); return W.mb


def wear(name, B, at, ck):
    h = hexc; W = Cloth(B, at, ck, p0=0 if name in ('salgu', 'jadu', 'gyeoja') else -np.pi); tuft = None; j = J(41) * np.pi * (.999 if name in ('mint', 'kongi') else .985); seam = lambda rgb, d, col, k=.55: line(rgb, d, col, .007, k)
    if name == 'salgu': vest(W, '#2B8C86', '#4DAFA4', '#1D6964', '#F8C640')
    elif name == 'gyeoja':
        vest(W, '#6E7A32', '#8E9B49', '#4B5622', '#D9B43E', L=.84, bpsi=.24, bs=(.60, .72), pock=(.62, .07, .82, .24), wide=.55); tuft = blaze(B, at, 1.30, .46, '#FFF8EA')
    elif name == 'jadu':       # peach, closed with two wooden toggles; sprigs of flowers on both fronts, so there is one to see whichever side she lies on
        t = T(9); q = J(41, 0, 1); gap = .06 + .55 * (1 - t) ** 1.8; psi = gap + (2 * np.pi - 2 * gap) * q; Lj = 1.16

        def pic(y, p, b):
            x = .42 * p; e = (.12 + Lj) * ck; rgb = full('#FBD5AC', y); rgb = mix(rgb, h('#FFE8CC'), np.exp(-((np.abs(p) - 1.3) / .5) ** 2) * .7); rgb = fill(rgb, e - .06 - y, '#F3AE84'); rgb = seam(rgb, e - .06 - y, '#C97F55', .8)
            for s in (-1, 1):
                rgb = pocket(rgb, y, x, .59, s * .56, .095, .14, '#FFE8CC', '#D99467', '#F3AE84')
                for yy, xx, r, cc in ((.615, .56, .070, '#FFFFFF'), (.655, .635, .040, '#F48C9C'), (.655, .485, .040, '#F48C9C')):
                    rgb = mix(rgb, h('#7FAE50'), ell(y, x, yy + .055, s * (xx - .05), .035, .018, rot=s * .8, soft=.2)); rgb = flower(rgb, y, x, yy, s * xx, r, cc, '#F2B63A')
            return seam(rgb, .42 * b, '#D99467', .6)
        W.paint(pic); W.sheet(.12 + Lj * t + 0 * q, psi, .012, .05)
        for sv in (.82, 1.06): W.ball(sv, 0, .045, .05, h('#B8722E'), (2.0, 1.1, .6))
    elif name == 'moka':       # a red apron: bib with a cream pocket, skirt round the back below the tie, dabs of paint, and the bow behind
        def pic(y, p, b):
            x = .42 * p; rgb = full('#D8483D', y); rgb = mix(rgb, h('#E86152'), np.exp(-((y - .55) / .28) ** 2 - (p / .8) ** 2) * .7); rgb = seam(rgb, y - .82, '#9E2C28', .9)
            hem = (.95 + .40 + .035 * np.abs(np.sin(p * 5))) * ck; rgb = fill(rgb, hem - .075 - y, '#F9E6C4'); rgb = seam(rgb, hem - .075 - y, '#A8342E', .8)                       # the cream frill
            rgb = pocket(rgb, y, x, .56, 0, .115, .20, '#FBEACB', '#A8342E', '#D8483D')
            for q in (-1, 1): rgb = fill(rgb, np.maximum(np.abs(np.abs(x - q * .055) - 0) - .0, np.abs(y - .60)) * 1.4 - .042 + .02 * np.abs(y - .6), '#E8776A', .0)
            for yy, xx, r, cc in ((.98, .52, .055, '#F4BC2E'), (1.02, -.56, .05, '#3F7FD4'), (.90, -.44, .038, '#FFF8EA'), (.33, .30, .038, '#3F7FD4'), (.72, .34, .034, '#5FA83A'), (.36, -.30, .034, '#F4BC2E')): rgb = fill(rgb, np.hypot(y - yy, x - xx) - r * (1 + .15 * np.sin(np.arctan2(y - yy, x - xx) * 3)), cc)
            return rgb
        W.paint(pic); t = T(9); u = J(15); W.sheet(.10 + .97 * t + 0 * u, u * (.50 + .45 * sm(0, .3, t)) * np.sqrt(1 - .4 * sm(.8, 1, t) ** 2), .012, .06)
        u = J(41, -1, 1) * np.pi; t = T(6); W.sheet(.95 + (.40 + .035 * np.abs(np.sin(u * 5))) * t, u + 0 * t, .012, .046)
        W.ring(.07, .035, .018, .010, h('#D8483D')); W.ring(.95, .045, .018, .012, h('#B83A33'))
        for k in (-1, 1): W.lobe(.95, np.pi, .05, k * .27, .13, '#E4574A', '#A8342E'); W.ball(1.13, np.pi + k * .24, .05, .070, h('#D8483D'), (.55, 1.7, .4))
        W.ball(.95, np.pi, .07, .055, h('#C23F37'), (1, 1, .7))
    elif name == 'huchu':      # one short fat scarf with a knitted rib, its end lying on the chest with a fringe
        def pic(y, p, b):
            x = .42 * p; rgb = full('#C79FDA', y); rgb = mix(rgb, h('#DDBDEB'), sm(.16, .26, P.tri(y * 6.5) * .5) * .8); rgb = fill(rgb, .53 - y, '#F1E2F6'); return line(rgb, np.where(y > .545, np.abs(((x * 16) % 1) - .5) / 16, 1), '#A77BBE', .006, .9)
        W.paint(pic); PS, TH = np.meshgrid(np.linspace(-np.pi, np.pi, 40, endpoint=False), np.linspace(0, 2 * np.pi, 10, endpoint=False), indexing='ij'); rib = (np.abs(np.sin(PS * 9 + TH * .8)) < .38).ravel() * .75
        Pm = np.stack([(.03 + .02 * np.sin(PS + .5) + .12 * np.cos(TH)).ravel(), PS.ravel(), (.085 + .065 * np.sin(TH)).ravel()], -1); W._add(Pm, [tuple(i % 400 for i in q) for q in quads(41, 10, True)], mix(np.broadcast_to(h('#C79FDA'), (400, 3)).copy(), h('#A980C2'), rib))
        W.sheet(.08 + .53 * T(8) + 0 * J(7), .52 + J(7) * (.32 + .05 * T(8)), .03, .075)
    elif name == 'bam':        # bow tie on a collar, over the white bib of his chest
        W.ring(.05, .03, .02, .008, h('#E2951F'))
        for k in (-1, 1): W.lobe(.08, 0, .035, k * .285, .125, '#F6AE33', '#C97712')
        W.ball(.08, 0, .06, .052, h('#DE8F1C'), (1, 1.15, .7)); tuft = blaze(B, at, .92, .46, '#FBEFD9')
    elif name in ('mint', 'kongi'):      # 민트: cream pyjamas, round collar, mint piping, buttons on both flanks (she lies on her side). 콩이: a longer lilac smock, wooden buttons, a pocket with three seedlings
        lg = name == 'kongi'; Lc = 1.46 if lg else 1.50
        def pic(y, p, b):
            x = .42 * p; e = (.05 + Lc) * ck; ap = np.abs(x)
            if lg:
                rgb = full('#DDA4DE', y); rgb = mix(rgb, h('#EBC0EC'), np.exp(-(p / .9) ** 2) * .6); rgb = fill(rgb, e - .10 - y, '#F0CFF0'); rgb = seam(rgb, e - .10 - y, '#B074B8', .8)
                rgb = line(rgb, np.where((y > .44) & (y < e - .12), np.abs(((p * 3.2 / np.pi + .5) % 1) - .5) * .4, 1), '#C689CB', .006, .5); rgb = fill(rgb, np.abs(y - .42) - .03, '#EBC0EC'); rgb = seam(rgb, y - .45, '#B074B8', .7)      # a yoke, and the pleats that fall from it
                for yy in (.22, .34): rgb = button(rgb, y, x, yy, 0, .045, '#E0A24A', '#8A5A24')
                for cx in (-.42, .42):
                    for k, dx in enumerate((-.075, 0, .075)):
                        top = .66 - .03 * (k == 1); rgb = line(rgb, np.where((y > top) & (y < .80), x - cx - dx, 1), '#5E9A2E', .008)
                        for s in (-1, 1): rgb = mix(rgb, h('#86CC3E'), ell(y, x, top, cx + dx + s * .026, .018, .030, rot=s * .5, soft=.15))
                    rgb = pocket(rgb, y, x, .84, cx, .10, .15, '#EFCFF0', '#A567AE', '#C689CB')
                return rgb
            rgb = full('#FCEBD0', y); rgb = mix(rgb, h('#FFF8EA'), np.exp(-((np.abs(p) - 1.2) / .6) ** 2) * .8); rgb = line(rgb, np.where(y > .16, np.abs(((x / .13 + .5) % 1) - .5) * .13, 1), '#D9E6CF', .012, .75)                     # a faint mint stripe
            rgb = fill(rgb, e - .085 - y, '#8FC5A5'); rgb = line(rgb, y - (e - .115), '#8FC5A5', .008)
            for s in (-1, 1):
                rgb = fill(rgb, np.abs(x - s * .40) - .055, '#FFF8EA'); rgb = seam(rgb, np.abs(x - s * .40) - .055, '#8FC5A5', 1.)
                for yy in (.33, .52, .71): rgb = button(rgb, y, x, yy, s * .40, .036, '#74BB98', '#3E7F66', False)
                rgb = pocket(rgb, y, x, .60, s * .66, .10, .13, '#FFF8EA', '#8FBFA2', '#8FC5A5')
            return rgb
        W.paint(pic); W.sheet(.05 + Lc * T(12) + 0 * j, j, .012, .05); co = h('#F3D4F3' if lg else '#FFF8EA')
        for k in (-1, 1): W.ball(.19, k * .47, .035, .115, co, (1.55, .85 / ck, .24)); W.ball(.13, np.pi + k * .55, .035, .10, co, (1.7, .7 / ck, .24))
    elif name == 'sora':       # a pale yellow sailor collar: a point on the chest with a coral shell, the square flap behind, a white stripe along its hem
        hem = lambda p: .20 + .24 * np.clip(1 - np.abs(p) / 1.15, 0, 1) ** 1.2 + .22 * sm(.02, -.02, np.pi - .95 - np.abs(p))

        def pic(y, p, b): y = y / ck; rgb = mix(full('#FBE59A', y), h('#FFF3C4'), np.exp(-((y - .10) / .08) ** 2) * .7); d = hem(p) - y; d = np.minimum(d, np.where(np.abs(b) < .97, np.abs(np.abs(b) - .97) * .42 / ck + 0 * d, 9)); return seam(line(rgb, d - .075, '#FFFFFF', .024), np.abs(d - .075) - .030, '#E3B85A', .6)
        W.paint(pic); p = np.concatenate([np.linspace(-1, -.72, 7), np.linspace(-.695, .695, 27), np.linspace(.72, 1, 7)])[None, :] * np.pi * .985; W.sheet(T(6) * hem(p), p, .012, .045)
        W.ball(.40, 0, .05, .04, h('#F2B84A'), (1, 2, 1)); W.fan(.44, 0, .04, .15, (h('#F58E84'), h('#FBB8AC')), .04, ks=2.)
    elif name == 'rosie':      # a scalloped cream collar with a strawberry at the throat, a blueberry apron with cream pockets and a cream frill under its scalloped hem
        def pic(y, p, b):
            x = .42 * p; sc = np.abs(np.sin((p / np.pi + 1) * np.pi * 9 / 1.0)); e = (.29 + .44 + .03 * sc); rgb = full('#574A92', y); rgb = mix(rgb, h('#6E60AC'), np.exp(-((y - .50) / .12) ** 2) * .7)
            rgb = line(rgb, y - e + .055, '#C9C0EA', .008, .9)
            for px_ in np.arange(-3, 4) * .37: rgb = fill(rgb, np.hypot(y - .43, x - px_) - .022, '#B9AEE2') if abs(px_) > .3 else rgb
            for cx in (0, -.92, .92): rgb = pocket(rgb, y, x, .535, cx, .10, .17, '#FDF0D8', '#3A2F6E', '#E8776A')
            for cx in (0, -.92, .92): rgb = fill(rgb, np.hypot((y - .555) * .85, x - cx) - .035, '#F2706C'); rgb = fill(rgb, np.hypot((y - .522) * 2, x - cx) - .026, '#6FAE4A')
            return rgb
        W.paint(pic); q = J(41); W.grid(T(5) * (.13 + .035 * np.abs(np.sin(q * np.pi * 7))), q * np.pi * .985, .012, .04, h('#FFF6E2'))
        W.ball(.23, 0, .05, .085, h('#F2706C'), (.85, 1.15, .7)); W.ball(.14, 0, .085, .052, h('#6FAE4A'), (1.4, .6, .45)); W.ring(.31, .035, .016, .010, h('#4A3E82'))
        u = J(49) * np.pi * .995; t = T(6); k = np.abs(np.sin((u / np.pi + 1) * np.pi * 9)); W.grid(.29 + (.485 + .03 * k) * t[::2], u, .012, .012, h('#FFF6E2')); W.sheet(.29 + (.44 + .03 * k) * t, u, .026, .045)
    elif name == 'dari':       # yellow dungarees: shorts with cuffs, a bib, two straps over the back buttoned in copper, back pockets, a brass compass on the hip
        def pic(y, p, b):
            x, z = .42 * p, .42 * b; rgb = mix(full('#F4BC2E', y), h('#FBD25A'), np.exp(-((np.abs(p) - 1.5) / .6) ** 2) * .6); rgb = fill(rgb, 1.38 - y, '#FFDf7C'.upper()); rgb = seam(rgb, y - 1.38, '#B97E14', .9); rgb = line(rgb, np.abs(y - .88) - .035, '#C88C18', .006, .8); rgb = line(rgb, np.where(y > .92, np.minimum(np.abs(x), np.abs(z)), 1), '#C88C18', .006, .7)
            for s in (-1, 1): rgb = pocket(rgb, y, z, 1.18, s * .30, .11, .12, '#F9CB4A', '#B97E14', '#FFF0B8')
            rgb = pocket(rgb, y, x, .60, 0, .085, .13, '#F9CB4A', '#B97E14', '#FFF0B8')
            for s in (-1, 1): rgb = button(rgb, y, x, .42, s * .19, .036, '#D98A3E', '#7E4718')
            return rgb
        W.paint(pic); W.sheet(.80 + .68 * T(9) + 0 * J(37), J(37) * np.pi * .995, .012, .05); W.sheet(.36 + .50 * T(6) + 0 * J(9), J(9) * (.58 + .10 * T(6)), .012, .040)
        for k in (-1, 1): W.grid(.12 + .74 * T(8) + 0 * J(3), np.pi + k * (.62 - .10 * T(8)) + J(3) * .15, .02, .035, h('#F4BC2E')); W.ball(.86, np.pi + k * .52, .055, .045, h('#C8782E'), (1, 1, .5))
        W.ball(1.13, np.pi - 1.15, .06, .095, h('#C8862E'), (1, 1, .32)); W.ball(1.13, np.pi - 1.15, .10, .070, h('#FFF3D6'), (1, 1, .2)); W.ball(1.105, np.pi - 1.15, .122, .028, h('#E0483C'), (.5, 1.3, .3)); W.ball(1.155, np.pi - 1.15, .122, .028, h('#3F5FC4'), (.5, 1.3, .3))
    else:                      # 토리: a coral neckerchief, cream dots, a side knot and two leaf ends; a soft point of it down the back
        e = lambda p: .15 + .17 * np.clip(1 - np.abs(p) / 1.0, 0, 1) ** 1.1
        def pic(y, p, b): x = .42 * p; rgb = mix(full('#EE7468', y), h('#F79488'), np.exp(-((y - .07) / .06) ** 2) * .8); gx, gy = x / .15, y / .13; ox = np.where(np.floor(gy) % 2 > 0, .5, 0); rgb = fill(rgb, np.hypot(((gx + ox) % 1 - .5) * .15, (gy % 1 - .5) * .13) - .022, '#FFF0DC'); return line(rgb, e(b) - y - .028, '#FFF0DC', .010)
        W.paint(pic); W.p0 = 0; W.paint(lambda y, p, b: pic(y, p, b)); q = J(41, 0, 1) * 2 * np.pi; W.sheet(-.02 + (.02 + e(q - np.pi)) * T(6), q, .012, .055)
        W.ball(.10, .95, .05, .062, h('#D95B50')); W.ball(.27, .85, .03, .080, h('#F08276'), (.6, 1.9, .40)); W.ball(.22, 1.36, .03, .075, h('#EE7468'), (.6, 1.7, .40))
    return W.mb, tuft


def yarn(at):
    """살구's ball: three skeins painted over each other as bands of thread, and a loose end."""
    v, f, d = blob((0, 0, .17), (.175, .175, .175), nr=12, ns=18); mb = MB(); u, w = at.grid('prop'); x, y = (u - .5) * 2, (w - .5) * 2; z = np.sqrt(np.clip(1 - x * x - y * y, 0, 1)); rgb = full('#7CC0E4', u)
    for i, (n_, off, wd) in enumerate((((.9, .1, .3), .05, .30), ((-.3, .9, .35), -.10, .34), ((.5, -.75, .45), .20, .26))):
        n_ = nrm(np.array(n_)); q = x * n_[0] + y * n_[1] + z * n_[2] - off; ln = sm(.10, .03, np.abs((q / .115) % 1 - .5)); c_ = hexc(('#6FB6DE', '#86C8EA', '#5FA8D3')[i]) * (1 - .30 * ln[..., None] * np.array([1, .75, .5]))
        rgb = np.where((np.abs(q) < wd)[..., None], c_, rgb); rgb = mix(rgb, hexc('#3F86B4'), sm(.025, .008, np.abs(np.abs(q) - wd)) * .8)
    at.put('prop', rgb); mb.add(v, f, at.uv('prop', .5 + .5 * d[:, 0], .5 + .5 * d[:, 1])); pts = cr3([(.12, -.08, .05), (.26, -.13, .022), (.36, -.06, .022), (.46, -.10, .022)], 6)
    v, f, _, _ = sweep(pts, .017 * np.sqrt(np.clip(1 - np.linspace(0, 1, len(pts)) ** 8, .1, 1)), segs=6); return mb.add(v, f, at.uv('dot', .5, .5), hexc('#6FB6DE'))


# ---------------------------------------------------------------- the twelve
E_ = lambda back, **k: dict(dict(x=.56, v=.68, splay=30, h=.315, w=.215, back=back), **k)
SOFT = [(.97, -.02, 4, .075, .072, .05), (.985, -.22, -10, .085, .080, .06), (.95, -.42, -24, .080, .078, .05), (.84, -.60, -42, .070, .072, .035)]                                       # 민트, 콩이: round and downy
V2 = dict(
    salgu=dict(fur='#F59A3C', lt='#FBB860', sun=.75, ring='#FFD9A0', head=dict(rx=.425, rv=.345, rf=.33, ew=.84, cheek=[(.17, -.30, .40)], jaw=.02, sq=.86, hz=.33, tilt=5, bumps=[(.17, -.40, .046, .12), (0, -.72, .022, .12), (0, -.16, .026, .10), (.40, .50, .016, .15), (.66, -.34, .022, .2)]),
        eye=dict(x=.445, v=.055, r=.108), nose=dict(v=-.235, w=.050, col='#F08086'), mouth=-.395, whisk='#7A4038', whiskers=[(.42, -.30, 10, .27), (.45, -.38, -4, .30), (.41, -.46, -18, .25)], ears=[E_('#F0903A', h=.30)] * 2,
        ruffcol=('#F6A045', '#F29038'), crowncol=('#F59A3C', '#D0661F'), ruff=[(.96, .10, 8, .085, .062, .075), (.97, -.10, -6, .105, .074, .085), (.95, -.31, -20, .110, .080, .075), (.88, -.52, -40, .095, .078, .055), (.70, -.72, -62, .065, .070, .03)],
        crown=[(-.02, .95, 100, .085, .050, -.05), (.11, .94, 72, .065, .040, -.04)], L=(.375, .41), leg=dict(paw='#FFF0D6', bar='#D0661F'), tail=dict(r=.124, kind='bars', tip='#D0661F'), over=dict(tw=1.95, look=dict(sz=1.12, w=1.10, h=.92, tilt=13, mouth='chat', ms=1.2, iris='#6FB02E'))),
    moka=dict(fur='#F9E8CB', lt='#FFF5E2', ring=('#FFF8EA', '#BD8A5E'), blush='#F5A08E', bv=-.20, bx=.68, head=dict(rx=.455, rv=.325, rf=.34, ew=.74, cheek=[(.12, -.42, .42)], top=.10, sq=.82, hz=.34, tilt=0, bumps=[(.15, -.20, .040, .11), (0, -.46, .026, .14), (0, .02, .018, .09), (.62, -.46, .036, .22)]),
        eye=dict(x=.42, v=.15, r=.112), nose=dict(v=-.045, w=.042, col='#EE8E90'), mouth=-.20, whisk='#7A4A48', whiskers=[(.38, -.12, 10, .27), (.40, -.20, -4, .30), (.37, -.28, -16, .25)], ears=[E_('#A47048', x=.63, v=.62, splay=38, h=.225, w=.185, pink='#F6B0A8', fur='#FFE4D6')] * 2,
        crowncol=('#F9E8CB', '#F0D8B2'), crown=[(-.03, .95, 104, .075, .050, -.05), (.10, .94, 72, .060, .042, -.04)], leg=dict(paw='#FFF9EE'), tail=dict(r=.135, kind='tip', at=.62, fur='#A47048', lt='#BD8A5E', tip='#F9E8CB', tip2='#FFF5E2'), girth=(1.04, 1.1), over=dict(look=dict(sz=1.14, w=1.10, h=.86, tilt=-7, ms=1.1, iris='#D9952E'))),
    huchu=dict(fur='#C4C1CD', lt='#DAD7E3', sun=.5, blush='#F7A6B0', bv=-.34, bx=.60, bk=.55, head=dict(rx=.475, rv=.355, rf=.34, ew=.80, cheek=[(.09, -.34, .5)], top=.04, sq=.86, hz=.33, tilt=0, bumps=[(.42, -.42, .03, .26), (0, -.40, .02, .2)]),
        eye=dict(x=.37, v=-.08, r=.052), nose=dict(v=-.22, w=.044, col='#F29AA6'), mouth=-.42, flap='#B4B0C0', leg=dict(paw='#FFF7E8', cut=.34, bar=None, toe='#A89AA6'), tail=dict(r=.125, kind='bars', tip='#7B7584', n=5.2), girth=(1.05, 1.04), over=dict(look=dict(sz=.88, dk='#33213F', iris='#A77BD0', bs=2.2, by=.55, ms=1.35))),
    bam=dict(fur='#4A3642', lt='#654C5B', sun=.75, ring='#6E5464', ringk=.5, blush='#F2A08E', bk=.35, bv=-.36, bx=.60, head=dict(rx=.425, rv=.36, rf=.34, ew=.84, cheek=[(.18, -.42, .42)], top=.08, sq=.84, hz=.34, tilt=0, bumps=[(.17, -.34, .046, .11), (0, -.64, .034, .14), (0, -.12, .026, .10), (.36, .44, .018, .14), (.62, -.46, .026, .2)]),
        eye=dict(x=.39, v=.15, r=.100), nose=dict(v=-.155, w=.048, col='#EE8C92'), mouth=-.335, whisk='#FBF0DC', whiskers=[(.38, -.26, 10, .28), (.40, -.34, -3, .31), (.37, -.42, -16, .26)], ears=[E_('#4A3642', x=.57, splay=29, h=.27, w=.195, pink='#EE9C96', deep='#C9696C', fur='#F6CFC2')] * 2,
        ruffcol=('#4A3642', '#5E4655'), crowncol=('#4A3642', '#5E4655'), ruff=[(.97, -.16, -6, .080, .066, .055), (.94, -.37, -24, .095, .076, .055), (.84, -.58, -46, .080, .074, .04)], crown=[(.02, .95, 84, .070, .044, -.05)], glasses=dict(x=.215, v=-.17, r=.086, lift=.05),
        leg=dict(paw='#FBEFD9', lt='#5E4655'), tail=dict(r=.110, kind='tip', at=.74, tip='#FBEFD9'), tk=0, over=dict(look=dict(sz=1.14, w=1.12, h=.90, tilt=9, iris='#EDB022', ink='#2b1a26', white='#fff3d2', lid='#8a6a78', ms=1.1, by=.18))),
    tori=dict(fur='#FCECD2', lt='#FFF8EA', sun=.0, ring=('#FFC98C', '#7E5D64'), ringk=.5, blush='#F79A8C', bv=-.33, bx=.60, bk=.75, head=dict(rx=.415, rv=.35, rf=.33, ew=.92, cheek=[(.12, -.32, .4)], jaw=.03, sq=.86, hz=.36, tilt=22, bumps=[(.14, -.44, .040, .10), (0, -.70, .018, .1), (0, -.22, .022, .09), (.64, -.34, .020, .2)]),
        eye=dict(x=.44, v=.05, r=.120), nose=dict(v=-.27, w=.038, col='#EE8088'), mouth=-.41, whisk='#8A5A48', whiskers=[(.36, -.36, 10, .25), (.38, -.43, -4, .27), (.35, -.50, -18, .23)],
        ears=[E_('#F0923A', x=.52, v=.72, splay=23, h=.27, w=.19, fur='#FFF3E4'), E_('#5C4047', x=.56, v=.66, splay=42, h=.36, w=.20, fold=150, fold_t=.40, fur='#FFF3E4')],
        ruffcol=('#FCECD2', '#F7DFBC'), crowncol=('#FCECD2', '#F0923A'), ruff=[(.97, -.12, -2, .080, .064, .055, ('#F0923A', '#EE8A30'), ('#5C4047', '#6E4F56')), (.94, -.34, -20, .090, .070, .05), (.84, -.55, -42, .070, .068, .035)], crown=[(-.05, .95, 108, .080, .048, -.05), (.08, .95, 76, .060, .040, -.04)],
        L=(.345, .41), leg=dict(paw='#FFFAF0'), tail=dict(r=.21, plume=1, kind='tip', at=.70, fur='#F0923A', lt='#FBB060', tip='#FCECD2', tip2='#FFF8EA'), girth=(.97, .95), over=dict(look=dict(sz=1.10, w=1.04, h=.98, tilt=13, iris='#D07A22', ms=1.0))),
    mint=dict(fur='#93C3A2', lt='#B2DABC', ring='#B9DEC3', blush='#F6A08E', bv=-.24, bx=.62, head=dict(rx=.46, rv=.335, rf=.34, ew=.80, cheek=[(.13, -.36, .45)], top=.08, sq=.85, hz=.34, tilt=0, bumps=[(.15, -.22, .038, .11), (0, -.46, .026, .14), (.58, -.42, .030, .22)]),
        eye=dict(x=.41, v=.11, r=.108), nose=dict(v=-.10, w=.040, col='#F29A9A'), mouth=-.27, whisk='#8A6470', whiskers=[(.42, -.22, 6, .20), (.42, -.31, -8, .20)], ears=[E_('#93C3A2', x=.63, v=.62, splay=37, h=.21, w=.175, pink='#F9D9C4', deep='#EBB39E', fur='#FFF6E8')] * 2,
        ruffcol=('#97C6A5', '#A9D3B4'), crowncol=('#93C3A2', '#A9D3B4'), ruff=SOFT, leg=dict(fur='#FCEBD0', lt='#FFF8EA', paw='#FFFDF6', cut=.60, cuff='#8FC5A5'), tail=dict(r=.27, plume=1, kind='tip', at=.62, tip='#B2DABC', tip2='#CDEBD3'), girth=(1.02, 1.04), tummy='#FFE6CC', over=dict(look=dict(sz=1.12, w=1.10, h=.84, tilt=-5, ms=1.0, iris='#E09A26'))),
    sora=dict(fur='#93CDEF', lt='#B8E0F7', sun=.5, blush='#F9A8AC', bv=-.34, bx=.60, bk=.6, head=dict(rx=.47, rv=.36, rf=.34, ew=.82, cheek=[(.08, -.34, .5)], top=.03, sq=.87, hz=.33, tilt=0, bumps=[(.42, -.42, .03, .26), (0, -.40, .02, .2)]),
        eye=dict(x=.37, v=-.08, r=.052), nose=dict(v=-.22, w=.044, col='#F79AA2'), mouth=-.42, flap='#4F70C2', L=(.325, .40), leg=dict(paw='#FFFDF6', toe='#9AB6CC'), tail=dict(r=.10, kind='plain'), girth=(1.02, 1.04), tk=.4, over=dict(loose=1, look=dict(sz=.90, dk='#1F2F7A', iris='#6C8CE8', bs=1.6, by=.62, ms=1.35))),
    jadu=dict(fur='#8E4E9C', lt='#AC6ABA', ring='#C48AD0', ringk=.6, blush='#F58CA4', bv=-.27, bk=.5, head=dict(rx=.42, rv=.345, rf=.33, ew=.88, cheek=[(.14, -.32, .42)], jaw=.03, sq=.86, hz=.33, tilt=5, bumps=[(.16, -.38, .044, .11), (0, -.68, .022, .12), (0, -.15, .024, .10), (.40, .48, .014, .15), (.64, -.32, .022, .2)]),
        eye=dict(x=.43, v=.06, r=.106), nose=dict(v=-.24, w=.047, col='#F08CA0'), mouth=-.385, whisk='#F6E6F4', whiskers=[(.40, -.30, 12, .27), (.42, -.38, -3, .30), (.39, -.45, -18, .25)], ears=[E_('#8E4E9C', x=.54, splay=28, h=.30, w=.205, fur='#E3BDEB')] * 2,
        ruffcol=('#D5A6E0', '#E4C2EC'), crowncol=('#8E4E9C', '#AC6ABA'), ruff=[(.97, -.02, 6, .080, .066, .07), (.975, -.20, -8, .115, .080, .085), (.94, -.40, -24, .120, .086, .075), (.84, -.60, -46, .100, .080, .05)], crown=[(-.04, .95, 104, .080, .048, -.05)],
        leg=dict(paw='#FDF6F5', toe='#C9A0C8'), tail=dict(r=.27, plume=1, kind='tip', at=.74, tip='#FBF1F0', tip2='#FFFFFF'), tk=.15, over=dict(look=dict(sz=1.12, w=1.08, h=.90, tilt=15, ms=1.05, iris='#74B23A'))),
    rosie=dict(fur='#F0A0B0', lt='#F9BDC8', ring='#FBC9D2', ringk=.7, blush='#EE6F88', bv=-.10, bx=.72, bk=.55, head=dict(rx=.465, rv=.325, rf=.34, ew=.72, cheek=[(.14, -.44, .42)], top=.12, sq=.82, hz=.34, tilt=0, bumps=[(.15, -.20, .040, .11), (0, -.46, .026, .14), (0, .02, .018, .09), (.62, -.48, .044, .24)]),
        eye=dict(x=.43, v=.14, r=.106), nose=dict(v=-.045, w=.040, col='#EE7E8E'), mouth=-.20, whisk='#C46A80', whiskers=[(.38, -.12, 10, .25), (.40, -.20, -4, .28), (.37, -.28, -16, .23)], ears=[E_('#F0A0B0', tip='#CB5674', x=.61, v=.62, splay=34, h=.27, w=.215, pink='#FBB4B0', fur='#FFE0E0')] * 2,
        crowncol=('#F0A0B0', '#E27F96'), crown=[(-.05, .95, 112, .080, .050, -.06), (.03, .95, 88, .085, .046, .04), (.12, .94, 66, .060, .042, -.04)], leg=dict(paw='#FDF0DC', toe='#DDA0A0'), tail=dict(r=.22, plume=1, kind='tip', at=.62, tip='#CB5674', tip2='#DD708C'), girth=(1.04, 1.1), over=dict(look=dict(sz=1.14, w=1.12, h=.86, tilt=-9, ms=1.15, iris='#BC6A28'))),
    gyeoja=dict(fur='#EDB840', lt='#F8D26A', ring='#FCE29A', blush='#F79A62', bv=-.30, bx=.60, bk=.4, head=dict(rx=.435, rv=.355, rf=.34, ew=.84, cheek=[(.20, -.46, .42)], top=.06, sq=.85, hz=.34, tilt=0, bumps=[(.17, -.34, .048, .11), (0, -.64, .036, .14), (0, -.12, .026, .10), (.36, .44, .018, .14), (.62, -.48, .034, .2)]),
        eye=dict(x=.40, v=.14, r=.102), nose=dict(v=-.155, w=.050, col='#F08C8C'), mouth=-.335, whisk='#8A5A2A', whiskers=[(.38, -.26, 10, .28), (.40, -.34, -3, .31), (.37, -.42, -16, .26)], ears=[E_('#EDB840', tip='#B87A1E', x=.57, splay=31, h=.285, w=.205, fur='#FFF0C8')] * 2,
        ruffcol=('#EDB840', '#E3A62E'), crowncol=('#EDB840', '#D9982A'), ruff=[(.96, -.14, -2, .070, .072, .065), (.94, -.35, -20, .092, .086, .07), (.85, -.57, -44, .080, .084, .045)],
        leg=dict(paw='#FFFAF0'), tail=dict(r=.24, plume=1, kind='tip', at=.70, tip='#FFF8EA', tip2='#FFFFFF'), over=dict(look=dict(sz=1.16, w=1.12, h=.90, tilt=10, iris='#EFC81E', irisD='#8a6410', bs=2.2, by=.14, browc='#7a4a1c', ms=1.15))),
    dari=dict(fur='#3F5FC4', lt='#5B7BDC', sun=.0, ring=('#7C98EA', '#5457B0'), ringk=.55, blush='#F59AB0', bv=-.33, bx=.60, bk=.5, head=dict(rx=.415, rv=.35, rf=.33, ew=.94, cheek=[(.10, -.30, .4)], jaw=.05, sq=.86, hz=.36, tilt=22, bumps=[(.14, -.44, .040, .10), (0, -.70, .018, .1), (0, -.22, .022, .09), (.64, -.32, .018, .2)]),
        eye=dict(x=.44, v=.05, r=.114), nose=dict(v=-.27, w=.038, col='#F08CA0'), mouth=-.41, whisk='#F2F7FF', whiskers=[(.36, -.36, 10, .25), (.38, -.43, -4, .27), (.35, -.50, -18, .23)],
        ears=[E_('#3F5FC4', x=.52, v=.72, splay=22, h=.305, w=.19, pink='#F4A8B8', deep='#D9849A', fur='#F4F8FF'), E_('#2C2F80', x=.56, v=.66, splay=44, h=.36, w=.195, fold=150, fold_t=.40, fur='#F4F8FF')],
        ruffcol=('#E6EEFB', '#CBD9F4'), crowncol=('#E6EEFB', '#3F5FC4'), ruff=[(.95, -.06, 6, .062, .056, .045, ('#3F5FC4', '#4A6CD2'), ('#2C2F80', '#383C94')), (.92, -.30, -16, .070, .062, .045), (.82, -.52, -40, .055, .062, .03)], crown=[(-.05, .95, 106, .090, .042, -.03), (.07, .95, 78, .070, .036, -.03)],
        leg=dict(paw='#F2F6FE', toe='#9FB2DC', pad='#F090A6'), tail=dict(r=.27, plume=1, kind='bars', tip='#2C2F80', n=3.6, bw=.21), girth=(.97, .95), tummy='#F4F0FF', over=dict(look=dict(sz=1.14, w=1.06, h=.92, tilt=17, ms=1.1, iris='#EBA61E', by=.10))),
    kongi=dict(fur='#74A240', lt='#95C058', ring='#A3CC66', ringk=.6, blush='#F2A070', bv=-.24, bx=.62, bk=.4, head=dict(rx=.45, rv=.345, rf=.34, ew=.86, cheek=[(.14, -.32, .45)], top=.05, sq=.86, hz=.34, tilt=0, bumps=[(.15, -.22, .038, .11), (0, -.46, .026, .14), (.58, -.40, .030, .22)]),
        eye=dict(x=.41, v=.10, r=.110), nose=dict(v=-.11, w=.040, col='#E89090'), mouth=-.28, whisk='#5E6A30', whiskers=[(.42, -.24, 6, .20), (.42, -.33, -8, .20)], ears=[E_('#74A240', x=.60, v=.64, splay=30, h=.24, w=.18, pink='#F6EBC4', deep='#DCC58E', fur='#FFFBE6')] * 2,
        ruffcol=('#74A240', '#88B44E'), crowncol=('#74A240', '#A8D24A'), ruff=[(.96, .00, 12, .058, .066, .055), (.965, -.20, -4, .070, .076, .065), (.92, -.42, -22, .062, .076, .045), (.80, -.62, -44, .052, .070, .03)],
        L=(.33, .42), leg=dict(fur='#E8F0A4', lt='#F4F8C4', paw='#F6FACC', toe='#A8B468'), tail=dict(r=.27, plume=1, kind='tip', at=.66, tip='#A8D24A', tip2='#C2E472'), girth=(1.02, 1.04), tummy='#F6F8C0', over=dict(look=dict(sz=1.14, w=1.06, h=.88, tilt=-3, ms=1.0, iris='#A8682A'))))
CK = dict(sora=.563, jadu=.63, mint=.78, moka=.875)                       # body lengths under 1.6 cells: how much cats.js shortens the clothes
HATS = ('mint', 'gyeoja', 'jadu', 'kongi'); PROPS = ('moka', 'gyeoja', 'tori', 'mint')


def build(name, q=85):
    c = V2[name]; old = CATS[name]; hs = c['head']; H = Head(hs); B = Body(*c.get('girth', (1., 1.))); at = Atlas(); e = c['eye']; objs = []
    n = 768 if FAST else 1536; g = (np.arange(n) + .5) / n * 2 - 1; QX, QY = np.meshgrid(g, g); R0 = np.hypot(QX, QY); r = np.minimum(R0, 1); ph = np.arctan2(QY, QX); th = np.where(r < .8, r / .8 * 1.9, 1.9 + (r - .8) / .2 * (np.pi - 1.9))
    d = np.stack([np.sin(th) * np.cos(ph), np.sin(th) * np.sin(ph), np.cos(th)], -1); _, X, V = H.base(d); pic = np.where((R0 > 1.12)[..., None], 1., head_tex(name, c, X, V, sm(-.2, .2, d[..., 2]), r, P.fbm(n, n, 5, 5, old['id'] + 40)))
    lg = dict(dict(fur=c['fur'], lt=c['lt']), **c['leg']); tl = dict(dict(fur=c['fur'], lt=c['lt'], tip=c['lt']), **c['tail'])
    legF = leg(at, 'leg', c.get('L', (.355, .40))[0], [(0, .12, .105), (.35, .128, .112), (.62, .142, .116), (.80, .172, .122), (1, .165, .115)], lg); legH = leg(at, 'hind', c.get('L', (.355, .40))[1], [(0, .19, .14), (.35, .185, .135), (.60, .152, .124), (.80, .176, .126), (1, .168, .118)], lg)
    tm = tail(at, tl); at.put('dot', np.ones(at.grid('dot')[0].shape + (3,))); cl, tuft = wear(name, B, at, CK.get(name, 1.)); prop = yarn(at) if name == 'salgu' else at.white(BS.build_prop(name)) if name in PROPS else None
    ears = [ear(H, at, s, k) for s, k in zip((-1, 1), c['ears'])] if 'ears' in c else [(at.white(build_flap(H, dict(k, back=c['flap'], th=.034))), H.at(k['side'] * k['x'], k['v'])[0]) for k in old['ears']]
    im = {k: bake(f'v2_{name}_{k}', a if FAST and k == 'head' else half(a)) for k, a in (('head', pic), ('body', body_tex(name, c)), ('parts', at.px))}
    mats = {k: material(f'{k}_{name}2', im.get(i)) for k, i in (('fur', 'head'), ('furb', 'body'), ('part', 'parts'), ('cloth', 'parts'), ('skin', None), ('ink', None), ('gold', None))}
    for k in ('fur', 'part', 'cloth'):                                                                 # picture × vertex colour, so the exporter keeps both
        nt = mats[k].node_tree; bs = nt.nodes['Principled BSDF']; ti = next(x for x in nt.nodes if x.type == 'TEX_IMAGE'); vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'; mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
        nt.links.new(ti.outputs['Color'], mx.inputs[6]); nt.links.new(vc.outputs['Color'], mx.inputs[7]); nt.links.new(mx.outputs[2], bs.inputs['Base Color'])
    to3 = lambda v: [float(v[0]), float(v[2]), float(-v[1])]; over = dict(c['over'], look=dict(c['over'].get('look', {}), lux=1)); sh = [a + (1 - a) * k for a, k in zip(old['shade'], (.55, .42, .40))]
    mb, norms = head(H, c); o = mb.obj('head', mats['fur'], grp='head', ol=1, hz=hs['hz'], er=e['r'], eyeL=anchor(H, -e['x'], e['v']), eyeR=anchor(H, e['x'], e['v']), mouth=anchor(H, 0, c['mouth'])); set_normals(o, norms); objs.append(o)
    for (m, p), s in zip(ears, 'LR'): objs.append(m.obj('ear_' + s, mats['part'], grp='head', ol=1, piv=to3(p)))
    objs.append(build_nose(H, c).obj('nose', mats['skin'], grp='head'))
    if c.get('whiskers'): objs.append(build_whiskers(H, c).obj('whiskers', mats['ink'], grp='head'))
    if 'glasses' in c: objs.append(build_glasses(H, c).obj('glasses', mats['gold'], grp='head'))
    if name in HATS: objs.append(at.white(BS.build_hat(name, H)).obj('hat', mats['part'], grp='head', ol=1))
    objs.append(BS.build_body(B).obj('body', mats['furb'], grp='body', ol=1, shade=sh, prof=np.stack([B.a, B.h, B.lift], -1).ravel().tolist(), tail_r=tl['r'], cat=json.dumps(over)))
    objs += [legF.obj('leg_F', mats['part'], grp='leg', ol=1), legH.obj('leg_H', mats['part'], grp='leg', ol=1), tm.obj('tail', mats['part'], grp='tail', ol=1), cl.obj('clothes', mats['cloth'], grp='follow', ol=1)]
    if tuft: objs.append(tuft.obj('tuft', mats['part'], grp='follow'))
    if prop: objs.append(prop.obj('prop', mats['part'], grp='prop', ol=1))
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
        if o.name[:3] in ('ear', 'leg'): set_normals(o)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f"cat-{old['id']}.glb"), export_format='GLB', use_selection=True, export_yup=True, export_extras=True, export_vertex_color='MATERIAL', export_attributes=True, export_apply=False, export_animations=False,
                              export_image_format='JPEG', export_image_quality=q)
    print('tris', name, sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons)); root = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(root); root.location.x = old['id'] * 3
    for o in objs: o.parent = root


args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; FAST = 'fast' in args; args = [a for a in args if a != 'fast']      # fast: the head's picture without the smoothing, for trying things out
bpy.ops.wm.read_factory_settings(use_empty=True)
for nm in (list(V2) if args in ([], ['all']) else args): build(nm)
if args in ([], ['all']): bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'blender', 'cats-v2.blend'), compress=True)
