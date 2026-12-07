"""말랑한 오후 — five concept-art cats, sculpted procedurally.

  blender --background --factory-startup --python scripts/build_cats.py [-- names...]

Writes assets/cat-N.glb (+ embedded painted textures), blender/cats.blend and review renders.

Canonical layout (what game.js bends along the puzzle cells):
  x = lateral, s = distance along the spine from the head cell centre, z = up.  Blender (x, -s, z).
  Body sections along s: front [0,1.25] fixed, mid [1.25,2.25] repeatable tile, hips [2.25,3.46] fixed.
"""
import bpy, bmesh, sys, os, math
import numpy as np
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import paint as P
from paint import hexc, sm

TEX = os.path.join(ROOT, 'blender', 'tex'); REVIEW = os.path.join(ROOT, 'screenshots', 'review')
for d in (TEX, REVIEW): os.makedirs(d, exist_ok=True)
SF, SM, SEND, STOT = 1.25, 2.25, 3.34, 3.5
INK = '#5B2B3A'


def nrm(v):
    v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


# ---------------------------------------------------------------- mesh plumbing
class MB:
    """Accumulates vertex/face/uv/colour arrays for one object."""
    def __init__(s): s.v = []; s.f = []; s.uv = []; s.c = []; s.n = 0

    def add(s, v, f, uv=None, c=None):
        v = np.asarray(v, float).reshape(-1, 3); k = len(v)
        s.v.append(v); s.f += [tuple(int(i) + s.n for i in q) for q in f]
        s.uv.append(np.broadcast_to(np.zeros(2) if uv is None else np.asarray(uv, float), (k, 2)).copy())
        s.c.append(np.broadcast_to(np.ones(3) if c is None else np.asarray(c, float), (k, 3)).copy())
        s.n += k; return s

    def obj(s, name, mat, canon=False, **props):
        V = np.concatenate(s.v)
        if canon: V = V * np.array([1, -1, 1])           # (x, s, z) -> Blender (x, -s, z)
        me = bpy.data.meshes.new(name); me.from_pydata(V.tolist(), [], s.f)
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        li = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li)
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.concatenate(s.uv)[li].ravel())
        C = np.concatenate(s.c); ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        ca.data.foreach_set('color', np.concatenate([P.lin(C), np.ones((len(C), 1))], 1).ravel())
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat)
        for k, v in props.items(): o[k] = v
        return o


def quads(nr, nc, wrap=False):
    f = []
    for i in range(nr - 1):
        for j in range(nc if wrap else nc - 1):
            j2 = (j + 1) % nc; f.append((i * nc + j, i * nc + j2, (i + 1) * nc + j2, (i + 1) * nc + j))
    return f


def cr3(pts, n=8, closed=False):
    p = np.asarray(pts, float)
    q = np.vstack([p[-1], p, p[0], p[1]]) if closed else np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(len(p) if closed else len(p) - 1):
        a, b, c, d = q[i:i + 4]
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
    if not closed: out.append(p[-1])
    return np.array(out)


def sweep(Pp, ra, rb=None, segs=10, up=(0, 0, 1), closed=False):
    """Tube along a dense path. ra = radius sideways, rb = radius along `up`. Returns verts, faces, t, phi."""
    Pp = np.asarray(Pp, float); K = len(Pp)
    T = nrm(np.roll(Pp, -1, 0) - np.roll(Pp, 1, 0)) if closed else nrm(np.gradient(Pp, axis=0))
    N = np.zeros_like(Pp); n = np.asarray(up, float)
    for i in range(K):
        n = n - T[i] * (n @ T[i]); n = n / max(np.linalg.norm(n), 1e-9); N[i] = n
    B = np.cross(T, N)
    ra = np.broadcast_to(np.asarray(ra, float), (K,)); rb = ra if rb is None else np.broadcast_to(np.asarray(rb, float), (K,))
    ph = np.linspace(0, 2 * np.pi, segs, endpoint=False)
    V = (Pp[:, None, :] + np.cos(ph)[None, :, None] * ra[:, None, None] * B[:, None, :] + np.sin(ph)[None, :, None] * rb[:, None, None] * N[:, None, :]).reshape(-1, 3)
    F = quads(K + 1 if closed else K, segs, True)
    if closed: F = [tuple(i % (K * segs) for i in q) for q in F]
    t = np.repeat(np.linspace(0, 1, K), segs); phv = np.tile(ph, K)
    if not closed:
        V = np.vstack([V, Pp[0], Pp[-1]]); c0 = K * segs
        for j in range(segs):
            j2 = (j + 1) % segs; F.append((c0, j2, j)); F.append((c0 + 1, (K - 1) * segs + j, (K - 1) * segs + j2))
        t = np.concatenate([t, [0, 1]]); phv = np.concatenate([phv, [0, 0]])
    return V, F, t, phv


def blob(center, radii, axes=None, nr=8, ns=12):
    """Ellipsoid as (verts, faces, unit dirs)."""
    th = np.linspace(0, np.pi, nr + 1)[1:-1]; ph = np.linspace(0, 2 * np.pi, ns, endpoint=False)
    TH, PH = np.meshgrid(th, ph, indexing='ij')
    d = np.stack([np.sin(TH) * np.cos(PH), np.sin(TH) * np.sin(PH), np.cos(TH)], -1).reshape(-1, 3)
    d = np.vstack([d, [0, 0, 1], [0, 0, -1]]); F = quads(nr - 1, ns, True); a = (nr - 1) * ns
    for j in range(ns):
        j2 = (j + 1) % ns; F.append((a, j, j2)); F.append((a + 1, (nr - 2) * ns + j2, (nr - 2) * ns + j))
    A = np.eye(3) if axes is None else np.asarray(axes, float)
    return np.asarray(center) + (d * np.asarray(radii)) @ A, F, d


def tuft(root, dirv, wv, tv, L, w, curl=(0, 0, 0)):
    """Flattened fur lock: a leaf-shaped cone from `root` along `dirv`."""
    V = []; ph = np.linspace(0, 2 * np.pi, 6, endpoint=False)
    for t, sc in ((0, 1), (.3, .9), (.62, .58), (.86, .26)):
        c = root + dirv * L * t + np.asarray(curl) * t * t
        V += [c + wv * w * sc * np.cos(a) + tv * w * .55 * sc * np.sin(a) for a in ph]
    V.append(root + dirv * L + np.asarray(curl)); F = quads(4, 6, True)
    F += [(24, 18 + j, 18 + (j + 1) % 6) for j in range(6)] + [(0, 5, 4, 3, 2, 1)]
    return np.array(V), F


# ---------------------------------------------------------------- head
class Head:
    """A skull as a shaped sphere: front silhouette W(v), depth profile, then local anatomical bumps."""
    def __init__(s, sp):
        s.sp = sp; s.R = np.array([sp['rx'], sp['rv'], sp['rf']]); s.bumps = []
        for X, V, amp, sig in sp['bumps']:
            for sg in ((-1, 1) if X else (1,)):
                s.bumps.append((s.base(s.dir_of(sg * X, V))[0], amp, sig))

    def wsil(s, V):
        sp = s.sp; V = np.clip(V, -1, 1); w = (1 - V * V) ** (sp['ew'] / 2)
        for amp, v0, sig in sp.get('cheek', []): w = w * (1 + amp * np.exp(-((V - v0) / sig) ** 2))
        return w * (1 - sp.get('jaw', 0) * sm(.0, -1, V)) * (1 - sp.get('top', 0) * sm(.1, 1, V))

    def base(s, d):
        sp = s.sp; d = np.asarray(d, float); dv = np.clip(d[..., 1], -1, 1); rho = np.sqrt(np.maximum(1 - dv * dv, 1e-12))
        ca = np.clip(d[..., 0] / rho, -1, 1); sa = np.clip(d[..., 2] / rho, -1, 1); p = sp.get('sq', .85)
        cx = np.sign(ca) * np.abs(ca) ** p; sx = np.sign(sa) * np.abs(sa) ** p
        X = s.wsil(dv) * cx
        D = (1 - dv * dv) ** (sp.get('ed', 1.) / 2) * np.where(sa < 0, sp.get('back', .85), 1)
        return np.stack([sp['rx'] * X, sp['rv'] * dv, sp['rf'] * D * sx], -1), X, dv

    def dir_of(s, X, V):
        V = float(np.clip(V, -.98, .98)); cx = float(np.clip(X / s.wsil(V), -1, 1)); p = s.sp.get('sq', .85)
        ca = np.sign(cx) * abs(cx) ** (1 / p); rho = math.sqrt(1 - V * V)
        return np.array([rho * ca, V, rho * math.sqrt(max(1 - ca * ca, 0))])

    def surf(s, d):
        p0 = s.base(d)[0]; n = nrm(p0 / s.R ** 2); p = p0.copy()
        for c, amp, sig in s.bumps: p = p + n * (amp * np.exp(-((p0 - c) ** 2).sum(-1) / sig ** 2))[..., None]
        return p

    def at(s, X, V):
        p = s.surf(s.dir_of(X, V)[None])[0]; return p, nrm(p / s.R ** 2)


