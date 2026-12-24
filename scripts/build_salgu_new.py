"""살구, made again (a trial beside the first one, which stays as it is).

  blender --background --factory-startup --python scripts/build_salgu_new.py [-- fast]

Writes assets/cat-0-new.glb and blender/salgu-new.blend (fast: only the glb). Same contract with cats.js as build_soft.py (part names, _param, userData),
so the game poses it like any other cat. What the model wants the game to draw or size differently (his face, how thick the tail is) rides along in the
body's userData.cat (JSON) and is laid over his row of the CATS table; the first model carries none, so nothing changes for it.
Paws, tail, ears, yarn and waistcoat are painted (one atlas) rather than built out of little lumps: a lump gets its own ink outline, a painted pad does not.
"""
import bpy, sys, os, math, json
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import paint as P
from paint import hexc, sm, mix, stroke, ell
import build_soft as BS
from build_cats import MB, quads, cr3, sweep, blob, nrm, Head, build_nose, build_whiskers, uv_r, material, ROOT
from build_soft import PB, Soft, Wear, anchor

OR, LT, CR, DK, DK2 = '#F59A3C', '#FBB860', '#FFF0D6', '#D0661F', '#B9531B'      # coat, its sunlit tone, cream, stripes, the stripes' deep end
PINK, PAD, TEAL, TEAL2, GOLD = '#F7AAA2', '#F28F94', '#2B8C86', '#4DAFA4', '#F8C640'
HEAD = dict(rx=.425, rv=.345, rf=.33, ew=.84, cheek=[(.17, -.30, .40)], jaw=.02, sq=.86, hz=.33, tilt=5,
            bumps=[(.17, -.40, .046, .12), (0, -.72, .022, .12), (0, -.16, .026, .10), (.40, .50, .016, .15), (.66, -.34, .022, .2)])
EYE = dict(x=.445, v=.055, r=.108)
rng = np.random.default_rng(3)


def bake(name, rgb):      # painted sizes are chosen for a cell of about 70 px on the screen (150 on a phone)
    h, w, _ = rgb.shape; img = bpy.data.images.new(name, w, h, alpha=False)
    img.pixels.foreach_set(np.concatenate([np.clip(rgb, 0, 1), np.ones((h, w, 1))], -1).astype(np.float32).ravel()); img.pack(); return img


# ---------------------------------------------------------------- the painted head
def head_tex(X, V, F, R, wob):
    Xw = X + (wob - .5) * .04; Vw = V + (np.roll(wob, 97, 1) - .5) * .04; ang = np.arctan2(Vw + .45, Xw)
    rgb = np.broadcast_to(hexc(OR), X.shape + (3,)).copy()
    rgb = mix(rgb, hexc(LT), ell(Xw, Vw, 0, .22, .62, .55, soft=.95) * .75)                         # sun on the brow
    rgb = mix(rgb, hexc('#F6A045'), sm(.55, .85, np.abs(X)))                                   # warmer toward the cheeks
    m = stroke(Xw, Vw, [(0, 1.02), (0, .82), (0, .50)], .062, (.9, 0), .2)                            # the brow's stripes: three broad tapering ones, and two more by the ears
    for s in (-1, 1):
        m = np.maximum(m, stroke(Xw, Vw, [(s * .20, 1.0), (s * .215, .80), (s * .155, .54)], .055, (.9, 0), .2))
        m = np.maximum(m, stroke(Xw, Vw, [(s * 1.02, .20), (s * .88, .11), (s * .73, .10)], .05, (1, 0), .2))
        m = np.maximum(m, stroke(Xw, Vw, [(s * 1.02, -.08), (s * .90, -.14), (s * .76, -.13)], .05, (1, 0), .2))
    rgb = mix(rgb, hexc(DK), m * .92 * (F > -.2))
    for s in (-1, 1): rgb = mix(rgb, hexc('#FFD9A0'), ell(Xw, Vw, s * .43, .10, .30, .25, soft=.7) * .55 * (F > 0))      # a pale ring round each eye, which lifts it off the coat
    f = 1 - np.sqrt((Xw / .80) ** 2 + ((Vw + .64) / .49) ** 2)
    bw = .035 + .15 * sm(.42, -.2, Vw)
    f = np.maximum(f, np.where((Vw < .44) & (Vw > -.4), 1 - np.abs(Xw) / bw, -1) * .3)                # muzzle, and the blaze up between the eyes
    rgb = mix(rgb, hexc(CR), P.furry(f, ang, .07, 5, .025) * (F > 0))
    for s in (-1, 1): rgb = mix(rgb, hexc('#FF9C86'), ell(X, V, s * .66, -.26, .19, .12, soft=.95) * .55 * (F > 0))         # blush
    return rgb * (1 - ((1 - F) * .14)[..., None] * (1 - np.array([.85, .62, .5])))


