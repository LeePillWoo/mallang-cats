"""말랑한 오후 — the twelve soft top-down cats (simple chunky shapes, flat colours).

  blender --background --factory-startup --python scripts/build_soft.py [-- names...]

Writes assets/cat-N.glb and blender/cats.blend. The head sculpt comes from build_cats.py; everything
else here is authored *parametrically* so the game can lay the cat down in any pose without tearing:

  body / clothes   vertex attribute _param = (u, psi, off): position along the spine, angle around
                   the body (0 = belly) and height above the skin. cats.js rebuilds positions from it.
  tail             _param = (t, phi, radius) along a curve the game animates.
  legs, head, prop rigid pieces the game places and rotates; `hat` (a cap, a beret, a flower, a headband) rides on the head.
"""
import bpy, sys, os, math
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import paint as P
from paint import hexc, sm
from build_cats import MB, quads, cr3, sweep, blob, nrm, Head, build_head, build_ear, build_nose, build_whiskers, build_glasses, limb, uv_r, save_img, material, CATS, ROOT

LC, Y0 = 2.2, .40          # canonical body length in cells, and where the neck starts behind the head centre
MOUTH = dict(salgu=-.40, moka=-.17, huchu=-.42, bam=-.33, tori=-.47)      # the newer cats carry theirs (and their girth) in CATS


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
    L = .40 if hind else .36; mitt = sp.get('mitts')          # 후추's paws: cream nearly all the way up, bolder toe lines, no pads (they are only ever seen from above)
    rad = [(.215, .15), (.155, .125), (.175, .125)] if hind else [(.135, .115), (.13, .11), (.165, .12)]
    mb = limb([np.array([-.10, 0, 0.]), np.array([.14, 0, 0.]), np.array([L, 0, -.005])], rad, sp.get('legfur', sp['fur']), sp['paw'], (.34 if hind else .24) if mitt else .52, sp['stripe'], segs=16, start=.3, toe_r=3. if mitt else 1.)
    for x, y, r in () if mitt else ((L - .085, 0, .062), (L + .0, -.068, .03), (L + .03, 0, .032), (L + .0, .068, .03)):
        v, f, _ = blob((x, y, -.108), (r, r * .9, .02), nr=5, ns=8); mb.add(v, f, None, hexc('#F2A0A4'))
    return mb


def build_tail(sp):
    """A tube the game sweeps along the tail's curve. A plume is a fox's brush: one big soft shape, slim where it leaves the body, swelling to its
    fattest two thirds of the way along and rounded off at the end, flatter than it is wide. Its outline is smooth: the fur is in the shape, not in teeth."""
    plume = sp.get('tail', {}).get('plume', 0); K, M = (49, 14) if plume else (20, 10)
    T, PH = np.meshgrid(np.linspace(0, 1, K), np.linspace(0, 2 * np.pi, M, endpoint=False), indexing='ij'); t, ph = T.ravel(), PH.ravel()
    if plume:
        r = np.maximum(sp['tail_r'] * (.74 + .26 * sm(0, .55, t)) * np.clip(1 - sm(.70, 1., t) ** 2.4, 0, 1) ** .5, .012)
        c, s_ = np.cos(ph), np.sin(ph) * .72; r = r * np.hypot(c, s_); ph = np.arctan2(s_, c)
    else:
        r = sp['tail_r'] * (1 - .3 * t) * np.sqrt(np.clip(1 - sm(.85, 1., t) ** 2, .03, 1))
    Pm = np.stack([t, ph, r], -1); n = len(Pm)
    V = np.stack([r * np.cos(ph), -(Y0 + LC + t * .9), .12 + r * np.sin(ph)], -1)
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

    def fan(s, s0, psi0, off0, r, cols, th=.03, ribs=5, a0=-2.2, a1=2.2, ks=1.):      # a flat scalloped fan opening away from the neck, ribbed in two colours (a shell, a leaf)
        A, Rr = np.meshgrid(np.linspace(a0, a1, ribs * 6 + 1), np.linspace(0, 1, 5), indexing='ij'); k = (A - a0) / (a1 - a0) * ribs
        rr = Rr * r * (1 + .10 * np.abs(np.sin(np.pi * k))); col = np.where((np.abs((k % 1) - .5) > .40)[..., None], cols[1], cols[0]).reshape(-1, 3)
        Pm = np.stack([(s0 + rr * np.cos(A) * ks).ravel(), (psi0 + rr * np.sin(A) / .4).ravel(), (off0 + th * np.sqrt(np.clip(1 - Rr ** 4, 0, 1))).ravel()], -1)
        s._add(Pm, quads(A.shape[0], 5), col)