def uv_r(th):
    return np.where(th < 1.9, th / 1.9 * .8, .8 + (th - 1.9) / (np.pi - 1.9) * .2)


def build_head(H, sp):
    NR, NS = 46, 64; mb = MB()
    th = np.linspace(0, np.pi, NR + 1)[1:-1]; ph = np.linspace(0, 2 * np.pi, NS, endpoint=False)
    TH, PH = np.meshgrid(th, ph, indexing='ij')
    d = np.stack([np.sin(TH) * np.cos(PH), np.sin(TH) * np.sin(PH), np.cos(TH)], -1).reshape(-1, 3)
    d = np.vstack([d, [0, 0, 1], [0, 0, -1]])
    r = uv_r(np.concatenate([TH.ravel(), [0, np.pi]])); phv = np.concatenate([PH.ravel(), [0, 0]])
    uv = .5 + .5 * np.stack([r * np.cos(phv), r * np.sin(phv)], -1)
    F = quads(NR - 1, NS, True); a = (NR - 1) * NS
    for j in range(NS):
        j2 = (j + 1) % NS; F.append((a, j, j2)); F.append((a + 1, (NR - 2) * NS + j2, (NR - 2) * NS + j))
    mb.add(H.surf(d), F, uv)
    for X, V, ang, L, w in sp.get('tufts', []):       # cheek ruff / crown locks, mirrored
        for sg in ((-1, 1) if X else (1,)):
            dr = H.dir_of(sg * X, V); root = H.surf(dr[None])[0]
            a_ = math.radians(ang if sg > 0 else 180 - ang)
            dv = nrm(np.array([math.cos(a_), math.sin(a_), .12])); wv = nrm(np.array([-dv[1], dv[0], 0]))
            tv, tf = tuft(root - dv * .035, dv, wv, np.array([0, 0, 1.]), L, w, curl=np.array([0, -.25 * L * abs(math.cos(a_)), 0]))
            th_ = math.acos(dr[2]); rr = float(uv_r(np.array(th_))); p_ = math.atan2(dr[1], dr[0])
            mb.add(tv, tf, (.5 + .5 * rr * math.cos(p_), .5 + .5 * rr * math.sin(p_)))
    return mb


def build_flap(H, e):
    """A folded ear as the sheet draws it: a padded triangle lying on the corner of the head. a-b is the hinge along the skull's edge, tip hangs down the face (all in head X,V)."""
    side = e['side']; R2 = H.R[:2]; A, B, Ct = (np.array(e[k]) * R2 for k in ('a', 'b', 'tip')); Mid = (A + B) / 2; ac = (B - A) / 2
    o = np.array([-ac[1], ac[0]]); o = o / np.linalg.norm(o) * (1 if o @ (Mid - Ct) > 0 else -1); zmin = H.at(*(Ct / R2))[0][2] * e.get('zmin', .5)
    rows = [(Mid + o * e['cap'] * math.sin(b_), math.cos(b_)) for b_ in np.linspace(1.35, .15, 5)] + [(Mid + (Ct - Mid) * t, (1 - t) ** e.get('pw', .7)) for t in np.linspace(0, .96, 10)]
    Mn = 14; ph = np.linspace(0, 2 * np.pi, Mn, endpoint=False); V = []
    for c2, w in rows:
        for p_ in ph:
            q = c2 + ac * w * math.cos(p_); T = e.get('th', .03) * min(1., w * 3); sn = math.sin(p_)
            V.append([side * q[0], q[1], max(H.at(q[0] / R2[0], q[1] / R2[1])[0][2], zmin) + .022 + T * (1 + np.sign(sn) * abs(sn) ** .6)])
    for c2 in (rows[0][0] + o * e['cap'] * .03, Ct): V.append([side * c2[0], c2[1], max(H.at(*(c2 / R2))[0][2], zmin) + .03])
    nr = len(rows); F = quads(nr, Mn, True) + [(nr * Mn, (j + 1) % Mn, j) for j in range(Mn)] + [(nr * Mn + 1, (nr - 1) * Mn + j, (nr - 1) * Mn + (j + 1) % Mn) for j in range(Mn)]
    if side > 0: F = [f[::-1] for f in F]
    return MB().add(V, F, None, np.broadcast_to(hexc(e['back']), (len(V), 3)))


def build_ear(H, e):
    if 'tip' in e: return build_flap(H, e)
    side = e['side']; base, _ = H.at(side * e['x'], e['v']); spl = math.radians(e['splay'])
    td = nrm(np.array([side * math.sin(spl), math.cos(spl), e.get('fwd', -.10)]))
    nd = np.array([side * e.get('yaw', .30), 0, 1.]); nd = nrm(nd - td * (nd @ td)); ud = np.cross(td, nd)
    out = 1 if ud[0] * side > 0 else -1
    h, wb, pw = e['h'], e['w'], e.get('pw', .8); M = 16; ph = np.linspace(0, 2 * np.pi, M, endpoint=False)
    c, s_ = np.cos(ph), np.sin(ph); back, inner = hexc(e['back']), hexc(e['inner'])
    ts = np.concatenate([[-.34, -.14], np.linspace(0, .97, 12)]); V = []; C = []
    hinge = base + td * e.get('fold_t', .45) * h

    def fold(p, t):
        if 'fold' not in e: return p
        A = math.radians(e['fold']) * float(sm(e['fold_t'] - .12, e['fold_t'] + .32, t)); r = p - hinge
        rt, rn = r @ td, r @ nd
        return hinge + ud * (r @ ud) + td * (rt * math.cos(A) - rn * math.sin(A)) + nd * (rt * math.sin(A) + rn * math.cos(A))
    for t in ts:
        tt = max(t, 0.); w = wb * (1 - tt) ** pw; T = .040 * (1 - tt) + .017; cup = e.get('cup', .34) * w
        u = w * c; nn = -cup * (1 - c * c) + T * np.sign(s_) * np.abs(s_) ** .6
        p = base + td * (t * h) + ud[None, :] * (u + e.get('lean', .0) * tt * h * out)[:, None] + nd[None, :] * nn[:, None]
        V += [fold(q, t) for q in p]
        pink = (s_ > .3) & (np.abs(c) < .80) & (t > .03) & (t < .88)
        bk = P.mix(back, hexc(e['tipc']), np.array(float(sm(.45, .7, tt)))) if 'tipc' in e else back
        C += [P.mix(inner * .86, inner, np.array(min(1., tt * 1.6))) if k else bk for k in pink]
    tip = base + td * h + ud * e.get('lean', 0) * h * out
    V += [fold(tip, 1.), base + td * (-.34 * h)]; C += [back, back]; nl = len(ts)
    F = quads(nl, M, True) + [(nl * M, (nl - 1) * M + j, (nl - 1) * M + (j + 1) % M) for j in range(M)] + [(nl * M + 1, (j + 1) % M, j) for j in range(M)]
    mb = MB().add(V, F, None, C)
    if 'fold' not in e:                                   # ear-fur tuft sitting in the bowl
        tz = e.get('tz', 1.)
        for a_, L in ((-.45, .30 * tz), (0, .42 * tz), (.5, .28 * tz)):
            dv = nrm(td * math.cos(a_) + ud * math.sin(a_) + nd * .25)
            tv, tf = tuft(base + td * .04 * h + nd * .012 - ud * out * wb * .18, dv, nrm(np.cross(dv, nd)), nd, L * h, wb * .17 * tz)
            mb.add(tv, tf, None, hexc(e['tuft']))
    return mb


def eye_frame(H, sp, side):
    e = sp['eye']; pos, n = H.at(side * e['x'], e['v'])
    c = nrm(np.array([0, 0, 1.]) * .65 + n * .35); C = pos - n * e['r'] * (1 - e.get('prot', .26))
    a = np.array([side, 0, 0.]); a = nrm(a - c * (a @ c)); b = np.cross(c, a) * side
    ro = math.radians(e.get('roll', 0))
    return C, a * math.cos(ro) + b * math.sin(ro), -a * math.sin(ro) + b * math.cos(ro), c, a * side, b