# ---------------------------------------------------------------- the painted body: s runs 0..2 cells from the neck, A round him (0 = belly)
def body_tex(w=1024, h=512):
    S, A = np.meshgrid(np.linspace(0, 2, w, endpoint=False), np.linspace(-np.pi, np.pi, h)); a = np.abs(A); wob = P.fbm(h, w, 4, 6, 11, 3, tx=True) - .5
    rgb = np.broadcast_to(hexc(OR), S.shape + (3,)).copy()
    rgb = mix(rgb, hexc(LT), sm(1.55, .7, a) * .7)
    rgb = mix(rgb, hexc('#EA8430'), sm(1.7, 2.6, a) * .45)
    q = np.abs(((S + .13 * (a - 1.2) + wob * .06) / .40 + .30) % 1 - .5) * .40                      # bars a little over a third of a cell apart, slanting back, drawn to a point on the flank
    wd = .078 * sm(.80, 1.75, a) * (1 - .25 * sm(2.4, 3.1, a))
    rgb = mix(rgb, hexc(DK), sm(.012, -.012, q - wd) * .92)
    rgb = mix(rgb, hexc(DK), sm(.03, -.03, np.abs(a - np.pi) - .10) * .75)                            # and a line along the spine, seen when he lies on his tummy
    hw = .66 + .10 * np.sin(S * 3.1 + .4) + wob * .15
    rgb = mix(rgb, hexc(CR), sm(-.035, .035, hw - a + .055 * (P.tri(S * 7) - .5)))
    rgb = mix(rgb, hexc('#FFDDBB'), ell(S, A, 1.52, 0, .42, .42, soft=.95) * .55)                    # a warm round tummy
    return rgb


# ---------------------------------------------------------------- the atlas: each part paints its own tile, uv given back in the atlas
class Atlas:
    N = 1024; T = dict(leg=(0, 0, 512, 256), hind=(512, 0, 512, 256), tail=(0, 256, 1024, 128), ear=(0, 384, 256, 256), yarn=(256, 384, 256, 256), vest=(512, 384, 512, 256), dot=(0, 640, 64, 64))

    def __init__(s): s.px = np.ones((704, s.N, 3))

    def grid(s, k): _, _, w, h = s.T[k]; return np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)

    def put(s, k, rgb): x, y, w, h = s.T[k]; s.px[y:y + h, x:x + w] = rgb

    def uv(s, k, u, v):
        x, y, w, h = s.T[k]; e = .8                                                                     # keep off the tile's edge, so nothing bleeds in
        return np.stack([(x + e + np.asarray(u) * (w - 2 * e)) / s.N, (y + e + np.asarray(v) * (h - 2 * e)) / 704], -1)


