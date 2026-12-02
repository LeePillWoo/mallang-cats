"""말랑한 오후 — soft top-down cats (simple chunky shapes, flat colours).

  blender --background --factory-startup --python scripts/build_soft.py [-- names...]

Writes assets/cat-N.glb and blender/cats.blend. The head sculpt comes from build_cats.py; everything
else here is authored *parametrically* so the game can lay the cat down in any pose without tearing:

  body / clothes   vertex attribute _param = (u, psi, off): position along the spine, angle around
                   the body (0 = belly) and height above the skin. cats.js rebuilds positions from it.
  tail             _param = (t, phi, radius) along a curve the game animates.
  legs, head, prop rigid pieces the game places and rotates.
"""
import bpy, sys, os, math
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import paint as P
from paint import hexc, sm
from build_cats import MB, quads, cr3, sweep, blob, Head, build_head, build_ear, build_nose, build_whiskers, build_glasses, limb, uv_r, save_img, material, CATS, ROOT

LC, Y0 = 2.2, .40          # canonical body length in cells, and where the neck starts behind the head centre
MOUTH = dict(salgu=-.40, moka=-.17, huchu=-.62, bam=-.33, tori=-.47)
GIRTH = dict(salgu=(1., 1.), moka=(1.04, 1.1), huchu=(.97, .98), bam=(1., 1.), tori=(.97, .95))


class PB(MB):
    """Mesh builder that also carries the per-vertex _param attribute."""
    def __init__(s): super().__init__(); s.p = []

    def add(s, v, f, uv=None, c=None, p=None):
        k = len(np.asarray(v, float).reshape(-1, 3)); super().add(v, f, uv, c)
        s.p.append(np.zeros((k, 3)) if p is None else np.asarray(p, float).reshape(-1, 3)); return s

    def obj(s, name, mat, **props):
        o = super().obj(name, mat, **props); a = o.data.attributes.new('_param', 'FLOAT_VECTOR', 'POINT')
        a.data.foreach_set('vector', np.concatenate(s.p).ravel()); return o


class Soft:
    """Body cross-sections along the spine. u = 0 neck .. 1 rump, psi = 0 belly. Keep sec() in sync with cats.js."""
    N = 65

    def __init__(s, ga, gh):
        K = np.array([(0, .40, .40), (.12, .42, .42), (.22, .435, .44), (.50, .405, .42), (.76, .44, .46), (.90, .43, .44), (1., .40, .40)])
        u = np.linspace(0, 1, s.N); a = np.interp(u, K[:, 0], K[:, 1]); h = np.interp(u, K[:, 0], K[:, 2])
        for q in (a, h): q[1:-1] = (q[:-2] + 2 * q[1:-1] + q[2:]) / 4
        cap = np.sqrt(1 - np.clip((u - .84) / .16, 0, 1) ** 2)                          # round rump: the game gives this stretch a fixed length
        capf = .55 + .45 * np.sqrt(1 - (1 - np.clip(u / .12, 0, 1)) ** 2)                # and round shoulders tucking under the chin
        s.u = u; s.a = a * ga * cap * capf; hf = h * gh * (.75 + .25 * capf); s.h = hf * (.4 + .6 * cap); s.lift = (hf - s.h) * .35

    def sec(s, u, psi, off=0.):
        u, psi, off = np.broadcast_arrays(np.asarray(u, float), np.asarray(psi, float), np.asarray(off, float))
        a = np.interp(u, s.u, s.a); h = np.interp(u, s.u, s.h); lift = np.interp(u, s.u, s.lift); sn, cs = np.sin(psi), np.cos(psi)
        lx = a * np.sign(sn) * np.abs(sn) ** .88
        ly = np.where(cs >= 0, h * (.42 + .58 * np.abs(cs) ** .92), h * .42 * (1 - np.abs(cs) ** .45))
        nx = lx / (a * a + 1e-4); ny = (ly - .42 * h) / ((.58 * h) ** 2 + 1e-4); nl = np.hypot(nx, ny) + 1e-9
        return lx + nx / nl * off, ly + lift + ny / nl * off

    def pos(s, Pm, cells=False):          # params -> canonical Blender xyz (belly up, spine along -Y); only used to view the .blend
        u = Pm[:, 0] / LC if cells else Pm[:, 0]; x, y = s.sec(u, Pm[:, 1], Pm[:, 2]); return np.stack([x, -(Y0 + u * LC), y], -1)