def lid_curves(e, lam):
    li, lo_ = math.radians(e['lin']), math.radians(e['lout']); t = (lam - li) / (lo_ - li); ins = (t > 0) & (t < 1)
    tc = np.clip(t, 0, 1)
    U = np.where(ins, math.radians(e['up']) * np.sin(np.pi * tc ** e.get('k', 1.)) ** e.get('e', .8), 0)
    L = np.where(ins, -math.radians(e['lo']) * np.sin(np.pi * tc ** e.get('k2', 1.)) ** e.get('e2', .8), 0)
    return U, L, ins


def build_eye(H, sp, side):
    C, a, b, c, ah, bh = eye_frame(H, sp, side); e = sp['eye']; re = e['r']; NR, NS = 14, 20
    th = np.linspace(0, np.pi, NR + 1)[1:-1]; ph = np.linspace(0, 2 * np.pi, NS, endpoint=False)
    TH, PH = np.meshgrid(th, ph, indexing='ij'); th = np.concatenate([TH.ravel(), [0, np.pi]]); ph = np.concatenate([PH.ravel(), [0, 0]])
    r = re * (1 + .07 * np.exp(-(th / .6) ** 2))        # corneal bulge
    V = C + r[:, None] * (np.sin(th)[:, None] * (np.cos(ph)[:, None] * ah + np.sin(ph)[:, None] * bh) + np.cos(th)[:, None] * c)
    rr = np.minimum(1, th / 1.9); uv = .5 + .5 * np.stack([rr * np.cos(ph), rr * np.sin(ph)], -1)
    F = quads(NR - 1, NS, True); k = (NR - 1) * NS
    for j in range(NS):
        j2 = (j + 1) % NS; F.append((k, j, j2)); F.append((k + 1, (NR - 2) * NS + j2, (NR - 2) * NS + j))
    eye = MB().add(V, F, uv)
    lam = np.radians(np.linspace(-86, 86, 25)); U, L, ins = lid_curves(e, lam); gap = U - L
    lidc = hexc(e['lid'][0 if side < 0 else 1]); lash = hexc(e.get('lash', INK)); R = re * 1.06
    lids = []
    for up in (True, False):
        edge = U if up else L; far = 2.45 if up else -2.3; band = e.get('lashw', .11) if up else .05
        rows = [(edge, re * 1.004), (edge, R), (edge + (band if up else -band), R)]
        rows += [(edge + (far - edge) * f, R - (R - re * .92) * f ** 2) for f in (.25, .5, .75, 1.)]
        V = []; Cc = []; uv = []
        for i, (thv, rad) in enumerate(rows):
            thv = np.broadcast_to(thv, lam.shape)
            V.append(C + rad * (np.sin(lam)[:, None] * a + np.cos(lam)[:, None] * (np.sin(thv)[:, None] * b + np.cos(thv)[:, None] * c)))
            dark = (i < 3) & ins if up else (i < 2) & ins
            Cc.append(np.where(dark[:, None], lash if up else lidc * .78, lidc))
            uv.append(np.stack([gap if up else -.12 * gap, np.zeros_like(gap)], -1))
        lids.append(MB().add(np.concatenate(V), quads(len(rows), len(lam)), np.concatenate(uv), np.concatenate(Cc)))
    return eye, lids, C, a


def build_nose(H, sp):
    nz = sp['nose']; pos, n = H.at(0, nz['v']); w = nz['w']; xh = np.array([1., 0, 0]); vh = nrm(np.array([0, 1., 0]) - n * n[1])
    V = [pos + n * (w * .62)]; C = [hexc(nz['col'])]; rs = (.35, .65, .88, 1., 1.06); NS = 16
    for r in rs:
        for k in range(NS):
            p_ = 2 * np.pi * k / NS; Rr = w * (.80 + .20 * math.cos(3 * (p_ - math.radians(30))))
            hgt = w * .62 * max(1 - r * r, 0) ** .55 - (.012 if r > 1 else 0)
            V.append(pos + n * (hgt + .004) + xh * Rr * r * math.cos(p_) + vh * Rr * r * math.sin(p_) * .82)
            C.append(hexc(nz['col']) * (1 - .22 * max(0, -math.sin(p_)) * r))
    F = [(0, 1 + k, 1 + (k + 1) % NS) for k in range(NS)] + [tuple(i + 1 for i in q) for q in quads(len(rs), NS, True)]
    return MB().add(V, F, None, C)


def build_whiskers(H, sp):
    mb = MB(); col = hexc(sp['whisk'])
    for side in (-1, 1):
        for X, V, ang, L in sp['whiskers']:
            pos, n = H.at(side * X, V); a_ = math.radians(ang)
            dv = np.array([side * math.cos(a_), math.sin(a_), .10]); droop = np.array([0, -.10 * L, -.04])
            pts = [pos + n * .004 + dv * L * t + droop * t * t for t in np.linspace(0, 1, 7)]
            v, f, t, _ = sweep(pts, .0065 * (1 - np.linspace(0, 1, 7) * .7), segs=5); mb.add(v, f, None, col)
    return mb


def build_glasses(H, sp):
    g = sp['glasses']; mb = MB(); gold = hexc('#E9B63C'); cs = []
    for side in (-1, 1):
        pos, n = H.at(side * g['x'], g['v']); c = pos + np.array([0, 0, 1.]) * g['lift']; cs.append(c)
        ang = np.linspace(0, 2 * np.pi, 28, endpoint=False)
        tilt = np.array([0, 1., -.20])
        ring = c + np.cos(ang)[:, None] * np.array([1., 0, side * -.10]) * g['r'] + np.sin(ang)[:, None] * tilt * g['r']
        v, f, _, _ = sweep(ring, .0085, segs=6, up=(0, 0, 1), closed=True); mb.add(v, f, None, gold)
    a, b = cs[0] + np.array([g['r'], 0, 0]), cs[1] - np.array([g['r'], 0, 0])
    v, f, _, _ = sweep(cr3([a, (a + b) / 2 + np.array([0, .035, .02]), b], 6), .010, segs=6); mb.add(v, f, None, gold)
    return mb


# ---------------------------------------------------------------- body
class Body:
    KEYS = np.array([(.05, .22, .34), (.30, .33, .43), (.66, .470, .51), (.98, .455, .55), (1.25, .432, .50), (1.75, .452, .52),
                     (2.25, .432, .50), (2.80, .474, .545), (3.02, .462, .52), (3.34, .45, .50)])

    def __init__(s, ga=1., gh=1., back_up=False): s.ga, s.gh, s.back_up = ga, gh, back_up

    def prof(s, sv):
        sv = np.asarray(sv, float); g = np.linspace(-.2, 3.6, 400); k = np.exp(-np.linspace(-3, 3, 31) ** 2 / 2); k /= k.sum()
        a = np.convolve(np.interp(g, s.KEYS[:, 0], s.KEYS[:, 1]), k, 'same'); h = np.convolve(np.interp(g, s.KEYS[:, 0], s.KEYS[:, 2]), k, 'same')
        for q in (a, h): q -= (np.interp(SM, g, q) - np.interp(SF, g, q)) * sm(SF, SM, g)      # mid tile starts and ends on the same section
        u = np.clip((sv - 3.02) / (SEND - 3.02), 0, 1); cap = (1 - u ** 2.6) ** (1 / 2.6)       # rounded rump
        return np.interp(sv, g, a) * s.ga * cap, np.interp(sv, g, h) * s.gh * (.3 + .7 * cap)

    def pt(s, sv, psi, off=0.):
        """Surface point at spine position sv and angle psi (0 = top). Returns (x, s, z) rows."""
        sv, psi = np.broadcast_arrays(np.asarray(sv, float), np.asarray(psi, float)); a, h = s.prof(sv)
        sx, cz = np.sin(psi), np.cos(psi); x = a * np.sign(sx) * np.abs(sx) ** .72
        z = np.where(cz >= 0, h * .42 + h * .58 * np.abs(cz) ** .8, h * .42 * (1 - np.abs(cz) ** .45))
        lm = np.exp(-((np.abs(psi) - 1.0) / .42) ** 2) * (cz > -.3)       # landmarks: shoulders and haunches
        z = z + lm * (.05 * np.exp(-((sv - .68) / .2) ** 2) + .07 * np.exp(-((sv - 2.84) / .26) ** 2))
        if s.back_up: z = z + .02 * np.exp(-(psi / .25) ** 2) * (cz > 0)          # spine ridge
        n = nrm(np.stack([x / np.maximum(a, 1e-3) ** 2, np.zeros_like(x), (z - h * .42) / np.maximum(h * .58, 1e-3) ** 2], -1))
        return np.stack([x, sv, z], -1) + n * np.asarray(off, float)[..., None]

    def top(s, x, sv, lift=0.):
        a, h = s.prof(sv); u = np.clip(abs(x) / a, 0, .999) ** (1 / .72)
        return np.array([x, sv, h * .42 + h * .58 * math.sqrt(1 - u * u) ** .8 + lift])

    def mesh(s):
        cap = 3.02 + (SEND - 3.02) * np.sin(np.linspace(0, np.pi / 2, 9))[1:] * .995
        sv = np.concatenate([np.linspace(.05, SF, 20), np.linspace(SF, SM, 17)[1:], np.linspace(SM, 3.02, 13)[1:], cap]); NA = 40
        psi = np.linspace(-np.pi, np.pi, NA + 1); Sg, Pg = np.meshgrid(sv, psi, indexing='ij')
        V = s.pt(Sg, Pg).reshape(-1, 3); uv = np.stack([Sg.ravel() / STOT, (Pg.ravel() + np.pi) / (2 * np.pi)], -1)
        F = quads(len(sv), NA + 1); n = len(V)
        V = np.vstack([V, [0, .05, .15], [0, SEND, .16]]); uv = np.vstack([uv, [.05 / STOT, .5], [SEND / STOT, .5]])
        F += [(n, j + 1, j) for j in range(NA)] + [(n + 1, (len(sv) - 1) * (NA + 1) + j, (len(sv) - 1) * (NA + 1) + j + 1) for j in range(NA)]
        return MB().add(V, F, uv)

    def shell(s, s_top, s_hem, psis, nt=12, off=.022, uv0=(0, 0), uv1=(.5, 1)):
        """Cloth panel hugging the body between two hem curves (functions of psi)."""
        psis = np.asarray(psis, float); t = np.linspace(0, 1, nt); Tg, Pg = np.meshgrid(t, psis, indexing='ij')
        Sg = s_top(Pg) + (s_hem(Pg) - s_top(Pg)) * Tg
        u = (Pg - psis.min()) / (psis.max() - psis.min())
        uv = np.stack([uv0[0] + (uv1[0] - uv0[0]) * u.ravel(), uv0[1] + (uv1[1] - uv0[1]) * (1 - Tg.ravel())], -1)
        return s.pt(Sg, Pg, off + .007 * np.sin(Pg * 6 + Sg * 8) * Tg).reshape(-1, 3), quads(nt, len(psis)), uv