def leg(at, key, L, rad):
    """A plump leg along +X: a soft forearm that swells into a paw with three toes to its outline. Pads (under) and toe lines (over) are painted. rad: (x share, half width, half height)."""
    K, M = 26, 24; x0 = -.12; e = (1 - np.cos(np.linspace(0, np.pi, K))) / 2; tt = .35 * np.linspace(0, 1, K) + .65 * e      # rings crowd toward both round ends
    x = x0 + (L - x0) * tt; R = np.array(rad)
    def size(xx):
        t = (xx - x0) / (L - x0); a = np.interp(t, np.linspace(0, 1, 60), np.convolve(np.pad(np.interp(np.linspace(0, 1, 60), R[:, 0], R[:, 1]), 6, 'edge'), np.ones(13) / 13, 'valid'))
        b = np.interp(t, R[:, 0], R[:, 2]); ends = np.sqrt(np.clip(1 - np.clip((t - .74) / .26, 0, 1) ** 2.3, 0, 1)) * np.sqrt(np.clip(1 - np.clip((.30 - t) / .30, 0, 1) ** 2.2, 0, 1)); return a * ends, b * ends
    a, b = size(x); ph = np.linspace(0, 2 * np.pi, M + 1); XX, PH = np.meshgrid(x, ph, indexing='ij'); aa, bb = a[:, None], b[:, None]
    y = aa * np.cos(PH); z = bb * np.sin(PH); pw = max(r[1] for r in rad[2:]); tip = sm(.62, 1., (XX - x0) / (L - x0))
    XX = XX + tip * (.026 * np.abs(np.cos(np.clip(y / pw, -1, 1) * 1.5 * np.pi)) - .02 * (y / pw) ** 2)
    V = np.stack([XX, y, z], -1).reshape(-1, 3); U, W = np.meshgrid(tt, ph / (2 * np.pi), indexing='ij')
    V = np.vstack([V, [x0 - .002, 0, 0], [L + .012, 0, 0]]); uv = at.uv(key, np.append(U.ravel(), [0, 1]), np.append(W.ravel(), [.5, .5])); n = K * (M + 1)
    F = quads(K, M + 1) + [(n, j + 1, j) for j in range(M)] + [(n + 1, (K - 1) * (M + 1) + j, (K - 1) * (M + 1) + j + 1) for j in range(M)]
    # paint
    u, v = at.grid(key); px = x0 + (L - x0) * u; pa, _ = size(px); p_ = v * 2 * np.pi; py = pa * np.cos(p_); px = px + sm(.62, 1., u) * (.026 * np.abs(np.cos(np.clip(py / pw, -1, 1) * 1.5 * np.pi)) - .02 * (py / pw) ** 2); under = np.sin(p_) < 0
    rgb = np.broadcast_to(hexc(OR), u.shape + (3,)).copy(); rgb = mix(rgb, hexc(LT), sm(.2, 1, np.abs(np.sin(p_))) * .5)
    cut = x0 + (L - x0) * .50 + .016 * np.sin(p_ * 5)                                                # where the white mitten starts
    for c_ in (.24, .40): rgb = mix(rgb, hexc(DK), sm(.022, .012, np.abs(px - (x0 + (L - x0) * c_) - .012 * np.sin(p_ * 2))) * .92)
    rgb = mix(rgb, hexc(CR), sm(-.012, .012, px - cut))
    big = P.sm(-.10, .10, 1 - (np.abs((px - (L - .150)) / .050) ** 2.4 + np.abs(py / .066) ** 2.4))
    pad = big; 
    for dy, dx, r in ((-.088, -.070, .025), (-.032, -.034, .027), (.032, -.034, .027), (.088, -.070, .025)): pad = np.maximum(pad, P.sm(-.14, .14, 1 - np.hypot((px - (L + dx)) / r, (py - dy) / r)))
    rgb = np.where(under[..., None], mix(rgb, hexc(PAD), pad), rgb)
    rgb = np.where(under[..., None], mix(rgb, hexc('#FBC0BC'), P.sm(-.2, .2, 1 - np.hypot((px - (L - .138)) / .020, (py - .022) / .026)) * .8), rgb)
    toe = np.maximum(*[stroke(px, py, [(L - .06, s * .044), (L - .02, s * .047), (L + .02, s * .05)], .0048, (.4, 1)) for s in (-1, 1)])
    rgb = np.where(under[..., None], rgb, mix(rgb, hexc('#D9A08A'), toe * .9)); at.put(key, rgb)
    return MB().add(V, F, uv)