def build_body(B):
    us = np.concatenate([np.linspace(0, .84, 30), .84 + .16 * np.sin(np.linspace(0, np.pi / 2, 10))[1:] * .997]); ps = np.linspace(-np.pi, np.pi, 33)
    U, PS = np.meshgrid(us, ps, indexing='ij'); Pm = np.stack([U.ravel(), PS.ravel(), np.zeros(U.size)], -1); n = len(Pm)
    uv = np.stack([U.ravel() * LC / 2, (PS.ravel() + np.pi) / (2 * np.pi)], -1)
    Pm = np.vstack([Pm, [0, 0, -.15], [1, 0, 0]]); uv = np.vstack([uv, [0, .5], [LC / 2, .5]]); last = (len(us) - 1) * 33
    F = quads(len(us), 33) + [(n, j + 1, j) for j in range(32)] + [(n + 1, last + j, last + j + 1) for j in range(32)]
    return PB().add(B.pos(Pm), F, uv, None, Pm)


def build_leg(sp, hind):
    """Short chubby leg along +X from its shoulder/hip, toe creases on top, pink pads underneath."""
    L = .40 if hind else .36
    rad = [(.215, .15), (.155, .125), (.175, .125)] if hind else [(.135, .115), (.13, .11), (.165, .12)]
    mb = limb([np.array([-.10, 0, 0.]), np.array([.14, 0, 0.]), np.array([L, 0, -.005])], rad, sp['fur'], sp['paw'], .52, sp['stripe'], segs=16, start=.3)
    for x, y, r in ((L - .085, 0, .062), (L + .0, -.068, .03), (L + .03, 0, .032), (L + .0, .068, .03)):
        v, f, _ = blob((x, y, -.108), (r, r * .9, .02), nr=5, ns=8); mb.add(v, f, None, hexc('#F2A0A4'))
    return mb


def build_tail(sp):
    K, M = 20, 10; T, PH = np.meshgrid(np.linspace(0, 1, K), np.linspace(0, 2 * np.pi, M, endpoint=False), indexing='ij')
    r = sp['tail_r'] * (1 - .3 * T) * np.sqrt(np.clip(1 - sm(.85, 1., T) ** 2, .03, 1))
    Pm = np.stack([T.ravel(), PH.ravel(), r.ravel()], -1); n = len(Pm)
    V = np.stack([r.ravel() * np.cos(PH.ravel()), -(Y0 + LC + T.ravel() * .9), .12 + r.ravel() * np.sin(PH.ravel())], -1)
    V = np.vstack([V, [0, -(Y0 + LC), .12], [0, -(Y0 + LC + .9), .12]]); Pm = np.vstack([Pm, [0, 0, 0], [1, 0, 0]])
    F = quads(K, M, True) + [(n, j, (j + 1) % M) for j in range(M)] + [(n + 1, (K - 1) * M + (j + 1) % M, (K - 1) * M + j) for j in range(M)]
    return PB().add(V, F, None, sp['tail_col'](Pm[:, 0], Pm[:, 1]), Pm)