def limb(pts, radii, fur, paw, split, stripes=None, toes=True, segs=12, start=0., toe_r=1.):
    """Arm/leg: swept tube ending in a rounded paw with two toe creases."""
    Pd = cr3(pts, 7); K = len(Pd); tk = np.linspace(0, 1, K)
    ra = np.interp(tk, np.linspace(0, 1, len(radii)), [r[0] for r in radii]); rb = np.interp(tk, np.linspace(0, 1, len(radii)), [r[1] for r in radii])
    endf = np.sqrt(np.clip(1 - sm(.80, 1., tk) ** 2, .02, 1))
    if start: endf = endf * np.sqrt(np.clip(1 - sm(start, 0., tk) ** 2, .02, 1))      # round the shoulder/thigh end too
    V, F, t, ph = sweep(Pd, ra * endf, rb * endf, segs)
    m = sm(split - .03, split + .03, t + .03 * np.sin(ph * 5)); C = P.mix(np.broadcast_to(hexc(fur), (len(V), 3)).copy(), hexc(paw), m)
    if stripes: C = P.mix(C, hexc(stripes), (1 - m) * (np.abs(((t * 5.5) % 1) - .5) < .17) * .9)
    mb = MB().add(V, F, None, C)
    if toes:
        d = nrm(Pd[-1] - Pd[-4]); sd = nrm(np.cross(d, [0, 0, 1.]))
        for k in (-1, 1):
            c = Pd[-4] + sd * k * ra[-5] * .34 + np.array([0, 0, rb[-5] * .78])
            v, f, _, _ = sweep([c, c + d * .028, c + d * .05 - np.array([0, 0, .02])], [.0042 * toe_r, .0042 * toe_r, .0025 * toe_r], segs=5); mb.add(v, f, None, hexc('#C99A8C'))
    return mb


def build_tail(B, sp):
    r0 = sp['tail_r']; z = lambda x, s_, l: B.top(x, s_, l)
    pts = [(.22, 3.16, .10), (.34, 3.30, .10), (.20, SEND + .03 - r0 * .2, .11), (-.10, SEND + .035 - r0 * .2, .11), (-.33, 3.31, .12), (-.41, 3.16, .22),
           z(-.36, 3.02, r0 * .7), z(-.30, 2.93, r0 * .8)]
    Pd = cr3(pts, 7); K = len(Pd); tk = np.linspace(0, 1, K)
    rad = r0 * (1 - .22 * tk) * np.sqrt(np.clip(1 - sm(.88, 1., tk) ** 2, .03, 1))
    V, F, t, ph = sweep(Pd, rad, rad * .92, 12); C = sp['tail_col'](t, ph)
    return MB().add(V, F, np.stack([t, np.zeros_like(t)], -1), C)


def bow(center, e1, e2, e3, W, Hh, col, tails=0.):
    """Puffy ribbon bow. e1 across, e2 hanging direction, e3 out of the surface."""
    mb = MB(); A = np.array([e1, e2, e3]); col = hexc(col)
    for k in (-1, 1):
        v, f, d = blob((0, 0, 0), (W * .27, Hh * .5, Hh * .30), nr=10, ns=14)
        q = sm(-1, .6, d[:, 0] * k)                                    # 0 at knot, 1 at the outer end
        v[:, 1] *= .30 + .70 * q; v[:, 2] *= .45 + .55 * q; v[:, 0] += k * W * .27
        v[:, 2] += .02 * q * np.cos(d[:, 1] * 9)                           # pleats
        c = col * (1 - .22 * (np.abs(np.cos(d[:, 1] * 9)) < .35)[:, None] * (1 - q)[:, None] - .10 * (1 - q)[:, None])
        mb.add(center + v @ A, f, (.25, .5), c)
    if tails:
        for k in (-1, 1):
            pts = [center + e3 * .01, center + e1 * k * W * .13 + e2 * tails * .5 + e3 * .012, center + e1 * k * W * .22 + e2 * tails]
            v, f, t, _ = sweep(cr3(pts, 5), W * .11 * (.5 + .5 * np.linspace(0, 1, 11)), .016, segs=8, up=e3)
            mb.add(v, f, (.25, .5), col * .93)
    v, f, _ = blob(center + e3 * .012, (W * .085, Hh * .30, Hh * .26), A, nr=7, ns=10); mb.add(v, f, (.25, .5), col * 1.04)
    return mb


# ---------------------------------------------------------------- the five cats
def stripes_tail(base, dk):
    return lambda t, ph: P.mix(np.broadcast_to(hexc(base), (len(t), 3)).copy(), hexc(dk), (np.abs(((t * 6.5 + .04 * np.sin(ph * 3)) % 1) - .5) < .2) * .9)


def tip_tail(base, tipc, at, inv=False):
    def f(t, ph):
        m = sm(at - .03, at + .03, t + .03 * np.sin(ph * 4)); m = 1 - m if inv else m
        return P.mix(np.broadcast_to(hexc(base), (len(t), 3)).copy(), hexc(tipc), m)
    return f