def tail(at, r0):
    """Round where it leaves him, fattest past the middle, drawn to a soft point; bars and a dark tip painted crisp."""
    K, M = 36, 12; T, PH = np.meshgrid(np.linspace(0, 1, K), np.linspace(-np.pi / 2, 1.5 * np.pi, M + 1), indexing='ij'); t, ph = T.ravel(), PH.ravel()
    r = r0 * (.80 + .22 * np.sin(np.pi * np.clip(t * .95, 0, 1))) * np.sqrt(np.clip(1 - sm(.70, 1., t) ** 1.7, .004, 1)) * np.sqrt(np.clip(1 - np.clip(1 - t / .08, 0, 1) ** 2, .02, 1))
    Pm = np.stack([t, ph, r], -1); V = np.stack([r * np.cos(ph), -(BS.Y0 + BS.LC + t * .9), .12 + r * np.sin(ph)], -1); n = len(Pm)
    V = np.vstack([V, [0, -(BS.Y0 + BS.LC), .12], [0, -(BS.Y0 + BS.LC + .9), .12]]); Pm = np.vstack([Pm, [0, 0, 0], [1, 0, 0]])
    F = quads(K, M + 1) + [(n, j, j + 1) for j in range(M)] + [(n + 1, (K - 1) * (M + 1) + j + 1, (K - 1) * (M + 1) + j) for j in range(M)]
    u, v = at.grid('tail'); q = np.abs(((u + .010 * np.sin(v * 4 * np.pi)) * 6.2 + .42) % 1 - .5); rgb = np.broadcast_to(hexc(OR), u.shape + (3,)).copy()
    rgb = mix(rgb, hexc(LT), sm(-.2, 1, -np.cos(v * 2 * np.pi)) * .7)
    rgb = mix(rgb, hexc(DK), np.maximum(sm(.03, -.03, q - .17), sm(-.012, .012, u - .90)) * .92); at.put('tail', rgb)
    return PB().add(V, F, at.uv('tail', Pm[:, 0], np.append((ph + np.pi / 2) / (2 * np.pi), [.5, .5])), None, Pm)


def ear(H, at, side, x=.56, v=.68, splay=30, h=.315, w=.215):
    """A broad ear with a rounded tip, cupped: its inside is painted pink, deeper at the root, with a cream brush of fur at the inner edge."""
    base, _ = H.at(side * x, v); base = base - [0, 0, .07]; sp = math.radians(splay); td = nrm(np.array([side * math.sin(sp), math.cos(sp), -.06])); nd = np.array([side * .22, 0, 1.]); nd = nrm(nd - td * (nd @ td)); ud = np.cross(td, nd)
    if ud[0] * side < 0: ud = -ud                                                                     # outward
    ts = np.concatenate([[-.30, -.12], 1 - (1 - np.linspace(0, 1, 13)) ** 1.35])[:-1]; M = 24; ph = np.linspace(0, 2 * np.pi, M + 1); V = []; UV = []
    wide = lambda t: w * np.clip(1 - np.clip(t, 0, 1) ** 1.25, 0, 1) ** .74 * (1 + .06 * np.sin(np.pi * np.clip(t, 0, 1)))
    for t in ts:
        wt = wide(t); c, s_ = np.cos(ph), np.sin(ph); T = .036 * (1 - max(t, 0)) + .020; nn = -.30 * wt * (1 - c * c) + T * np.sign(s_) * np.abs(s_) ** .6
        V.append(base + td * (t * h) + ud * (wt * c + .10 * max(t, 0) ** 1.5 * h)[:, None] + nd * nn[:, None])
        UV.append(np.stack([.5 + .5 * c * np.where(s_ >= 0, .5, .5) + 0 * c, np.full(M + 1, (t + .3) / 1.3)], -1) * [1, 1] + np.where(s_[:, None] >= 0, [0, 0], [10, 0]))
    V = np.concatenate(V); UV = np.concatenate(UV); n = len(V); K = len(ts)
    V = np.vstack([V, base + td * h * 1.0 + ud * .10 * h, base - td * .3 * h]); UV = np.vstack([UV, [10.5, 1], [10.5, 0]])
    F = quads(K, M + 1) + [(n, (K - 1) * (M + 1) + j, (K - 1) * (M + 1) + j + 1) for j in range(M)] + [(n + 1, j + 1, j) for j in range(M)]
    back = UV[:, 0] > 5; u = np.where(back, .02, UV[:, 0])                                           # (the back is one flat colour: the tile's edge)
    g, vv = at.grid('ear'); t = vv * 1.3 - .3; c = (g - .5) * 4                                    # c: -1 inner edge .. 1 outer edge
    rgb = np.broadcast_to(hexc('#F0903A'), g.shape + (3,)).copy(); rim = sm(.0, .06, .84 - np.abs(c)) * sm(.86, .78, t)
    pk = mix(np.broadcast_to(hexc(PINK), g.shape + (3,)).copy(), hexc('#E8837E'), sm(.45, -.05, t)); rgb = rgb * (1 - rim[..., None]) + pk * rim[..., None]
    fur = np.zeros(g.shape)
    for c0, c1, t1 in ((-.72, -.34, .50), (-.52, -.04, .40), (-.28, .24, .30)): fur = np.maximum(fur, stroke(c, t, [(c0, -.05), (c0 + .1, t1 * .5), (c1, t1)], .12, (1, .0), .15))
    at.put('ear', mix(rgb, hexc('#FFDACB'), fur * .75 * (np.abs(c) < .97)))
    return MB().add(V, F, at.uv('ear', u, np.clip(UV[:, 1], 0, 1))), H.at(side * x, v)[0]