def wear(name, B):
    W = Wear(B); h = hexc; tuft = None
    if name == 'salgu':        # vest, open in a V over the chest, two gold buttons
        t = np.linspace(0, 1, 9)[:, None]; j = np.linspace(0, 1, 41)[None, :]; gap = .10 + .55 * (1 - t) ** 1.6
        W.grid(.12 + .66 * t + 0 * j, gap + (2 * np.pi - 2 * gap) * j, .012, .05, h('#2F8A84'))
        for k in (-1, 1):
            tt = np.linspace(0, 1, 6)[:, None]; w = np.linspace(0, 1, 3)[None, :]
            W.grid(.13 + .40 * tt + 0 * w, k * (.13 + .55 * (1 - tt) ** 1.6 + w * .20 * np.sin(np.pi * tt * .9 + .2)), .05, .03, h('#49A69C'))
        for sv in (.50, .66): W.ball(sv, .27, .045, .045, h('#F6C23A'), (1, 1, .6))
    elif name == 'moka':       # apron: neck strap, bib with a pocket, waist tie with the bow at the back
        W.ring(.07, .035, .018, .010, h('#D2443A')); W.ring(.95, .05, .018, .010, h('#D2443A'))
        t = np.linspace(0, 1, 10)[:, None]; u = np.linspace(-1, 1, 15)[None, :]
        W.grid(.10 + .95 * t + 0 * u, u * (.50 + .45 * sm(0, .3, t)) * np.sqrt(1 - .6 * sm(.7, 1, t) ** 2), .012, .06, h('#D2443A'))
        t = np.linspace(0, 1, 6)[:, None]; u = np.linspace(-1, 1, 9)[None, :]
        W.grid(.50 + .36 * t + 0 * u, u * .48 * np.sqrt(1 - .55 * sm(.5, 1, t) ** 2), .06, .03, h('#F8E6C6'))
        t = np.linspace(0, 1, 7)[:, None]; u = np.linspace(1.0, 2 * np.pi - 1.0, 45)[None, :]      # the skirt goes on round her back below the tie (scalloped hem), so the apron shows when she lies as a loaf
        W.grid(.95 + (.40 + .035 * np.abs(np.sin(u * 5))) * t, u + 0 * t, .012, .05, h('#D2443A'))
        for k in (-1, 1):
            W.ball(.95, np.pi + k * .38, .04, .15, h('#D2443A'), (1.0, 1.1, .6)); W.ball(1.12, np.pi + k * .22, .05, .075, h('#D2443A'), (.55, 1.7, .5))
        W.ball(.95, np.pi, .07, .07, h('#B8362E'))
    elif name == 'huchu':      # one short fat scarf, its end lying on the chest where her paws can hold on to it
        W.ring(.03, .12, .065, .02, h('#C39BD3'), .02, .5)
        t = np.linspace(0, 1, 8)[:, None]; u = np.linspace(-1, 1, 7)[None, :]
        W.grid(.10 + .48 * t + 0 * u, .52 + u * .34, .03, .08, h('#C39BD3'))
    elif name == 'bam':        # bow tie on a collar, white chest blaze
        W.ring(.05, .03, .02, .008, h('#F2A62A'))
        for k in (-1, 1): W.ball(.07, k * .50, .03, .115, h('#F2A62A'), (1.25, .78, .5))
        W.ball(.07, 0, .045, .05, h('#D98A1C'))
        t = np.linspace(0, 1, 12)[:, None]; u = np.linspace(-1, 1, 9)[None, :]; tw = Wear(B)
        tw.grid(.0 + .88 * t + 0 * u, u * .46 * np.sin(np.pi * (.30 + .70 * t)) ** .8, .006, .012, h('#F7EAD2')); tuft = tw.mb
    elif name in ('mint', 'kongi'):     # 민트: cream pyjamas with a round collar and two mint buttons. 콩이: a longer lilac smock, wooden buttons, a pocket with three seedlings.
        long = name == 'kongi'; cl, co, bt = (h('#DDA4DE'), h('#E9BCEA'), h('#E0A848')) if long else (h('#FBE8CB'), h('#FFF5E2'), h('#7DBF9E'))
        t = np.linspace(0, 1, 12)[:, None]; j = np.linspace(-1, 1, 37)[None, :]
        W.grid(.05 + (1.46 if long else 1.50) * t + 0 * j, j * np.pi * .985, .012, .05, cl)
        for k in (-1, 1): W.ball(.20, k * .47, .03, .115, co, (1.55, .85, .24))
        for sv in (.42, .60): W.ball(sv, .95, .05, .042, bt, (1, 1, .6))      # (they lie on their sides: buttons and pocket are on the flank that faces up)
        if long:
            tt = np.linspace(0, 1, 5)[:, None]; u = np.linspace(-1, 1, 7)[None, :]
            W.grid(.78 + .24 * tt + 0 * u, 1.25 + u * .30 * np.sqrt(1 - .5 * sm(.4, 1, tt) ** 2), .055, .025, h('#D08ED4'))
            for dp in (-.2, 0, .2):
                W.ball(.76, 1.25 + dp, .07, .022, h('#7CC83A'), (.9, 1.1, .7))
    elif name == 'sora':       # a pale yellow sailor collar coming to a point on the chest, a white stripe along its hem, a coral shell hanging from the point
        t = np.linspace(0, 1, 6)[:, None]; j = np.linspace(-1, 1, 41)[None, :]; hem = .22 + .22 * np.clip(1 - np.abs(j) * np.pi / 1.15, 0, 1) ** 1.2      # (her body is so short that the game halves every length along it: all of this is drawn twice as long)
        W.grid(t * hem, j * np.pi * .985, .012, .045, h('#FBE9A2'))
        W.grid(hem * (.66 + .16 * t), j * np.pi * .985, .05, .012, h('#FFFDF2'))
        W.ball(.40, 0, .05, .04, h('#F2B84A'), (1, 2, 1)); W.fan(.44, 0, .04, .15, (h('#F58E84'), h('#FBB8AC')), .04, ks=2.)
    elif name == 'jadu':       # 살구's waistcoat in peach, closed with two wooden toggles, a sprig of flowers stitched on each front
        t = np.linspace(0, 1, 9)[:, None]; j = np.linspace(0, 1, 41)[None, :]; gap = .10 + .55 * (1 - t) ** 1.6
        W.grid(.12 + 1.16 * t + 0 * j, gap + (2 * np.pi - 2 * gap) * j, .012, .05, h('#FBD9B0'))      # (twice as long as it comes out: her body is short, like 소라's)
        for sv in (.82, 1.06): W.ball(sv, 0, .045, .05, h('#B8722E'), (2.0, 1.1, .6))
        for k in (-1, 1):
            for ds, dp, c_ in ((.0, .0, '#FFF6E8'), (.06, .12, '#F4A0AC'), (-.05, .14, '#FFF6E8'), (.11, .02, '#8CB85A')): W.ball(.96 + ds * 2, k * (.66 + dp), .058, .028, h(c_), (1, 2, .5))
    elif name == 'rosie':      # a scalloped cream collar with a strawberry at the throat, a blueberry apron with a cream pocket and a scalloped cream hem; no bow
        j = np.linspace(-1, 1, 49)[None, :]; t = np.linspace(0, 1, 5)[:, None]
        W.grid(t * (.13 + .035 * np.abs(np.sin(j * np.pi * 7))), j * np.pi * .985, .012, .04, h('#FFF6E2'))
        W.ball(.23, 0, .05, .085, h('#F2706C'), (.85, 1.15, .7)); W.ball(.14, 0, .085, .052, h('#6FAE4A'), (1.4, .6, .45))
        W.ring(.31, .035, .016, .010, h('#4E4284'))
        t = np.linspace(0, 1, 9)[:, None]; u = np.linspace(0, 2, 49)[None, :]              # a skirt all the way round (its seam under the pocket), so it still shows when she lies curled with her back up
        W.grid(.29 + (.48 + .03 * np.abs(np.sin(u * np.pi * 9))) * t, u * np.pi * .99 + .01, .012, .012, h('#FFF6E2'))               # the cream edge showing under the hem
        W.grid(.29 + (.44 + .03 * np.abs(np.sin(u * np.pi * 9))) * t, u * np.pi * .99 + .01, .026, .05, h('#4E4284'))
        t = np.linspace(0, 1, 6)[:, None]; u = np.linspace(-1, 1, 11)[None, :]
        for p0 in (0, -2.3):                               # the pocket, and one more on the flank that faces up when she is curled with her back to us
            W.grid((.52 if p0 else .39) + (.20 if p0 else .24) * t + 0 * u, p0 + u * .50 * np.sqrt(1 - .5 * sm(.5, 1, t) ** 2), .075, .028, h('#FBEAD2'))
    elif name == 'gyeoja':     # an olive waistcoat with lapels, two buttons and pocket flaps; a white chest blaze showing below it
        t = np.linspace(0, 1, 9)[:, None]; j = np.linspace(0, 1, 41)[None, :]; gap = .10 + .50 * (1 - t) ** 1.6
        W.grid(.12 + .70 * t + 0 * j, gap + (2 * np.pi - 2 * gap) * j, .012, .05, h('#6E7A32'))
        for k in (-1, 1):
            tt = np.linspace(0, 1, 6)[:, None]; w = np.linspace(0, 1, 3)[None, :]
            W.grid(.13 + .36 * tt + 0 * w, k * (.13 + .50 * (1 - tt) ** 1.6 + w * .20 * np.sin(np.pi * tt * .9 + .2)), .05, .03, h('#8A9644'))
            tt = np.linspace(0, 1, 3)[:, None]; w = np.linspace(-1, 1, 5)[None, :]
            W.grid(.60 + .05 * tt + 0 * w, k * .72 + w * .22, .055, .02, h('#58642A'))
        for sv in (.56, .70): W.ball(sv, .22, .045, .04, h('#C9A83A'), (1, 1, .6))
        t = np.linspace(0, 1, 12)[:, None]; u = np.linspace(-1, 1, 9)[None, :]; tw = Wear(B)
        tw.grid(.0 + 1.30 * t + 0 * u, u * .46 * np.sin(np.pi * (.30 + .70 * t)) ** .8, .006, .012, h('#FFF8EA')); tuft = tw.mb
    elif name == 'dari':       # yellow dungarees: shorts with cuffs, two straps over the back buttoned in copper, a brass compass on the hip
        t = np.linspace(0, 1, 9)[:, None]; j = np.linspace(0, 2, 37)[None, :]; ye = h('#F4BC2E')
        W.grid(.80 + .68 * t + 0 * j, j * np.pi * .99 + .01, .012, .05, ye)
        for k in (-1, 1):
            tt = np.linspace(0, 1, 8)[:, None]; w = np.linspace(-1, 1, 3)[None, :]
            W.grid(.10 + .76 * tt + 0 * w, np.pi + k * (.62 - .10 * tt) + w * .15, .02, .035, ye)
            W.ball(.86, np.pi + k * .52, .06, .045, h('#C8782E'), (1, 1, .6))
        W.ring(1.46, .045, .022, .012, h('#E0A01E'))
        W.ball(1.16, np.pi + .05, .06, .105, h('#C8862E'), (1, 1, .32)); W.ball(1.16, np.pi + .05, .10, .078, h('#FFF3D6'), (1, 1, .2))
        W.ball(1.13, np.pi + .05, .125, .03, h('#E0483C'), (.5, 1.3, .3)); W.ball(1.19, np.pi + .05, .125, .03, h('#3F5FC4'), (.5, 1.3, .3)); W.ball(1.03, np.pi + .05, .07, .035, h('#C8862E'), (1, 1, .6))
    else:                      # neckerchief with a side knot and two leaf ends
        W.ring(.06, .075, .036, .012, h('#EE7468'), .02, 0)
        W.ball(.10, .95, .04, .055, h('#F08276')); W.ball(.27, .85, .03, .075, h('#EE7468'), (.6, 1.9, .45)); W.ball(.22, 1.32, .03, .07, h('#EE7468'), (.6, 1.7, .45))
    return W.mb, tuft