PADS = lambda x, v, a=.05, s=.10: (x, v, a, s)
CATS = {
    'salgu': dict(id=0, shade=(.80, .60, .50), fur='#F2983C', paw='#FCEACB', stripe='#C9621F', whisk='#6A3A40', tail_r=.11, tail_col=stripes_tail('#F2983C', '#C9621F'),
        head=dict(rx=.41, rv=.34, rf=.33, ew=.92, cheek=[(.10, -.35, .45)], jaw=.05, sq=.85, hz=.33, tilt=5,
                  bumps=[(.17, -.37, .055, .10), (0, -.64, .03, .11), (0, -.14, .03, .10), (.38, .44, .018, .14), (.40, .08, -.012, .17), (.62, -.30, .02, .2)]),
        eye=dict(x=.41, v=.08, r=.108, roll=16, lin=-60, lout=60, up=31, lo=20, k=.9, e=1.1, e2=1.0, lid=('#F2983C', '#F2983C'), lashw=.16),
        nose=dict(v=-.24, w=.047, col='#EE8E90'),
        ears=[dict(side=sd, x=.53, v=.69, splay=31, h=.26, w=.195, pw=.70, lean=.08, back='#EE9238', inner='#F4A7A0', tuft='#F9C4BA') for sd in (-1, 1)],
        tufts=[(.95, .20, 25, .08, .07), (.98, .02, 8, .15, .09), (.97, -.18, -8, .12, .08), (.94, -.36, -24, .18, .10), (.85, -.54, -40, .13, .09),
               (.70, -.70, -58, .14, .09), (.48, -.83, -75, .08, .07), (0, .985, 90, .08, .05), (.10, .975, 72, .055, .04)],
        whiskers=[(.34, -.30, 12, .30), (.36, -.37, -3, .33), (.33, -.44, -18, .27)], body=dict()),
    'moka': dict(id=1, shade=(.84, .70, .56), fur='#F9E8CB', paw='#FFF6E6', stripe=None, whisk='#6A3A40', tail_r=.095, tail_col=tip_tail('#9C6B43', '#F9E8CB', .62),
        head=dict(rx=.45, rv=.315, rf=.34, ew=.72, cheek=[(.10, -.42, .42)], top=.12, sq=.80, hz=.34, tilt=0,
                  bumps=[(.14, -.16, .042, .09), (0, -.42, .03, .14), (0, .05, .02, .09), (.42, .18, -.010, .14), (.60, -.45, .04, .22)]),
        eye=dict(x=.40, v=.18, r=.118, roll=-7, lin=-62, lout=62, up=8, lo=30, e=.35, lid=('#F9E8CB', '#9C6B43'), lashw=.16),
        nose=dict(v=-.02, w=.036, col='#EE9A98'),
        ears=[dict(side=sd, x=.63, v=.60, splay=38, h=.19, w=.165, pw=.60, lean=.04, tz=.6, back='#9C6B43', inner='#F3A6A6', tuft='#F7C2BE') for sd in (-1, 1)],
        tufts=[(0, .985, 90, .06, .05), (.09, .975, 70, .045, .04)],
        whiskers=[(.36, -.10, 10, .30), (.38, -.18, -4, .33), (.35, -.26, -16, .27)], body=dict(gh=1.14)),
    # 후추 v2 ("round mochi", concept/cats/huchu/v2.png): a wide round head, small folded ears, dot eyes set wide, a broad cream muzzle, no whiskers
    'huchu': dict(id=2, shade=(.82, .78, .87), fur='#C4C1CD', paw='#F8EFDD', mitts=True, stripe='#7B7584', whisk='#6A4A58', tail_r=.092, tail_col=stripes_tail('#C4C1CD', '#7B7584'),
        head=dict(rx=.47, rv=.35, rf=.34, ew=.80, cheek=[(.09, -.34, .5)], top=.04, sq=.85, hz=.33, tilt=0,
                  bumps=[(.42, -.42, .03, .26), (0, -.40, .02, .2)]),
        eye=dict(x=.37, v=-.08, r=.052, roll=0, lin=-62, lout=62, up=54, lo=45, e=.9, lid=('#C4C1CD', '#C4C1CD'), lashw=.15),
        nose=dict(v=-.22, w=.042, col='#F29AA6'),
        ears=[dict(side=sd, x=.47, v=.87, a=(.20, .97), b=(.75, .74), tip=(.64, .38), cap=.055, pw=.8, back='#C4C1CD') for sd in (-1, 1)],
        tufts=[], whiskers=[], body=dict(gh=.98)),
    'bam': dict(id=3, shade=(.62, .52, .60), fur='#473340', paw='#F7EAD2', stripe=None, whisk='#F3E6D0', tail_r=.105, tail_col=tip_tail('#473340', '#F7EAD2', .74),
        head=dict(rx=.42, rv=.36, rf=.34, ew=.85, cheek=[(.17, -.45, .42)], top=.08, sq=.82, hz=.34, tilt=0,
                  bumps=[(.16, -.32, .05, .10), (0, -.62, .04, .14), (0, -.12, .03, .10), (.36, .44, .02, .13), (.37, .17, -.010, .14), (.60, -.48, .03, .2)]),
        eye=dict(x=.37, v=.17, r=.100, roll=11, lin=-60, lout=60, up=11, lo=25, e=.3, lid=('#4A3540', '#4A3540'), lash='#2A1A22', lashw=.16),
        nose=dict(v=-.15, w=.044, col='#EE8C92'),
        ears=[dict(side=sd, x=.57, v=.69, splay=30, h=.22, w=.175, pw=.78, lean=.05, back='#473340', inner='#EE8C8A', tuft='#F2B4AE') for sd in (-1, 1)],
        tufts=[(.96, -.20, -8, .06, .06), (.93, -.38, -25, .08, .07), (.84, -.56, -45, .08, .07), (.68, -.72, -62, .07, .06)],
        whiskers=[(.36, -.24, 10, .32), (.38, -.32, -3, .35), (.35, -.40, -16, .29)],
        glasses=dict(x=.215, v=-.20, r=.082, lift=.05), body=dict()),
    'tori': dict(id=4, shade=(.84, .68, .55), fur='#FCECD2', paw='#FFF6E8', stripe=None, whisk='#8A5A48', tail_r=.10, tail_col=tip_tail('#F0923A', '#5C4047', .22, True),
        head=dict(rx=.40, rv=.345, rf=.33, ew=1., cheek=[(.08, -.3, .4)], jaw=.03, sq=.85, hz=.36, tilt=22,
                  bumps=[(.13, -.42, .042, .09), (0, -.68, .02, .1), (0, -.22, .022, .09), (.41, .04, -.012, .19)]),
        eye=dict(x=.41, v=.04, r=.128, roll=15, lin=-62, lout=62, up=48, lo=37, k=.9, e=1.05, lid=('#F0923A', '#5C4047'), lashw=.11),
        nose=dict(v=-.31, w=.030, col='#EE8088'),
        ears=[dict(side=-1, x=.51, v=.72, splay=20, h=.31, w=.185, pw=.76, lean=.05, tz=1.3, back='#F0923A', inner='#F2A4A0', tuft='#FFF3E4'),
              dict(side=1, x=.56, v=.66, splay=42, h=.33, w=.17, pw=.70, lean=.0, fold=150, fold_t=.40, back='#5C4047', inner='#E99A9C', tuft='#FFF3E4')],
        tufts=[(.96, -.34, -8, .07, .05), (.90, -.50, -28, .07, .05), (0, .985, 96, .06, .04)],
        whiskers=[(.32, -.36, 10, .27), (.34, -.43, -4, .29), (.31, -.50, -18, .24)], body=dict(gh=.93, back_up=True)),
}