def lock(root, d, L, w, curl, c0, c1, nz):
    """One big soft lock of the ruff: a flattened leaf that bends as it goes and ends in a point. nz: which way it faces."""
    K, M = 9, 8; t = np.linspace(0, 1, K); d = nrm(d); sd = nrm(np.cross(nz, d)); C = root + np.outer(t, d) * L + np.outer(t * t, sd) * curl
    T = nrm(np.gradient(C, axis=0)); wd = w * np.clip((1 - t ** 1.8), .03, 1) ** .8 * (.86 + .3 * np.sin(np.pi * np.minimum(1, t * 1.3))); ph = np.linspace(0, 2 * np.pi, M, endpoint=False)
    V = []; N = []; Cc = []
    for i in range(K):
        s_ = nrm(np.cross(nz, T[i]))
        for p_ in ph: V.append(C[i] + s_ * wd[i] * math.cos(p_) + nz * wd[i] * .42 * math.sin(p_)); N.append(s_ * math.cos(p_) + nz * (math.sin(p_) + .9)); Cc.append(P.mix(c0, c1, np.array(float(sm(.25, .95, t[i])))))
    V.append(C[-1] + T[-1] * w * .10); N.append(T[-1] + nz * .6); Cc.append(c1); n = K * M
    return np.array(V), quads(K, M, True) + [(n, n - M + j, n - M + (j + 1) % M) for j in range(M)] + [tuple(range(M))[::-1]], nrm(np.array(N)), np.array(Cc)


# (X, V on the skull; the way it points, degrees; length; half width; how much it bends, + = upward)
RUFF = [(.96, .10, 8, .085, .062, .075), (.97, -.10, -6, .105, .074, .085), (.95, -.31, -20, .110, .080, .075), (.88, -.52, -40, .095, .078, .055), (.70, -.72, -62, .065, .070, .03)]
CROWN = [(-.02, .95, 100, .085, .050, -.05), (.11, .94, 72, .065, .040, -.04)]