class Wear:
    """Clothes described on the body surface: s in cells from the neck, psi around, off above the skin."""
    def __init__(s, B, cells=True): s.B = B; s.mb = PB(); s.cells = cells

    def _add(s, Pm, F, col): s.mb.add(s.B.pos(Pm, s.cells), F, None, col, Pm)

    def grid(s, S, PSI, off, th, col):                    # a slab of cloth with real thickness
        S, PSI = np.broadcast_arrays(S, PSI); nt, npn = S.shape; N = S.size
        e = np.maximum(np.abs(np.linspace(-1, 1, nt))[:, None], np.abs(np.linspace(-1, 1, npn))[None, :]) ** 3         # padded cloth: thick in the middle, rolling off to the hem
        top = off + th * (.25 + .75 * np.sqrt(1 - e * e)).ravel()
        Pm = np.concatenate([np.stack([S.ravel(), PSI.ravel(), o], -1) for o in (top, np.full(N, off))])
        bd = [j for j in range(npn)] + [i * npn + npn - 1 for i in range(1, nt)] + [(nt - 1) * npn + j for j in range(npn - 2, -1, -1)] + [i * npn for i in range(nt - 2, 0, -1)]
        F = quads(nt, npn) + [tuple(i + N for i in q) for q in quads(nt, npn)] + [(bd[k], bd[(k + 1) % len(bd)], bd[(k + 1) % len(bd)] + N, bd[k] + N) for k in range(len(bd))]
        s._add(Pm, F, col)

    def ring(s, s0, ra, rb, off, col, wob=0., ph=0., n=40, m=10):      # a fat band all the way round
        PS, TH = np.meshgrid(np.linspace(-np.pi, np.pi, n, endpoint=False), np.linspace(0, 2 * np.pi, m, endpoint=False), indexing='ij')
        Pm = np.stack([(s0 + wob * np.sin(PS + ph) + ra * np.cos(TH)).ravel(), PS.ravel(), (off + rb + rb * np.sin(TH)).ravel()], -1)
        s._add(Pm, [tuple(i % (n * m) for i in q) for q in quads(n + 1, m, True)], col)

    def ball(s, s0, psi0, off0, r, col, sq=(1, 1, 1)):                # a puffy lump (bow lobe, knot, button)
        _, F, d = blob((0, 0, 0), (1, 1, 1), nr=7, ns=10)
        s._add(np.stack([s0 + d[:, 1] * r * sq[1], psi0 + d[:, 0] * r * sq[0] / .4, off0 + r * sq[2] * (1 + d[:, 2])], -1), F, col)