def clothes(name, B, mats):
    """Returns list of (MeshBuilder, object name, material, grp, outline, solidify thickness)."""
    out = []; cl = mats['cloth']
    if name == 'salgu':
        ps = np.linspace(-2.25, 2.25, 49)
        v, f, uv = B.shell(lambda p: .52 + .52 * np.clip(1 - np.abs(p) / .52, 0, 1) + .42 * sm(.95, 1.35, np.abs(p)), lambda p: 1.60 + .14 * np.clip(1 - np.abs(p) / .7, 0, 1), ps, 14, .014)
        out.append((MB().add(v, f, uv), 'vest', cl, 'follow', 1, .03))
        lap = MB()
        for k in (-1, 1):       # lapels folded back along the V neck
            q = np.linspace(0, 1, 10); wv = np.linspace(0, 1, 4); Q, W = np.meshgrid(q, wv, indexing='ij')
            psi = k * (.52 * (1 - Q) + .02 + W * .36 * np.sin(np.pi * Q ** .7) ** .6); sv = .54 + .50 * Q - W * .10
            lap.add(B.pt(sv, psi, .045).reshape(-1, 3), quads(10, 4), np.stack([.55 + .4 * W.ravel(), Q.ravel()], -1))
        out.append((lap, 'lapel', cl, 'follow', 1, .02))
        for i, sv in enumerate((1.27, 1.47)):
            c = B.pt(sv, .0, .05); v, f, d = blob(c, (.058, .058, .028), nr=8, ns=14)
            out.append((MB().add(v, f, None, P.mix(np.broadcast_to(hexc('#F6C23A'), (len(v), 3)).copy(), hexc('#C98A1C'), (d[:, 2] < .35) * 1.)), f'button_{i}', mats['gold'], 'rig', 1, 0))
    elif name == 'moka':
        hw = lambda t: (.55 + .42 * sm(0, .22, t)) * np.sqrt(1 - .72 * sm(.70, 1, t) ** 2)
        t = np.linspace(0, 1, 16); u = np.linspace(-1, 1, 27); Tg, Ug = np.meshgrid(t, u, indexing='ij')
        uv = np.stack([.5 * (Ug.ravel() * .5 + .5), 1 - Tg.ravel()], -1)
        out.append((MB().add(B.pt(.80 + 1.10 * Tg, Ug * hw(Tg), .022).reshape(-1, 3), quads(16, 27), uv), 'apron', cl, 'follow', 1, .03))
        st = MB()
        for k in (-1, 1):
            q = np.linspace(0, 1, 9); w = np.linspace(-1, 1, 3); Q, W = np.meshgrid(q, w, indexing='ij')
            st.add(B.pt(.84 - .46 * Q + W * .012, k * (.46 + .55 * Q) + W * .10, .02).reshape(-1, 3), quads(9, 3), np.stack([.1 + .1 * W.ravel(), Q.ravel()], -1))
            ps = np.linspace(.90, 2.45, 14); W2, P2 = np.meshgrid(np.linspace(0, 1, 3), ps, indexing='ij')
            st.add(B.pt(1.17 + .10 * W2, k * P2, .02).reshape(-1, 3), quads(3, 14), np.stack([.1 + .1 * W2.ravel(), P2.ravel() / 3], -1))
        out.append((st, 'apron_ties', cl, 'follow', 1, .022))
        t = np.linspace(0, 1, 9); u = np.linspace(-1, 1, 15); Tg, Ug = np.meshgrid(t, u, indexing='ij')
        pw = .46 * np.sqrt(1 - .62 * sm(.55, 1, Tg) ** 2)
        out.append((MB().add(B.pt(1.26 + .44 * Tg, Ug * pw, .052).reshape(-1, 3), quads(9, 15), np.stack([.5 + .5 * (Ug.ravel() * .5 + .5), 1 - Tg.ravel()], -1)), 'pocket', cl, 'follow', 1, .018))
        c = B.pt(1.02, 1.02, .085); n_ = nrm(B.pt(1.02, 1.02, 1.) - B.pt(1.02, 1.02, 0.)); e2 = np.array([0, 1., 0]); e1 = nrm(np.cross(e2, n_))
        out.append((bow(c, e1, e2, n_, .40, .21, '#D8463C', tails=.24), 'bow', cl, 'rig', 1, 0))
    elif name == 'huchu':
        col = MB()
        for s0, ph0, ra, rb in ((.44, .5, .085, .070), (.60, 2.2, .090, .072)):
            ps = np.linspace(-np.pi, np.pi, 48, endpoint=False)
            path = B.pt(s0 + .035 * np.sin(ps + ph0), ps, .035); ups = nrm(B.pt(s0, ps, 1.) - B.pt(s0, ps, 0.))
            v, f, t, ph = sweep(path, ra, rb, 10, up=ups[0], closed=True); col.add(v, f, np.stack([.12 + .25 * (ph / 6.283), .3 + .4 * t], -1))
        out.append((col, 'scarf', cl, 'follow', 1, 0))
        sv = np.linspace(.62, 1.86, 22); lift = .045 + .095 * np.exp(-((sv - 1.03) / .2) ** 2)
        pts = [B.top(.31 + .02 * math.sin(s_ * 5), s_, l) for s_, l in zip(sv, lift)]
        v, f, t, ph = sweep(pts, .11 * (1 - .12 * np.cos(sv * 9)), .034, 10)
        end = MB().add(v, f, np.stack([.12 + .25 * (ph / 6.283), .3 + .4 * t], -1))
        for k in range(6):       # fringe
            x = .31 - .09 + k * .036; a_ = B.top(x, 1.85, .04); b_ = B.top(x + .004 * (k - 2.5), 1.97, .022)
            v, f, t, ph = sweep(cr3([a_, (a_ + b_) / 2, b_], 3), .017, .014, 6); end.add(v, f, (.25, .3))
        out.append((end, 'scarf_end', cl, 'follow', 1, 0))
    elif name == 'bam':
        c = B.top(0, .50, .075); out.append((bow(c, np.array([1., 0, 0]), np.array([0, 1., 0]), np.array([0, 0, 1.]), .56, .24, '#F2A62A'), 'bow', cl, 'rig', 1, 0))
        t = np.linspace(0, 1, 29); u = np.linspace(-1, 1, 9); Tg, Ug = np.meshgrid(t, u, indexing='ij')          # white chest blaze below the paws
        hw = .19 * np.sin(np.pi * (.16 + .84 * Tg)) ** .8 * (1 + .22 * (P.tri(Tg * 9) - .5) * np.abs(Ug) ** 2)
        out.append((MB().add(B.pt(1.10 + .72 * Tg, Ug * hw, .014).reshape(-1, 3), quads(29, 9), None, hexc('#F7EAD2')), 'chest_tuft', mats['part'], 'follow', 0, 0))
    else:
        ps = np.linspace(-np.pi, np.pi, 48, endpoint=False); path = B.pt(.52 + .025 * np.sin(ps * 2), ps, .03)
        v, f, t, ph = sweep(path, .085, .042, 10, up=(0, 0, 1), closed=True)
        out.append((MB().add(v, f, np.stack([.12 + .25 * (ph / 6.283), .3 + .4 * t], -1)), 'scarf', cl, 'follow', 1, 0))
        c = B.pt(.57, .78, .06); kn = MB(); v, f, _ = blob(c, (.055, .05, .045)); kn.add(v, f, (.25, .5), hexc('#F08276'))
        for ang, L in ((.35, .22), (1.05, .19)):
            dv = np.array([math.sin(ang), math.cos(ang), 0]); pts = [c, c + dv * L * .5 + np.array([0, 0, .015]), c + dv * L - np.array([0, 0, .03])]
            v, f, t, ph = sweep(cr3(pts, 6), .058 * np.sin(np.pi * np.linspace(.12, 1, 13)) ** .7, .020, 8); kn.add(v, f, (.25, .5), hexc('#EE7468'))
        out.append((kn, 'knot', cl, 'rig', 1, 0))
    return out


def plain_tail(base):
    return lambda t, ph: np.broadcast_to(hexc(base), (len(t), 3)).copy()


def band_tail(base, dk, n=3.2):
    return lambda t, ph: P.mix(np.broadcast_to(hexc(base), (len(t), 3)).copy(), hexc(dk), sm(.56, .44, np.abs(((t * n + .25 + .05 * np.sin(ph * 2)) % 1) - .5) * 2))


def var(base, **kw):
    d = dict(CATS[base]); d.update(kw); return d


def ears(base, **kw):
    return [dict(e, **kw) for e in CATS[base]['ears']]


# The seven newer cats (concept/cats/v3). 민트 is a new design; the other six keep the skull, ears and build of the cat they are drawn from
# and change the coat, the markings, the clothes and what they wear on their heads.
# tail: plume = a feathery brush drawn out to a point (how far the fur locks stand off the edge), instead of a plain tube.
for k_, tl_ in (('salgu', dict(tail_r=.19)), ('tori', dict(tail_r=.21, tail=dict(plume=.7), tail_col=tip_tail('#F0923A', '#FCECD2', .70))), ('moka', dict(girth=(1.04, 1.1), tail_r=.13)),
                ('huchu', dict(girth=(1.05, 1.04), tail_r=.12)), ('bam', dict()), ):
    CATS[k_].update(tl_)