def head(H, sample):
    NR, NS = 42, 60; mb = MB(); th = np.linspace(0, np.pi, NR + 1)[1:-1]; ph = np.linspace(0, 2 * np.pi, NS, endpoint=False); TH, PH = np.meshgrid(th, ph, indexing='ij')
    d = np.vstack([np.stack([np.sin(TH) * np.cos(PH), np.sin(TH) * np.sin(PH), np.cos(TH)], -1).reshape(-1, 3), [0, 0, 1], [0, 0, -1]]); r = uv_r(np.concatenate([TH.ravel(), [0, np.pi]])); pv = np.concatenate([PH.ravel(), [0, 0]])
    F = quads(NR - 1, NS, True); a = (NR - 1) * NS
    for j in range(NS): j2 = (j + 1) % NS; F += [(a, j, j2), (a + 1, (NR - 2) * NS + j2, (NR - 2) * NS + j)]
    mb.add(H.surf(d), F, .5 + .5 * np.stack([r * np.cos(pv), r * np.sin(pv)], -1)); norms = [None]
    for X, V, ang, L, w, cu in RUFF + CROWN:
        for sg in ((-1, 1) if (X, V, ang, L, w, cu) in RUFF else (1,)):
            dr = H.dir_of(sg * X, V); root = H.surf(dr[None])[0]; a_ = math.radians(ang if sg > 0 else 180 - ang); dv = np.array([math.cos(a_), math.sin(a_), .02])
            crown = V > .9; c0, c1 = (hexc(OR), hexc(DK)) if crown else (hexc('#F6A045'), hexc('#EF8C34')) if V > -.45 else (hexc('#F6A045'), hexc('#F7AA54'))
            tv, tf, tn, tc = lock(root - dv * .075 + np.array([0, 0, .02 if not crown else .05]), dv, L + .075, w, cu * (sg if not crown else 1), c0, c1, np.array([0, 0, 1.]))
            mb.add(tv, tf, (.012, .012), tc); norms.append((mb.n - len(tv), tn))                        # (their uv is the white corner of the head's picture)
    return mb, norms


def set_normals(o, norms):
    me = o.data
    n = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('normal', n); N = n.reshape(-1, 3).copy()
    P_ = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P_); _, inv = np.unique(np.round(P_.reshape(-1, 3), 5), axis=0, return_inverse=True); inv = inv.ravel()
    S_ = np.zeros((inv.max() + 1, 3)); np.add.at(S_, inv, N); N = nrm(S_[inv])                         # a painted part is cut open along one line: both lips of the cut share one normal, or the ink splits there
    for it in norms:
        if it: N[it[0]:it[0] + len(it[1])] = it[1]
    me.normals_split_custom_set_from_vertices(N.tolist())


class Body(Soft):
    """The same sections with softer proportions: sloping shoulders, a dip at the waist, a rounder tummy and fuller hips."""
    def __init__(s):
        super().__init__(1., 1.); u = s.u; g = lambda c, w: np.exp(-((u - c) / w) ** 2); k = 1 - .035 * g(.42, .13) + .055 * g(.74, .16) - .03 * g(.05, .1); s.a = s.a * k; s.h = s.h * (1 + .05 * g(.68, .16)); s.lift = s.lift * k


def vest(B, at):
    """An open waistcoat with lapels, two points at the hem and two gold buttons, long enough to show below his yarn; a half belt behind."""
    W = Wear(B); h = hexc; j = np.linspace(0, 1, 41)[None, :]; t = np.linspace(0, 1, 10)[:, None]
    gap = .06 + .62 * (1 - np.clip(t / .55, 0, 1)) ** 1.5 + .30 * np.clip((t - .84) / .16, 0, 1) ** 1.3; psi = gap + (2 * np.pi - 2 * gap) * j; front = np.exp(-((np.minimum(psi, 2 * np.pi - psi) - .42) / .30) ** 2)
    W.grid(.12 + (.96 + .13 * front) * t, psi, .012, .045, h(TEAL))
    for k in (-1, 1):
        tt = np.linspace(0, 1, 6)[:, None]; w = np.linspace(0, 1, 3)[None, :]
        W.grid(.12 + .47 * tt + 0 * w, k * (.09 + .62 * (1 - tt) ** 1.5 + w * (.30 * np.sin(np.pi * (tt * .82 + .18)) ** .8 + .02)), .048, .022, h(TEAL2))
    W.grid(1.035 + .13 * front[-1:] + (.045 * np.linspace(0, 1, 3)[:, None]), psi[-1:], .040, .020, h(TEAL2))                                   # a paler band along the hem
    for p0 in (-.98, .98): W.grid(.70 + .16 * np.linspace(0, 1, 4)[:, None], p0 + .24 * np.linspace(-1, 1, 5)[None, :] * np.sqrt(1 - .45 * sm(.4, 1, np.linspace(0, 1, 4)[:, None]) ** 2), .046, .012, h(TEAL2))
    for sv in (.945, 1.055): W.ball(sv, -.50, .045, .044, h(GOLD), (1, 1, .5))
    PSB = np.pi + np.linspace(-.75, .75, 9)[None, :]; tb = np.linspace(0, 1, 3)[:, None]; W.grid(.78 + .10 * tb + 0 * PSB, PSB, .05, .02, h(TEAL2)); W.ball(.83, np.pi, .06, .038, h(GOLD), (1, 1, .55))
    return W.mb