def wear(name, B):
    W = Wear(B); h = hexc; tuft = wrap = None
    if name == 'salgu':        # vest, open in a V over the chest, two gold buttons
        t = np.linspace(0, 1, 9)[:, None]; j = np.linspace(0, 1, 41)[None, :]; gap = .10 + .55 * (1 - t) ** 1.6
        W.grid(.12 + .66 * t + 0 * j, gap + (2 * np.pi - 2 * gap) * j, .012, .05, h('#2F8A84'))
        for k in (-1, 1):
            tt = np.linspace(0, 1, 6)[:, None]; w = np.linspace(0, 1, 3)[None, :]
            W.grid(.13 + .40 * tt + 0 * w, k * (.13 + .55 * (1 - tt) ** 1.6 + w * .20 * np.sin(np.pi * tt * .9 + .2)), .05, .03, h('#49A69C'))
        for sv in (.50, .66): W.ball(sv, .27, .045, .045, h('#F6C23A'), (1, 1, .6))
    elif name == 'moka':       # apron: neck strap, bib with a pocket, waist tie with the bow at the back
        W.ring(.07, .035, .018, .010, h('#D2443A')); W.ring(.56, .04, .016, .010, h('#D2443A'))
        t = np.linspace(0, 1, 10)[:, None]; u = np.linspace(-1, 1, 15)[None, :]
        W.grid(.10 + .95 * t + 0 * u, u * (.50 + .45 * sm(0, .3, t)) * np.sqrt(1 - .6 * sm(.7, 1, t) ** 2), .012, .06, h('#D2443A'))
        t = np.linspace(0, 1, 6)[:, None]; u = np.linspace(-1, 1, 9)[None, :]
        W.grid(.50 + .36 * t + 0 * u, u * .48 * np.sqrt(1 - .55 * sm(.5, 1, t) ** 2), .06, .03, h('#F8E6C6'))
        for k in (-1, 1): W.ball(.56, np.pi + k * .42, .03, .10, h('#D2443A'), (1.2, .75, .55))
        W.ball(.56, np.pi, .04, .05, h('#B8362E'))
    elif name == 'huchu':      # scarf wound twice, one thick end hanging down the side with tassels
        W.ring(.04, .10, .085, .02, h('#B77CD8'), .03, .5); W.ring(.22, .11, .09, .02, h('#A96BCB'), .03, 2.2)
        t = np.linspace(0, 1, 10)[:, None]; u = np.linspace(-1, 1, 7)[None, :]
        W.grid(.24 + .46 * t + 0 * u, 1.05 + u * .30 * (1 - .12 * np.cos(t * 9)), .03, .07, h('#B77CD8'))
        for k in range(4): W.ball(.74, 1.05 + (k - 1.5) * .17, .04, .05, h('#E2C4F2'), (1, 1.5, .8))
        # her blanket, tucked over the tummy (body-relative, so it sits there in every pose)
        t = np.linspace(0, 1, 13)[:, None]; u = np.linspace(-1, 1, 25)[None, :]; tw = Wear(B, False)
        S_ = .40 + .50 * t + .012 * np.cos(u * 9); PS_ = u * (1.72 + .06 * np.sin(t * 11))
        chk = ((np.floor(t * 4.999) + np.floor((u + 1) * 2.999)) % 2).ravel()
        col = np.where(chk[:, None] > 0, h('#CDB7E8'), h('#F6EEFA')); tw.grid(S_, PS_, .025, .05, np.concatenate([col, col])); wrap = tw.mb
    elif name == 'bam':        # bow tie on a collar, white chest blaze
        W.ring(.05, .03, .02, .008, h('#F2A62A'))
        for k in (-1, 1): W.ball(.07, k * .50, .03, .115, h('#F2A62A'), (1.25, .78, .5))
        W.ball(.07, 0, .045, .05, h('#D98A1C'))
        t = np.linspace(0, 1, 12)[:, None]; u = np.linspace(-1, 1, 9)[None, :]; tw = Wear(B)
        tw.grid(.0 + .88 * t + 0 * u, u * .46 * np.sin(np.pi * (.30 + .70 * t)) ** .8, .006, .012, h('#F7EAD2')); tuft = tw.mb
    else:                      # neckerchief with a side knot and two leaf ends
        W.ring(.06, .075, .036, .012, h('#EE7468'), .02, 0)
        W.ball(.10, .95, .04, .055, h('#F08276')); W.ball(.27, .85, .03, .075, h('#EE7468'), (.6, 1.9, .45)); W.ball(.22, 1.32, .03, .07, h('#EE7468'), (.6, 1.7, .45))
    return W.mb, tuft, wrap


def box(c, hs, roll=0.):
    s_ = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float) * hs; cr, sr = math.cos(roll), math.sin(roll)
    s_ = np.stack([s_[:, 0] * cr - s_[:, 2] * sr, s_[:, 1], s_[:, 0] * sr + s_[:, 2] * cr], -1)
    return s_ + np.asarray(c), [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]