CATS['tori']['girth'] = (.97, .95)
CATS.update(
    mint=dict(id=5, shade=(.82, .74, .68), fur='#93C3A2', paw='#FFF5E2', legfur='#FBE8CB', stripe=None, whisk='#8A6470', tail_r=.28, tail=dict(plume=.8), tail_col=plain_tail('#93C3A2'), mouth=-.30, girth=(1.02, 1.04),
        head=dict(rx=.46, rv=.33, rf=.34, ew=.80, cheek=[(.13, -.36, .45)], top=.08, sq=.84, hz=.34, tilt=0,
                  bumps=[(.15, -.20, .04, .10), (0, -.44, .03, .14), (.58, -.42, .035, .22)]),
        eye=dict(x=.40, v=.10, r=.112, roll=-6, lin=-62, lout=62, up=10, lo=30, e=.35, lid=('#8CC5A6', '#8CC5A6'), lashw=.16),
        nose=dict(v=-.10, w=.034, col='#F29A9A'),
        ears=[dict(side=sd, x=.63, v=.62, splay=36, h=.17, w=.15, pw=.70, lean=.03, tz=.6, back='#93C3A2', inner='#F7E4CC', tuft='#FFF6E8') for sd in (-1, 1)],
        tufts=[(.97, -.02, 2, .06, .07), (.985, -.20, -10, .07, .075), (.95, -.38, -22, .075, .075), (.86, -.55, -38, .07, .07), (.70, -.70, -55, .06, .065)],
        whiskers=[(.42, -.22, 6, .20), (.42, -.31, -8, .20)], body=dict()),
    sora=var('huchu', id=6, shade=(.84, .88, .97), fur='#93CDEF', paw='#FFFDF6', stripe=None, tail_r=.10, tail_col=plain_tail('#93CDEF'), mouth=-.42, girth=(1.05, 1.04),
        nose=dict(v=-.22, w=.042, col='#F79AA2'), ears=ears('huchu', back='#4666B8')),
    jadu=var('salgu', id=7, shade=(.80, .66, .84), fur='#8E4E9C', paw='#FBF1F0', stripe=None, whisk='#F3E0F0', tail_r=.27, tail=dict(plume=.7), tail_col=tip_tail('#8E4E9C', '#FBF1F0', .74), mouth=-.40, girth=(1., 1.),
        nose=dict(v=-.24, w=.044, col='#F08CA0'), ears=ears('salgu', back='#8E4E9C', inner='#F4A0AC', tuft='#C98AD6')),
    rosie=var('moka', id=8, shade=(.88, .68, .72), fur='#EE98AA', paw='#FBEAD2', whisk='#C46A80', tail_r=.17, tail=dict(plume=1), tail_col=tip_tail('#EE98AA', '#C4506E', .62), mouth=-.17, girth=(1.04, 1.1),
        nose=dict(v=-.02, w=.036, col='#F08A96'), ears=ears('moka', back='#EE98AA', tipc='#C4506E', inner='#F7A0A0', tuft='#FBD0D0', h=.24, w=.20)),
    gyeoja=var('bam', id=9, shade=(.86, .68, .50), fur='#EDB840', paw='#FFF8EA', whisk='#8A5A2A', tail_r=.24, tail=dict(plume=.7), tail_col=tip_tail('#EDB840', '#FFF8EA', .70), mouth=-.33, girth=(1., 1.),
        nose=dict(v=-.15, w=.044, col='#F08C8C'), ears=ears('bam', back='#EDB840', tipc='#B87A1E', inner='#F4A4A0', tuft='#FFE9B0')),
    dari=var('tori', id=10, shade=(.72, .72, .90), fur='#3F5FC4', paw='#E9F0FC', whisk='#DCE8FB', tail_r=.27, tail=dict(plume=.7), tail_col=band_tail('#3F5FC4', '#2C2F80'), mouth=-.47, girth=(.97, .95),
        nose=dict(v=-.31, w=.030, col='#F08CA0'),
        ears=[dict(CATS['tori']['ears'][0], back='#3F5FC4', inner='#F4A0B0', tuft='#F4F8FF'), dict(CATS['tori']['ears'][1], back='#2C2F80', inner='#B890C8', tuft='#F4F8FF')]),
)
CATS['kongi'] = var('mint', id=11, shade=(.80, .78, .60), fur='#6E9A3C', paw='#EEF4B4', legfur='#E8F0A4', whisk='#5E6A30', tail_col=plain_tail('#6E9A3C'),
    nose=dict(v=-.10, w=.034, col='#E89090'), ears=ears('mint', back='#6E9A3C', inner='#F3EBC8', tuft='#F8F4D8'))


CLOTH = dict(salgu=('#2F7F7A', '#3E948C', '#8FD0C4'), moka=('#D2443A', '#F8E6C6', '#A8322E'), huchu=('#B77CD8', '#C593E2', '#D9B6EE'),
             bam=('#F2A62A', '#F6B94A', '#D98A1C'), tori=('#EE7468', '#F28C80', '#F8B4A8'))


def save_img(name, rgb):
    h, w, _ = rgb.shape; img = bpy.data.images.new(name, w, h, alpha=False)
    img.pixels.foreach_set(np.concatenate([rgb, np.ones((h, w, 1))], -1).astype(np.float32).ravel())
    img.filepath_raw = os.path.join(TEX, name + '.png'); img.file_format = 'PNG'; img.save(); return img


def material(name, img=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; p = nt.nodes['Principled BSDF']; p.inputs['Roughness'].default_value = .9
    if img: n = nt.nodes.new('ShaderNodeTexImage'); n.image = img
    else: n = nt.nodes.new('ShaderNodeVertexColor'); n.layer_name = 'Col'
    nt.links.new(n.outputs['Color'], p.inputs['Base Color']); return m


def textures(name, sp, H):
    n = 1024; q = np.linspace(-1, 1, n); QX, QY = np.meshgrid(q, q); r = np.minimum(np.hypot(QX, QY), 1); ph = np.arctan2(QY, QX)
    th = np.where(r < .8, r / .8 * 1.9, 1.9 + (r - .8) / .2 * (np.pi - 1.9))
    d = np.stack([np.sin(th) * np.cos(ph), np.sin(th) * np.sin(ph), np.cos(th)], -1); _, X, V = H.base(d)
    pol = P.fbm(256, 720, 5, 90, sp['id'] * 7 + 1, 3, tx=True)
    st = pol[(r * 255).astype(int), ((ph + np.pi) / (2 * np.pi) * 719).astype(int)]
    e = sp['eye']; E = dict(x=e['x'], v=e['v'], rx=e['r'] / sp['head']['rx'], rv=e['r'] / sp['head']['rv'], lid=[hexc(c) for c in e['lid']])
    head = save_img(name + '_head', P.head_tex(name, X, V, sm(-.2, .2, d[..., 2]), st, P.fbm(n, n, 5, 5, sp['id'] + 40), E))
    Wt, Hb = 320, 640; S, A = np.meshgrid(np.linspace(0, STOT, int(Wt * STOT)), np.linspace(-np.pi, np.pi, Hb))
    tile = lambda a: np.tile(a, (1, 4))[:, :S.shape[1]]
    body = save_img(name + '_body', P.body_tex(name, S, A, tile(P.fbm(Hb, Wt, 70, 3, sp['id'] + 80, 3, tx=True)), tile(P.fbm(Hb, Wt, 6, 2, sp['id'] + 90, 3, tx=True))))
    return head, body, save_img(name + '_eye', P.eye_tex(name)), save_img(name + '_cloth', P.cloth_tex(*CLOTH[name]))


def build_cat(name):
    sp = CATS[name]; hs = sp['head']; H = Head(hs); B = Body(**sp['body']); objs = []
    ih, ib, ie, ic = textures(name, sp, H)
    mats = {k: material(f'{k}_{name}', im) for k, im in (('fur', ih), ('furb', ib), ('eye', ie), ('cloth', ic), ('part', None), ('skin', None), ('gold', None), ('ink', None))}
    tl = math.radians(hs['tilt']); ct, st_ = math.cos(tl), math.sin(tl)
    Rm = np.array([[1, 0, 0], [0, ct, st_], [0, -st_, ct]]); off = np.array([0, 0, hs['hz']])       # row-vector rotation about X

    def hx(mb): mb.v = [v @ Rm + off for v in mb.v]; return mb
    to3 = lambda v: [float(v[0]), float(v[2]), float(-v[1])]                                     # Blender -> three.js axes
    objs.append(hx(build_head(H, sp)).obj('head', mats['fur'], grp='head', ol=1))
    for e in sp['ears']: objs.append(hx(build_ear(H, e)).obj('ear_' + 'LR'[e['side'] > 0], mats['part'], grp='head', ol=1))
    for side in (-1, 1):
        eye, lids, C, a = build_eye(H, sp, side); tag = 'LR'[side > 0]; C = C @ Rm + off; a = a @ Rm
        objs.append(hx(eye).obj('eye_' + tag, mats['eye'], grp='head', c=to3(C)))
        for lid, nm in zip(lids, ('lid_up_', 'lid_lo_')): objs.append(hx(lid).obj(nm + tag, mats['part'], grp='head', c=to3(C), ax=to3(a * side)))
    objs.append(hx(build_nose(H, sp)).obj('nose', mats['skin'], grp='head'))
    objs.append(hx(build_whiskers(H, sp)).obj('whiskers', mats['ink'], grp='head'))
    if 'glasses' in sp: objs.append(hx(build_glasses(H, sp)).obj('glasses', mats['gold'], grp='head'))
    objs.append(B.mesh().obj('jelly_body', mats['furb'], canon=True, grp='body', ol=1, shade=list(sp['shade'])))
    for k, tag in ((-1, 'L'), (1, 'R')):
        if B.back_up:      # lying on the belly: mitts peek out beside the neck
            pts = [B.top(k * .30, .78, -.06), B.top(k * .37, .64, .0), B.top(k * .36, .50, .035), B.top(k * .33, .40, .02)]
            rad = [(.07, .06), (.075, .06), (.085, .062), (.08, .055)]; split = .35
        else:              # lying on the back: forearms folded over the chest
            pts = [np.array([k * .40, .70, .30]), np.array([k * .44, .87, .40]), B.top(k * .36, 1.00, .04), B.top(k * .21, 1.06, .055), B.top(k * .135, 1.19, .05)]
            rad = [(.085, .085), (.095, .09), (.095, .085), (.10, .08), (.128, .086)]; split = .66
        objs.append(limb(pts, rad, sp['fur'], sp['paw'], split, sp['stripe']).obj('paw_' + tag, mats['part'], canon=True, grp='rig', ol=1))
        if not B.back_up:
            c = B.top(k * .185, 2.80, .03); v, f, d = blob(c, (.105, .155, .075), nr=9, ns=14); hp = MB().add(v, f, None, hexc(sp['paw']) * (1 - .10 * (d[:, 1:2] < -.3)))
            for j in (-1, 1):
                t0 = c + np.array([j * .036, .10, .052]); v, f, _, _ = sweep([t0, t0 + [0, .03, -.006], t0 + [0, .05, -.03]], [.0042, .0042, .0025], segs=5); hp.add(v, f, None, hexc('#C99A8C'))
            objs.append(hp.obj('back_paw_' + tag, mats['part'], canon=True, grp='rig', ol=1))
    objs.append(build_tail(B, sp).obj('tail', mats['part'], canon=True, grp='body', ol=1))
    for mb, nm, mat, grp, ol, th in clothes(name, B, mats):
        o = mb.obj(nm, mat, canon=True, grp=grp, ol=ol); objs.append(o)
        if th:
            md = o.modifiers.new('thick', 'SOLIDIFY'); md.thickness = th; md.offset = 1
            bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier=md.name)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, 'assets', f"cat-{sp['id']}.glb"), export_format='GLB', use_selection=True, export_yup=True,
                              export_extras=True, export_vertex_color='MATERIAL', export_apply=False, export_animations=False)
    return objs, mats