def yarn(at):
    """The ball: windings painted as crossing bands, and a loose end."""
    v, f, d = blob((0, 0, .17), (.175, .175, .175), nr=14, ns=22); mb = MB()
    a = nrm(np.array([.55, .25, .8])); e1 = nrm(np.cross(a, [0, 1, 0])); e2 = np.cross(a, e1); lat = d @ a; lon = np.arctan2(d @ e2, d @ e1)
    uv = np.stack([.5 + .5 * (d[:, 0]), .5 + .5 * (d[:, 1])], -1); u, w = at.grid('yarn'); x, y = (u - .5) * 2, (w - .5) * 2; z = np.sqrt(np.clip(1 - x * x - y * y, 0, 1))
    rgb = np.broadcast_to(hexc('#7CC0E4'), u.shape + (3,)).copy(); own = np.full(u.shape, -1)
    for i, (n_, off, wd) in enumerate((((.9, .1, .3), .05, .30), ((-.3, .9, .35), -.10, .34), ((.5, -.75, .45), .20, .26))):      # three skeins wound over each other, each a band of threads
        n_ = nrm(np.array(n_)); q = x * n_[0] + y * n_[1] + z * n_[2] - off; own = np.where(np.abs(q) < wd, i, own); line = sm(.10, .03, np.abs((q / .115) % 1 - .5) if True else q)
        tone = hexc(('#6FB6DE', '#86C8EA', '#5FA8D3')[i]); lay = np.abs(q) < wd; c_ = tone * (1 - .30 * line[..., None] * np.array([1, .75, .5])); rgb = np.where(lay[..., None], c_, rgb)
        rgb = mix(rgb, hexc('#3F86B4'), sm(.025, .008, np.abs(np.abs(q) - wd)) * .8)
    at.put('yarn', rgb); mb.add(v, f, at.uv('yarn', uv[:, 0], uv[:, 1]))
    pts = cr3([(.12, -.08, .05), (.26, -.13, .022), (.36, -.06, .022), (.46, -.10, .022)], 7); v, f, _, _ = sweep(pts, .017 * np.sqrt(np.clip(1 - np.linspace(0, 1, len(pts)) ** 8, .1, 1)), segs=7); mb.add(v, f, at.uv('dot', .5, .5), hexc('#6FB6DE')); return mb