def build_prop(name):
    """Each cat's own plaything, same chunky flat style. Origin on the floor under its centre."""
    mb = MB(); h = hexc
    if name == 'salgu':        # ball of yarn with a loose end
        v, f, _ = blob((0, 0, .17), (.17, .17, .17), nr=10, ns=16); mb.add(v, f, None, h('#6FB3D9'))
        ang = np.linspace(0, 2 * np.pi, 24, endpoint=False); ring = np.stack([np.cos(ang), np.sin(ang), 0 * ang], -1) * .173
        for az, tl in ((0, .3), (1.0, -.5), (2.1, .8), (.5, 1.2)):
            ct, st = math.cos(tl), math.sin(tl); r = np.stack([ring[:, 0], ring[:, 1] * ct, ring[:, 1] * st], -1); ca, sa = math.cos(az), math.sin(az)
            r = np.stack([r[:, 0] * ca - r[:, 1] * sa, r[:, 0] * sa + r[:, 1] * ca, r[:, 2] + .17], -1)
            v, f, _, _ = sweep(r, .012, segs=5, closed=True); mb.add(v, f, None, h('#4E93BD'))
        v, f, _, _ = sweep(cr3([(.12, -.08, .05), (.26, -.14, .02), (.34, -.04, .02), (.44, -.12, .02)], 6), .013, segs=5); mb.add(v, f, None, h('#6FB3D9'))
    elif name == 'moka':       # a little round loaf
        v, f, d = blob((0, 0, .11), (.22, .155, .11), nr=10, ns=16); mb.add(v, f, None, np.where(d[:, 2:3] > .35, h('#F2C57C'), h('#DFA256')))
        for x in (-.09, 0, .09):
            v, f, _, _ = sweep([(x - .02, -.07, .205), (x, 0, .222), (x + .02, .07, .205)], .012, segs=5); mb.add(v, f, None, h('#B9783A'))
    elif name == 'huchu':      # a small checked blanket
        v, f, d = blob((0, 0, 0), (1, 1, 1), nr=10, ns=24); q = np.sign(d) * np.abs(d) ** .55
        v = np.stack([q[:, 0] * .30, q[:, 1] * .23, .05 + q[:, 2] * .045 + .014 * np.sin(q[:, 0] * 9) * np.cos(q[:, 1] * 7)], -1)
        chk = (np.floor(v[:, 0] / .12) + np.floor(v[:, 1] / .12)) % 2
        mb.add(v, f, None, np.where(chk[:, None] > 0, h('#CDB7E8'), h('#F4EAF8')))
    elif name == 'bam':        # an open book
        def pad(cx, rx, ry, rz, z0, k, col):                      # one soft, thick leaf of a cloth picture book, sagging open
            v, f, d = blob((0, 0, 0), (1, 1, 1), nr=8, ns=18); q = np.sign(d) * np.abs(d) ** .6; x = k * cx + q[:, 0] * rx
            mb.add(np.stack([x, q[:, 1] * ry, z0 + q[:, 2] * rz + .22 * np.abs(x)], -1), f, None, col)
        for k in (-1, 1):
            pad(.135, .15, .19, .028, .03, k, h('#8E3B46')); pad(.125, .125, .168, .034, .062, k, h('#FBF1DC'))
            for y in (.09, .03, -.03):
                v, f, _, _ = sweep([(k * .05, y, .108), (k * .21, y, .144)], .008, segs=5); mb.add(v, f, None, h('#B9A58C'))
    else:                      # feather wand with a bell
        v, f, _, _ = sweep([(-.26, 0, .03), (-.05, .01, .03), (.10, 0, .035)], .016, segs=6); mb.add(v, f, None, h('#B07A4A'))
        v, f, d = blob((.27, 0, .045), (.18, .075, .022), nr=8, ns=14); mb.add(v, f, None, np.where(d[:, 0:1] > .3, h('#3E9C8E'), h('#63C2B0')))
        v, f, _, _ = sweep([(.10, 0, .05), (.27, 0, .07), (.44, 0, .05)], .008, segs=4); mb.add(v, f, None, h('#F4F0E0'))
        v, f, _ = blob((.09, 0, .045), (.04, .04, .04)); mb.add(v, f, None, h('#F6C23A'))
    return mb


def anchor(H, X, V):
    """Where a face point sits in the head texture, plus the local map from head-plane cells to UV (for the game's drawn face)."""
    def uvb(X, V):
        d = H.dir_of(X, V); th = math.acos(float(np.clip(d[2], -1, 1))); ph = math.atan2(d[1], d[0]); r = float(uv_r(np.array(th)))
        return np.array([.5 + .5 * r * math.cos(ph), .5 + .5 * r * math.sin(ph)])
    e = 1e-3; p = uvb(X, V); ux = (uvb(X + e, V) - p) / (e * H.sp['rx']); uy = (uvb(X, V + e) - p) / (e * H.sp['rv'])
    return [float(x) for x in (*p, *ux, *uy)]