# ---------------------------------------------------------------- review look (matches the game's toon shader)
def toonify(m, kind, tint=(.80, .60, .50)):
    nt = m.node_tree; p = nt.nodes['Principled BSDF']; src = p.inputs['Base Color'].links[0].from_socket
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); N = nt.nodes.new; L = nt.links.new
    dif = N('ShaderNodeBsdfDiffuse'); s2r = N('ShaderNodeShaderToRGB'); ramp = N('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = .16; ramp.color_ramp.elements[1].position = .50
    L(dif.outputs[0], s2r.inputs[0]); L(s2r.outputs[0], ramp.inputs[0])
    mul = N('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1
    L(src, mul.inputs[6]); mul.inputs[7].default_value = (*tint, 1) if kind != 'cloth' else (.66, .52, .58, 1)   # warm shadow tint (linear)
    mx = N('ShaderNodeMix'); mx.data_type = 'RGBA'; L(ramp.outputs[0], mx.inputs[0]); L(mul.outputs[2], mx.inputs[6]); L(src, mx.inputs[7])
    col = mx.outputs[2]
    if kind in ('eye', 'skin', 'gold'):
        gl = N('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = .18; g2 = N('ShaderNodeShaderToRGB'); gr = N('ShaderNodeValToRGB')
        gr.color_ramp.elements[0].position = .55; gr.color_ramp.elements[1].position = .8
        ad = N('ShaderNodeMix'); ad.data_type = 'RGBA'; ad.blend_type = 'ADD'; ad.inputs[0].default_value = .7
        L(gl.outputs[0], g2.inputs[0]); L(g2.outputs[0], gr.inputs[0]); L(col, ad.inputs[6]); L(gr.outputs[0], ad.inputs[7]); col = ad.outputs[2]
    em = N('ShaderNodeEmission'); L(col, em.inputs[0]); L(em.outputs[0], out.inputs[0])


def load_px(path):
    img = bpy.data.images.load(path); w, h = img.size; a = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(a); bpy.data.images.remove(img)
    return a.reshape(h, w, 4)[::-1, :, :3]


def sheet(paths, out, Hh=640):
    row = []
    for p in paths:
        a = load_px(p); h, w = a.shape[:2]; W = int(w * Hh / h)
        row.append(a[(np.arange(Hh) * h / Hh).astype(int)][:, (np.arange(W) * w / W).astype(int)])
    a = np.concatenate(row, 1)[::-1]; h, w = a.shape[:2]; img = bpy.data.images.new('sheet', w, h)
    img.pixels.foreach_set(np.concatenate([a, np.ones((h, w, 1), np.float32)], -1).ravel()); img.filepath_raw = out; img.file_format = 'PNG'; img.save(); bpy.data.images.remove(img)


def main(names):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    olm = bpy.data.materials.new('outline'); olm.use_nodes = True; nt = olm.node_tree; nt.nodes.clear()
    em = nt.nodes.new('ShaderNodeEmission'); em.inputs[0].default_value = (*P.lin(hexc(INK)), 1); o_ = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(em.outputs[0], o_.inputs[0]); olm.use_backface_culling = True
    cats = {}
    for name in names:
        objs, mats = build_cat(name); i = CATS[name]['id']
        for k, m in mats.items(): toonify(m, k, CATS[name]['shade'])
        root = bpy.data.objects.new(name, None); sc.collection.objects.link(root); root.location.x = i * 3
        for o in objs:
            o.parent = root
            if o.get('ol'):
                o.data.materials.append(olm); md = o.modifiers.new('outline', 'SOLIDIFY'); md.thickness = .016; md.offset = 1
                md.use_flip_normals = True; md.use_rim = False; md.material_offset = 1
        cats[name] = (root, objs)
    fm = material('paper'); fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*P.lin(hexc('#F6EBD3')), 1)
    n = fm.node_tree.nodes.new('ShaderNodeRGB'); n.outputs[0].default_value = (*P.lin(hexc('#F6EBD3')), 1)
    fm.node_tree.links.new(n.outputs[0], fm.node_tree.nodes['Principled BSDF'].inputs['Base Color']); toonify(fm, 'fur')
    bpy.ops.mesh.primitive_plane_add(size=60, location=(6, 0, -.002)); bpy.context.object.data.materials.append(fm)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sc.collection.objects.link(sun); sun.data.energy = 3.2; sun.data.angle = .12
    sun.rotation_euler = Vector((6, -4, -12)).to_track_quat('-Z', 'Y').to_euler()
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.02, .02, .02, 1)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); cam.data.type = 'ORTHO'; sc.camera = cam
    sc.render.engine = 'BLENDER_EEVEE'; sc.view_settings.view_transform = 'Standard'; sc.render.film_transparent = False
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'blender', 'cats.blend'))
    Y, Zn = (0, 1, 0), (0, 0, -1)
    views = dict(front=((0, 0, 1), 1.7, (0, .02, .35), (720, 720), Y), crown=((0, .82, .57), 1.7, (0, .02, .35), (720, 720), Zn),
                 q3=((.55, -.45, .70), 1.7, (0, 0, .35), (720, 720), Y), side=((1, 0, .12), 1.7, (0, 0, .35), (720, 720), Y),
                 body=((0, 0, 1), 4.3, (0, -1.5, .3), (360, 1120), Y), bodyq=((.55, -.35, .76), 4.6, (0, -1.5, .3), (420, 1120), Y))
    for name, (root, objs) in cats.items():
        for other, (r2, o2) in cats.items():
            for o in o2: o.hide_render = other != name
        shots = {}
        for vn, (dv, scale, tgt, res, uph) in views.items():
            t = Vector(tgt) + root.location; dvv = Vector(dv).normalized(); f_ = -dvv; r_ = f_.cross(Vector(uph)).normalized(); u_ = r_.cross(f_)
            cam.matrix_world = Matrix.Translation(t + dvv * 8) @ Matrix((r_, u_, -f_)).transposed().to_4x4(); cam.data.ortho_scale = scale
            sc.render.resolution_x, sc.render.resolution_y = res; sc.render.filepath = os.path.join(REVIEW, f'_{name}_{vn}.png')
            bpy.ops.render.render(write_still=True); shots[vn] = sc.render.filepath
        ref = os.path.join(ROOT, 'concept', 'cats', name)
        sheet([os.path.join(ref, 'face.png'), shots['front'], shots['crown']], os.path.join(REVIEW, f'{name}_head.png'), 720)
        sheet([shots['q3'], shots['side']], os.path.join(REVIEW, f'{name}_head2.png'), 720)
        sheet([os.path.join(ref, 'body.png'), shots['body'], shots['bodyq']], os.path.join(REVIEW, f'{name}_body.png'), 900)
        for p_ in shots.values(): os.remove(p_)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    main(args or ['salgu', 'moka', 'huchu', 'bam', 'tori'])      # this older, detailed build knows only the first five; the game's cats come from build_soft.py