def build_hat(name, H):
    """What a cat wears on its head, in the head's own frame (x across, y up the face, z toward the nose): rigid, it goes wherever the head goes."""
    mb = MB(); h = hexc; rx, rv = H.sp['rx'], H.sp['rv']
    on = lambda X, V, lift=0.: H.at(X, V)[0] + H.at(X, V)[1] * lift
    if name == 'mint':         # a peach nightcap: a fat crescent over the crown, its tail falling to one side with a cream pompom on the end
        pts = cr3([on(-.80, .52, .02), on(-.52, .90, .03) + [0, .02, 0], on(-.06, 1.0, .05) + [0, .07, -.02], on(.42, .93, .04) + [0, .06, -.04], np.array([.41, .32, .13]), np.array([.50, .19, .11])], 7)
        tk = np.linspace(0, 1, len(pts)); ra = np.interp(tk, [0, .2, .45, .7, .88, 1], [.07, .14, .165, .15, .11, .075])
        ra = ra * np.sqrt(np.clip(1 - sm(.10, 0, tk) ** 2, .05, 1)); v, f, t, ph = sweep(pts, ra, ra * .62, 14, up=(0, 0, 1))
        mb.add(v, f, None, P.mix(np.broadcast_to(h('#F5A28C'), (len(v), 3)).copy(), h('#DF7F6C'), (np.abs(((t * 7 + .10 * np.cos(ph)) % 1) - .5) < .08) * 1.))
        v, f, _ = blob(np.array([.535, .12, .11]), (.115, .115, .10), nr=8, ns=12); mb.add(v, f, None, h('#FBE9D6'))
    elif name == 'gyeoja':     # a burgundy beret pulled down over one ear, with its little stalk
        c = on(-.26, .78, .0) + [0, .03, .03]; a_ = math.radians(16); A = np.array([[math.cos(a_), math.sin(a_), 0], [-math.sin(a_), math.cos(a_), 0], [0, 0, 1.]])
        v, f, d = blob(c, (.30, .15, .115), A, nr=10, ns=18); mb.add(v, f, None, np.where(d[:, 1:2] < -.55, h('#7E2438'), h('#9A2F45')))
        v, f, _, _ = sweep([c + [-.02, .11, .05], c + [-.03, .17, .06], c + [-.01, .20, .06]], [.022, .020, .016], segs=6); mb.add(v, f, None, h('#7E2438'))
    elif name == 'jadu':       # a cream flower clipped by one ear, a yellow heart and a green leaf
        c = on(.50, .66, .04); n_ = H.at(.50, .66)[1]; e1 = np.array([1., 0, 0]); e1 = e1 - n_ * (e1 @ n_); e1 /= np.linalg.norm(e1); e2 = np.cross(n_, e1); A = np.array([e1, e2, n_])
        v, f, _ = blob(c + (e1 * .10 - e2 * .10) - n_ * .008, (.10, .048, .014), np.array([nrm(e1 - e2), nrm(e1 + e2), n_]), nr=6, ns=10); mb.add(v, f, None, h('#5FA83A'))
        for k in range(5):
            a_ = math.radians(90 + 72 * k); v, f, _ = blob(c + (e1 * math.cos(a_) + e2 * math.sin(a_)) * .075, (.062, .062, .022), A, nr=6, ns=10); mb.add(v, f, None, h('#FFF6E4'))
        v, f, _ = blob(c + n_ * .014, (.04, .04, .026), A, nr=6, ns=10); mb.add(v, f, None, h('#F2B63A'))
    elif name == 'kongi':      # a knitted cream headband from temple to temple, a leaf standing up from it
        pts = cr3([on(X, V, .012) for X, V in ((-.90, .30), (-.62, .76), (0, .90), (.62, .76), (.90, .30))], 8); tk = np.linspace(0, 1, len(pts))
        v, f, t, ph = sweep(pts, .082 * np.sqrt(np.clip(1 - (2 * tk - 1) ** 6, .1, 1)), .05, 12, up=(0, 0, 1))
        mb.add(v, f, None, P.mix(np.broadcast_to(h('#F6EAD2'), (len(v), 3)).copy(), h('#DCC8A6'), (np.abs(((t * 15) % 1) - .5) < .12) * 1.))
        c = on(.14, .92, .03) + [.03, .08, .0]; a_ = math.radians(-40); A = np.array([[math.cos(a_), math.sin(a_), 0], [-math.sin(a_), math.cos(a_), 0], [0, 0, 1.]])
        v, f, d = blob((0, 0, 0), (1, 1, 1), nr=9, ns=14); w = np.sqrt(np.clip(1 - d[:, 1] ** 2, 0, 1)) * (1 - .35 * d[:, 1])       # a leaf: broad near the stalk, drawn to a point
        v = np.stack([np.sign(d[:, 0]) * np.abs(d[:, 0]) * .075 * w / np.maximum(np.sqrt(1 - d[:, 1] ** 2), 1e-3), d[:, 1] * .135, d[:, 2] * .020 + .012 * np.abs(d[:, 0])], -1)
        mb.add(c + v @ A, f, None, np.where((np.abs(d[:, 0:1]) < .16) & (d[:, 2:3] > 0), h('#5FA83A'), h('#7CC83A')))
        v, f, _, _ = sweep([c + np.array([0, -.135, 0]) @ A, c + np.array([-.01, -.19, -.01]) @ A], [.014, .016], segs=6); mb.add(v, f, None, h('#5FA83A'))
    else: return None
    return mb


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
    elif name == 'bam':        # an open book
        def pad(cx, rx, ry, rz, z0, k, col):                      # one soft, thick leaf of a cloth picture book, sagging open
            v, f, d = blob((0, 0, 0), (1, 1, 1), nr=8, ns=18); q = np.sign(d) * np.abs(d) ** .6; x = k * cx + q[:, 0] * rx
            mb.add(np.stack([x, q[:, 1] * ry, z0 + q[:, 2] * rz + .22 * np.abs(x)], -1), f, None, col)
        for k in (-1, 1):
            pad(.135, .15, .19, .028, .03, k, h('#8E3B46')); pad(.125, .125, .168, .034, .062, k, h('#FBF1DC'))
            for y in (.09, .03, -.03):
                v, f, _, _ = sweep([(k * .05, y, .108), (k * .21, y, .144)], .008, segs=5); mb.add(v, f, None, h('#B9A58C'))
    elif name == 'mint':       # her cuddle rabbit: a little plush lying on its back, long ears out behind its head, in her nightcap's peach
        pe, cr, pk = h('#F7C4AC'), h('#FFF3E2'), h('#F29A9A')
        v, f, d = blob((0, 0, .075), (.14, .115, .075), nr=8, ns=14); mb.add(v, f, None, np.where(d[:, 2:3] > .45, cr, pe))
        v, f, _ = blob((.175, 0, .085), (.105, .105, .085), nr=8, ns=14); mb.add(v, f, None, pe)
        for k in (-1, 1):
            v, f, d = blob((.325, k * .055, .05), (.11, .036, .028), np.array([[math.cos(k * .22), math.sin(k * .22), 0], [-math.sin(k * .22), math.cos(k * .22), 0], [0, 0, 1.]]), nr=6, ns=10)
            mb.add(v, f, None, np.where(d[:, 2:3] > .5, pk, pe))
            v, f, _ = blob((.06, k * .125, .05), (.045, .04, .04), nr=5, ns=8); mb.add(v, f, None, pe)
            v, f, _ = blob((-.12, k * .075, .05), (.05, .042, .04), nr=5, ns=8); mb.add(v, f, None, pe)
            v, f, _ = blob((.185, k * .04, .162), (.012, .012, .008), nr=4, ns=6); mb.add(v, f, None, h('#5B2B3A'))
        v, f, _ = blob((.215, 0, .16), (.012, .014, .008), nr=4, ns=6); mb.add(v, f, None, pk)
        mb.v = [v * 1.6 for v in mb.v]                                    # big enough to fill the cell under her paws
    elif name == 'kongi':      # her watering can, tipped over on its side so that its outline is plain from above: a tub, a long spout with a rose on the end, a loop of a handle, the water it spilt
        blue, dk, wet = h('#7DB8E6'), h('#4F8FC8'), h('#A9DCF5')
        def pad(c, r, col, k=.6):
            v, f, d = blob((0, 0, 0), (1, 1, 1), nr=8, ns=20); q = np.sign(d) * np.abs(d) ** k; mb.add(np.asarray(c) + q * np.asarray(r), f, None, col)
        pad((0, 0, .15), (.27, .29, .15), blue); pad((0, .295, .15), (.29, .034, .165), dk); pad((0, -.285, .15), (.275, .024, .155), dk)
        pts = cr3([(.20, -.12, .13), (.36, .08, .12), (.52, .30, .10)], 6); v, f, _, _ = sweep(pts, np.linspace(.055, .034, len(pts)), segs=8); mb.add(v, f, None, blue)
        a_ = math.atan2(.22, .16); ca, sa = math.cos(a_), math.sin(a_)
        v, f, _ = blob((.55, .34, .10), (.034, .11, .085), np.array([[ca, sa, 0], [-sa, ca, 0], [0, 0, 1.]]), nr=6, ns=12); mb.add(v, f, None, dk)
        v, f, _, _ = sweep(cr3([(-.22, .19, .13), (-.43, .17, .13), (-.51, 0, .13), (-.43, -.16, .13), (-.22, -.18, .13)], 6), .038, segs=8); mb.add(v, f, None, dk)
        v, f, _ = blob((.44, .44, .012), (.24, .30, .012), np.array([[ca, sa, 0], [-sa, ca, 0], [0, 0, 1.]]), nr=5, ns=16); mb.add(v, f, None, h('#C9EAFA'))      # and the puddle it made
        for x, y, r in ((.66, .46, .04), (.74, .36, .03), (.62, .58, .03)):
            v, f, _ = blob((x, y, .02), (r, r * 1.35, .018), np.array([[ca, sa, 0], [-sa, ca, 0], [0, 0, 1.]]), nr=5, ns=8); mb.add(v, f, None, wet)
    elif name == 'gyeoja':     # the painter's palette: a wooden kidney with a thumb hole and dabs of paint round its rim, his brush lying across it with a loaded tip
        v, f, d = blob((0, 0, 0), (1, 1, 1), nr=8, ns=32); ph = np.arctan2(d[:, 1], d[:, 0]); k = 1 - .30 * np.exp(-(np.angle(np.exp(1j * (ph + 2.3))) / .42) ** 2)
        mb.add(np.stack([d[:, 0] * .40 * k, d[:, 1] * .30 * k, .03 + d[:, 2] * .03], -1), f, None, np.where(d[:, 2:3] > .3, h('#E2B274'), h('#C08A4C')))
        v, f, _ = blob((-.17, -.10, .052), (.06, .045, .014), nr=5, ns=10); mb.add(v, f, None, h('#7A5234'))
        for (x, y), c_ in zip(((-.27, .08), (-.13, .19), (.04, .21), (.20, .15), (.29, .0), (.20, -.13)), ('#E0483C', '#F4BC2E', '#FFF8EA', '#5FA83A', '#3F7FD4', '#9A5FC8')):
            v, f, _ = blob((x, y, .065), (.062, .056, .03), nr=5, ns=10); mb.add(v, f, None, h(c_))
        v, f, _, _ = sweep([(-.02, -.02, .085), (.20, -.26, .07), (.34, -.42, .05)], .016, segs=6); mb.add(v, f, None, h('#5B2B3A'))
        v, f, _, _ = sweep([(-.08, .045, .09), (-.02, -.02, .085)], .02, segs=6); mb.add(v, f, None, h('#C9A83A'))
        v, f, _ = blob((-.115, .085, .092), (.05, .03, .028), np.array([[-.68, .73, 0], [-.73, -.68, 0], [0, 0, 1.]]), nr=5, ns=8); mb.add(v, f, None, h('#E0483C'))
    else:                      # feather wand with a bell
        v, f, _, _ = sweep([(-.26, 0, .03), (-.05, .01, .03), (.10, 0, .035)], .016, segs=6); mb.add(v, f, None, h('#B07A4A'))
        v, f, d = blob((.27, 0, .045), (.20, .13, .024), nr=8, ns=14); mb.add(v, f, None, np.where(d[:, 0:1] > .3, h('#3E9C8E'), h('#63C2B0')))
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
    sp = CATS[name]; hs = sp['head']; H = Head(hs); B = Soft(*sp.get('girth', (1., 1.))); e = sp['eye']
    n = 1024; q = np.linspace(-1, 1, n); QX, QY = np.meshgrid(q, q); r = np.minimum(np.hypot(QX, QY), 1); ph = np.arctan2(QY, QX)
    th = np.where(r < .8, r / .8 * 1.9, 1.9 + (r - .8) / .2 * (np.pi - 1.9)); d = np.stack([np.sin(th) * np.cos(ph), np.sin(th) * np.sin(ph), np.cos(th)], -1)
    _, X, V = H.base(d); E = dict(x=e['x'], v=e['v'], rx=e['r'] / hs['rx'], rv=e['r'] / hs['rv'], lid=[hexc(c) for c in e['lid']])
    ih = save_img(name + '_head', P.head_tex(name, X, V, sm(-.2, .2, d[..., 2]), None, P.fbm(n, n, 5, 5, sp['id'] + 40), E))
    ib = save_img(name + '_tile', P.body_tile(name))
    mats = {k: material(f'{k}_{name}', im) for k, im in (('fur', ih), ('furb', ib), ('part', None), ('cloth', None), ('skin', None), ('gold', None), ('ink', None))}
    to3 = lambda v: [float(v[0]), float(v[2]), float(-v[1])]                                     # Blender -> three.js axes
    objs = [build_head(H, sp).obj('head', mats['fur'], grp='head', ol=1, hz=hs['hz'], er=e['r'], eyeL=anchor(H, -e['x'], e['v']), eyeR=anchor(H, e['x'], e['v']), mouth=anchor(H, 0, sp.get('mouth', MOUTH.get(name))))]
    for ed in sp['ears']: objs.append(build_ear(H, ed).obj('ear_' + 'LR'[ed['side'] > 0], mats['part'], grp='head', ol=1, piv=to3(H.at(ed['side'] * ed['x'], ed['v'])[0])))
    objs.append(build_nose(H, sp).obj('nose', mats['skin'], grp='head'))
    if sp['whiskers']: objs.append(build_whiskers(H, sp).obj('whiskers', mats['ink'], grp='head'))
    if 'glasses' in sp and name == 'bam': objs.append(build_glasses(H, sp).obj('glasses', mats['gold'], grp='head'))
    hat = build_hat(name, H)
    if hat: objs.append(hat.obj('hat', mats['part'], grp='head', ol=1))
    objs.append(build_body(B).obj('body', mats['furb'], grp='body', ol=1, shade=list(sp['shade']), prof=np.stack([B.a, B.h, B.lift], -1).ravel().tolist(), tail_r=sp['tail_r']))
    objs.append(build_leg(sp, False).obj('leg_F', mats['part'], grp='leg', ol=1)); objs.append(build_leg(sp, True).obj('leg_H', mats['part'], grp='leg', ol=1))
    objs.append(build_tail(sp).obj('tail', mats['part'], grp='tail', ol=1))
    w, tuft = wear(name, B); objs.append(w.obj('clothes', mats['cloth'], grp='follow', ol=1))
    if tuft: objs.append(tuft.obj('tuft', mats['part'], grp='follow'))
    if name in ('salgu', 'moka', 'bam', 'tori', 'mint', 'kongi', 'gyeoja'): objs.append(build_prop(name).obj('prop', mats['part'], grp='prop', ol=1))      # the first cats' playthings (후추 holds her scarf end instead), 민트's cuddle rabbit, 콩이's watering can and 겨자's palette; the other newer ones wear theirs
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