def build_cat(name):
    sp = CATS[name]; hs = sp['head']; H = Head(hs); B = Soft(*GIRTH[name]); e = sp['eye']
    n = 1024; q = np.linspace(-1, 1, n); QX, QY = np.meshgrid(q, q); r = np.minimum(np.hypot(QX, QY), 1); ph = np.arctan2(QY, QX)
    th = np.where(r < .8, r / .8 * 1.9, 1.9 + (r - .8) / .2 * (np.pi - 1.9)); d = np.stack([np.sin(th) * np.cos(ph), np.sin(th) * np.sin(ph), np.cos(th)], -1)
    _, X, V = H.base(d); E = dict(x=e['x'], v=e['v'], rx=e['r'] / hs['rx'], rv=e['r'] / hs['rv'], lid=[hexc(c) for c in e['lid']])
    ih = save_img(name + '_head', P.head_tex(name, X, V, sm(-.2, .2, d[..., 2]), None, P.fbm(n, n, 5, 5, sp['id'] + 40), E))
    ib = save_img(name + '_tile', P.body_tile(name))
    mats = {k: material(f'{k}_{name}', im) for k, im in (('fur', ih), ('furb', ib), ('part', None), ('cloth', None), ('skin', None), ('gold', None), ('ink', None))}
    to3 = lambda v: [float(v[0]), float(v[2]), float(-v[1])]                                     # Blender -> three.js axes
    objs = [build_head(H, sp).obj('head', mats['fur'], grp='head', ol=1, hz=hs['hz'], er=e['r'], eyeL=anchor(H, -e['x'], e['v']), eyeR=anchor(H, e['x'], e['v']), mouth=anchor(H, 0, MOUTH[name]))]
    for ed in sp['ears']: objs.append(build_ear(H, ed).obj('ear_' + 'LR'[ed['side'] > 0], mats['part'], grp='head', ol=1, piv=to3(H.at(ed['side'] * ed['x'], ed['v'])[0])))
    objs.append(build_nose(H, sp).obj('nose', mats['skin'], grp='head'))
    objs.append(build_whiskers(H, sp).obj('whiskers', mats['ink'], grp='head'))
    if 'glasses' in sp: objs.append(build_glasses(H, sp).obj('glasses', mats['gold'], grp='head'))
    objs.append(build_body(B).obj('body', mats['furb'], grp='body', ol=1, shade=list(sp['shade']), prof=np.stack([B.a, B.h, B.lift], -1).ravel().tolist(), tail_r=sp['tail_r']))
    objs.append(build_leg(sp, False).obj('leg_F', mats['part'], grp='leg', ol=1)); objs.append(build_leg(sp, True).obj('leg_H', mats['part'], grp='leg', ol=1))
    objs.append(build_tail(sp).obj('tail', mats['part'], grp='tail', ol=1))
    w, tuft, wrap = wear(name, B); objs.append(w.obj('clothes', mats['cloth'], grp='follow', ol=1))
    if tuft: objs.append(tuft.obj('tuft', mats['part'], grp='follow'))
    if wrap: objs.append(wrap.obj('wrap', mats['part'], grp='follow', ol=1))
    else: objs.append(build_prop(name).obj('prop', mats['part'], grp='prop', ol=1))
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, 'assets', f"cat-{sp['id']}.glb"), export_format='GLB', use_selection=True, export_yup=True,
                              export_extras=True, export_vertex_color='MATERIAL', export_attributes=True, export_apply=False, export_animations=False)
    root = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(root); root.location.x = sp['id'] * 3
    for o in objs: o.parent = root


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for nm in (args or list(CATS)): build_cat(nm)
    if not args: bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'blender', 'cats.blend'))