def main(fast):
    bpy.ops.wm.read_factory_settings(use_empty=True); H = Head(HEAD); B = Body(); at = Atlas(); n = 1024; q = np.linspace(-1, 1, n); QX, QY = np.meshgrid(q, q); R0 = np.hypot(QX, QY); r = np.minimum(R0, 1); ph = np.arctan2(QY, QX)
    th = np.where(r < .8, r / .8 * 1.9, 1.9 + (r - .8) / .2 * (np.pi - 1.9)); d = np.stack([np.sin(th) * np.cos(ph), np.sin(th) * np.sin(ph), np.cos(th)], -1); _, X, V = H.base(d)
    pic = head_tex(X, V, sm(-.2, .2, d[..., 2]), r, P.fbm(n, n, 5, 5, 40)); pic = np.where((R0 > 1.12)[..., None], 1., pic)
    def sample(dr): t_ = math.acos(float(dr[2])); rr = float(uv_r(np.array(t_))); p_ = math.atan2(dr[1], dr[0]); return pic[int((.5 + .5 * rr * math.sin(p_)) * (n - 1)), int((.5 + .5 * rr * math.cos(p_)) * (n - 1))]
    sp = dict(head=HEAD, eye=EYE, nose=dict(v=-.235, w=.050, col='#F08086'), whisk='#7A4038', whiskers=[(.42, -.30, 10, .27), (.45, -.38, -4, .30), (.41, -.46, -18, .25)])
    parts = {'head': head(H, sample)}; earL, pL = ear(H, at, -1); earR, pR = ear(H, at, 1); at.put('dot', np.ones(at.grid('dot')[0].shape + (3,)))
    legF = leg(at, 'leg', .375, [(0, .12, .105), (.35, .128, .112), (.62, .142, .116), (.80, .172, .122), (1, .165, .115)]); legH = leg(at, 'hind', .41, [(0, .19, .14), (.35, .185, .135), (.60, .152, .124), (.80, .176, .126), (1, .168, .118)])
    TR = .118; tl = tail(at, TR); ya = yarn(at); ih, ib, ia = bake('salgu_new_head', pic), bake('salgu_new_body', body_tex()), bake('salgu_new_parts', at.px)
    mats = {k: material(f'{k}_salgu', im) for k, im in (('fur', ih), ('furb', ib), ('part', ia), ('cloth', None), ('skin', None), ('ink', None))}
    for k in ('fur', 'part'):                                                                          # picture × vertex colour, so the exporter keeps both
        nt = mats[k].node_tree; bs = nt.nodes['Principled BSDF']; im = next(x for x in nt.nodes if x.type == 'TEX_IMAGE'); vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'; mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
        nt.links.new(im.outputs['Color'], mx.inputs[6]); nt.links.new(vc.outputs['Color'], mx.inputs[7]); nt.links.new(mx.outputs[2], bs.inputs['Base Color'])
    to3 = lambda v: [float(v[0]), float(v[2]), float(-v[1])]; over = dict(tw=1.66, look=dict(lux=1, sz=1.12, w=1.10, h=.92, tilt=13, mouth='chat', ms=1.2, iris='#6FB02E'))
    mb, norms = parts['head']; o = mb.obj('head', mats['fur'], grp='head', ol=1, hz=HEAD['hz'], er=EYE['r'], eyeL=anchor(H, -EYE['x'], EYE['v']), eyeR=anchor(H, EYE['x'], EYE['v']), mouth=anchor(H, 0, -.395)); set_normals(o, norms); objs = [o]
    objs += [earL.obj('ear_L', mats['part'], grp='head', ol=1, piv=to3(pL)), earR.obj('ear_R', mats['part'], grp='head', ol=1, piv=to3(pR)), build_nose(H, sp).obj('nose', mats['skin'], grp='head'), build_whiskers(H, sp).obj('whiskers', mats['ink'], grp='head')]
    objs.append(BS.build_body(B).obj('body', mats['furb'], grp='body', ol=1, shade=[.93, .77, .68], prof=np.stack([B.a, B.h, B.lift], -1).ravel().tolist(), tail_r=TR, cat=json.dumps(over)))
    objs += [legF.obj('leg_F', mats['part'], grp='leg', ol=1), legH.obj('leg_H', mats['part'], grp='leg', ol=1), tl.obj('tail', mats['part'], grp='tail', ol=1), vest(B, at).obj('clothes', mats['cloth'], grp='follow', ol=1), ya.obj('prop', mats['part'], grp='prop', ol=1)]
    for o in objs:
        o.select_set(True)
        if o.name[:3] in ('ear', 'leg'): set_normals(o, [])
    bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, 'assets', 'cat-0-new.glb'), export_format='GLB', use_selection=True, export_yup=True, export_extras=True, export_vertex_color='MATERIAL', export_attributes=True, export_apply=False, export_animations=False)
    if not fast: bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'blender', 'salgu-new.blend'), compress=True)
    print('tris', sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons))


main('fast' in sys.argv)
