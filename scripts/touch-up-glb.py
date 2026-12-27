#!/usr/bin/env python3
"""
Small fixes to the colour picture of a model made by scripts/make-glb.py, so the face looks more like the person.

    python3 scripts/touch-up-glb.py <cast id> [--sheet before-after.png]

Run it after make-glb.py: it edits assets/models/<cast id>.glb in place (then run npm run pack-models). It only repaints the picture
(skin tone, eyebrows, a bindi, a photo of the face) and the light flecks in dark hair or trousers; the shape of the model only
changes where a fix says so (a grin evened out, a stray ring beside a lens pulled in).
Each fix is placed by where it sits on the model in metres (x to the person's left, y up, z towards the front),
so it lands in the right spot however the image-to-3D tool laid out its picture.
"""
import argparse
import io
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image

CAST3D = Path(__file__).resolve().parent.parent / 'assets' / 'models'

# what to fix on each model; places in metres in the model's own space (the .glb as make-glb.py wrote it)
TOUCH = {
    'lin': {
        # the reference photo's skin is a deeper, less orange brown than the tool's peach
        'skin': (0.91, 0.85, 0.81),
        # thinner, softer brows: (x0, x1, y0, y1) box around both brows, metres taken off top and bottom, colour mix
        'brows': {'box': (-0.097, 0.089, 0.765, 0.802), 'thin': (0.0028, 0.0018), 'tint': ((58, 36, 30), 0.3)},
        # a small dark bindi between the brows, as in the photo
        'bindi': {'at': (0.0, 0.7795), 'radius': 0.0034, 'colour': (52, 18, 22)},
        # light flecks in the dark hair and trousers, in these (y0, y1[, z max]) bands: thin triangles on the tool's picture
        # that straddle the edge between a dark patch and a white one (the coat's) pick up a sliver of white
        'flecks': [(0.5, 1.0), (-0.8, -0.3)],
        # the front of the face, left alone by the fleck fix (eyes have light and dark next to each other)
        'face': (-0.11, 0.11, 0.6, 0.86),
    },
    'thenmozhi': {
        # her braided model (2026-12-27, Mixamo-rigged with a walk and run) came with a loose, half-made ring beside
        # each lens, standing out from her temples like a second pair of rims. The points of the triangles in these
        # boxes (|x| from, to, y from, to, and the z they sit in front of) are pulled in level with the face around them
        'unloop': [(0.066, 0.12, 1.455, 1.56, 0.085)],
        'face': (-0.13, 0.13, 1.38, 1.62),
    },
    'nevethitha': {
        # Guha's front-facing photo of her (2026-12-02) laid over the front of the face: the tool's face is a younger,
        # rounder stranger, the photo is her. Spots on the model (eyes, then mouth corners, her left first) and the
        # same spots in the photo, in pixels, line the two up; an oval from the brows to the chin takes the photo,
        # its edge fading over the outer share given into the model's own picture.
        'photo': {
            'file': 'assets/portraits/set-5/nevethitha-rajan-neutral.png',
            'model': [(0.0368, 0.7934), (-0.0381, 0.7934), (0.0298, 0.7159), (-0.0287, 0.7159)],
            'pixels': [(735, 330), (587, 332), (732, 490), (602, 495)],
            'oval': {'centre': (0.0, 0.7523), 'radius': (0.074, 0.103), 'fade': 0.3},
        },
        # the rest of her skin (neck, ears, hands) takes the photo's deeper brown, measured where the two meet
        'skin': 'photo',
        'face': (-0.11, 0.11, 0.62, 0.92),
    },
    'kavya': {
        # her model (kavya-suryaa.glb, 2026-12-02) has a wide toothy grin and a rounder stranger's face; Guha wants her
        # without glasses, as in most of his pictures of her. assets/characters/kavya-narayanan-face.png is his neutral
        # picture with the round frames painted out (rims, bridge, nose pads and arms filled in from the skin around
        # them). Spots: eyes (her left first), the bindi and the chin, which sit at the same distances on both.
        'photo': {
            'file': 'assets/characters/kavya-narayanan-face.png',
            # eyes (her left first), bindi, chin, then nose tip, middle of the lips, the hairline, and the edge of the
            # face down each side (cheekbones, mouth, jaw; her right first)
            'model': [(0.034, 0.80), (-0.036, 0.803), (0.001, 0.82), (-0.004, 0.683),
                      (-0.002, 0.765), (-0.003, 0.737), (0.0, 0.868),
                      (-0.075, 0.78), (0.066, 0.78), (-0.058, 0.73), (0.064, 0.73), (-0.05, 0.705), (0.042, 0.705)],
            'pixels': [(758, 317), (615, 314), (705.6, 280), (695, 562),
                       (700, 395), (690, 472), (690, 195),
                       (525, 355), (818, 355), (548, 470), (815, 470), (585, 530), (790, 530)],
            'bend': True,
            'shrink': 15,
            # his newer neutral picture (2026-12-02) looks straight ahead, so the photo covers the whole front of the
            # face to the jaw, both sides alike, and fades out only where the face turns away to the ears and the jaw
            # underneath (`facing`, from the model's own slopes) or meets the model's hair
            'oval': {'centre': (-0.002, 0.75), 'radius': (0.085, 0.11), 'fade': 0.15},
            'facing': (0.3, 0.65),
            'depth': 0.11,
            'not_hair': True,
            'flatten': True,
            'skin_only': True,
            'inner': 0.45,
            'delight': 0.5,
            'even': 1.25,
        },
        'skin': 'photo',
        # dark slivers of hair on her right cheek and down the front of her neck, outside the photo: (x0, x1, y0, y1)
        # boxes on the front where dark pixels take the skin around them
        'specks': [(-0.085, -0.02, 0.742, 0.79), (-0.062, -0.04, 0.728, 0.75), (-0.012, 0.012, 0.63, 0.70)],
        # the grin's raised cheeks and parted lips, evened out under the closed mouth of the photo
        'smooth': {'centre': (-0.004, 0.726), 'radius': (0.09, 0.03), 'rounds': 25, 'normals': 1.25, 'normal_rounds': 4},
        # one soft slope per spot over the whole face, so no hard shadow line runs down beside her nose
        # the photo's shadow under her nose, which the model's own shape shades again
        'lift': [((-0.002, 0.753), (0.024, 0.009), 1.13)],
        'soft': {'centre': (-0.002, 0.765), 'radius': (0.1, 0.13), 'rounds': 1, 'own': True, 'front': 0.0},
        # a light streak down the hair beside her left cheek, inside the face box the fleck fix leaves alone
        'streaks': [(0.075, 0.13, 0.72, 0.84), (0.055, 0.13, 0.84, 0.9)],
        # light streaks in the long dark hair, beside and behind her head and down her back
        'flecks': [(0.0, 1.0)],
        'face': (-0.11, 0.11, 0.62, 0.9),
    },
    'selvi': {
        # her model (Dhnaya.glb, 2026-12-24) is a rounder stranger's face with her outfit; Guha's reference photo of the
        # woman she is modelled on (with her agreement) is laid over it. assets/characters/selvi-murugan-face.png is a
        # crop of that photo (twice its size, a little less saturated, lightly sharpened): straight on, the same
        # red kurta, the same wide smile as the model, so the mouths line up.
        'photo': {
            'file': 'assets/characters/selvi-murugan-face.png',
            # eyes (her left first), nose tip, mouth corners (her left first), middle of the lips, chin, hairline, then
            # the edge of the face down each side at the mouth and the jaw (her right first); not at the eyes, where the
            # photo's edge is her hair and would smear across the model's temple; then the outer corners of the eyes and the
            # ends of the brows (her left first), which hold the photo's slightly turned face square on the model's
            'model': [(0.0201, 0.8048), (-0.0533, 0.8039), (-0.0166, 0.7642), (0.0201, 0.7378), (-0.0489, 0.7378),
                      (-0.0151, 0.7334), (-0.0151, 0.6834), (-0.0181, 0.8847),
                      (-0.0886, 0.7334), (0.0583, 0.7334), (-0.0695, 0.704), (0.0422, 0.704),
                      (0.0348, 0.8054), (-0.0739, 0.8033), (0.051, 0.8259), (-0.0842, 0.823)],
            'pixels': [(352.0, 260.0), (243.0, 272.0), (300.0, 320.0), (358.0, 362.0), (266.0, 370.0),
                       (312.0, 372.0), (318.0, 440.0), (285.0, 120.0),
                       (215.0, 380.0), (425.0, 370.0), (245.0, 425.0), (400.0, 420.0),
                       (378.0, 258.0), (213.0, 275.0), (398.0, 222.0), (200.0, 240.0)],
            'bend': True,
            'shrink': 9,
            'oval': {'centre': (-0.016, 0.77), 'radius': (0.085, 0.115, 0.1), 'fade': 0.3},
            # her left eye's outer corner turns well away from the front on the model: it still takes the photo
            'facing': (0.05, 0.35),
            'depth': 0.11,
            'flatten': True,
            'skin_only': True,
            # the eyes reach far out in her oval: the whole of them takes the photo, lashes and all
            'inner': 0.75,
            # the photo's window light falls from her right: evened out in full, so her left cheek isn't a shade darker
            'delight': 1.0,
        },
        'skin': 'photo',
        # the tool's picture patches meet across her nose and left eye, each edge with two slopes: one slope per spot
        # there, so no hard shadow line crosses the photo
        'soft': {'centre': (-0.016, 0.77), 'radius': (0.1, 0.13), 'rounds': 2, 'own': True, 'front': 0.0},
        # the tail of the model's own brow on her left, past the end of the photo's brow and turned too far from the
        # front to take the photo: its dark pixels take the skin around them
        'specks': [(0.05, 0.07, 0.815, 0.835)],
        'specks_photo': True,
        # the photo has no bindi; the model's own sat here
        'bindi': {'at': (-0.0172, 0.8254), 'radius': 0.0026, 'colour': (120, 30, 32)},
        'face': (-0.12, 0.1, 0.64, 0.92),
    },
    'shree': {
        # her model (RJ Shree.glb, 2026-12-24) is a stranger's face in her saree; Guha's photo of the woman she is modelled
        # on (with her agreement) is laid over it. assets/characters/shree-anandhi-face.png is a crop of her sharpest photo
        # (a calm closed smile, in the saree), turned 22 degrees so her eyes are level; her hand on her chin is painted out
        # with her other cheek, mirrored. Spots on the model are measured on this script's own straight-on view of it
        # (--sheet). The model stands on y = 0 and is 1.65 tall, so its head starts higher than the others'.
        'photo': {
            'file': 'assets/characters/shree-anandhi-face.png',
            'head_above': 1.35,
            # eyes (her left first), nose tip, mouth corners (her left first), middle of the lips, chin, hairline, the
            # edge of the face at the mouth and the jaw (her right first), outer eye corners and brow ends (her left first)
            'model': [(0.0275, 1.5175), (-0.0317, 1.5178), (-0.0017, 1.48), (0.0283, 1.465), (-0.0325, 1.4675),
                      (-0.0017, 1.4583), (0.0, 1.4167), (-0.0017, 1.59), (-0.0467, 1.4667), (0.05, 1.465),
                      (-0.0383, 1.435), (0.04, 1.435), (0.0442, 1.515), (-0.0467, 1.5175), (0.0542, 1.5317),
                      (-0.055, 1.5325)],
            'pixels': [(490, 395), (225, 395), (330, 575), (480, 655), (255, 660),
                       (360, 665), (360, 870), (330, 100), (114, 650), (600, 650),
                       (154, 800), (560, 800), (565, 405), (160, 395), (590, 325),
                       (130, 320)],
            'bend': True,
            'shrink': 9,
            'oval': {'centre': (-0.002, 1.49), 'radius': (0.07, 0.11), 'fade': 0.35},
            'facing': (0.3, 0.65),
            'depth': 0.11,
            'skin_only': True,
            'inner': 0.75,
        },
        'soft': {'centre': (-0.002, 1.49), 'radius': (0.09, 0.12), 'rounds': 2, 'own': True, 'front': 0.0},
        'face': (-0.1, 0.08, 1.36, 1.64),
    },
}


def read_glb(path: Path):
    data = path.read_bytes()
    if data[:4] != b'glTF':
        sys.exit('not a .glb file')
    jl = struct.unpack('<I', data[12:16])[0]
    doc = json.loads(data[20:20 + jl])
    off = 20 + jl
    bl = struct.unpack('<I', data[off:off + 4])[0]
    return doc, data[off + 8:off + 8 + bl]


def write_glb(doc, blob: bytes) -> bytes:
    j = json.dumps(doc, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    blob += b'\0' * (-len(blob) % 4)
    total = 12 + 8 + len(j) + 8 + len(blob)
    return struct.pack('<4sII', b'glTF', 2, total) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(blob), 0x004E4942) + blob


def accessor(doc, blob, i):
    a = doc['accessors'][i]
    bv = doc['bufferViews'][a['bufferView']]
    n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
    kind = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}[a['componentType']]
    arr = np.frombuffer(blob, kind, a['count'] * n, bv.get('byteOffset', 0) + a.get('byteOffset', 0))
    return arr.reshape(-1, n) if n > 1 else arr


def raster(corners, values, size, depth=None):
    """Fills each triangle (corners in pixels) with its blended values. Returns (filled, values) per pixel."""
    w, h = size
    out = np.zeros((h, w, values.shape[-1]), np.float32)
    seen = np.zeros((h, w), bool)
    zbuf = np.full((h, w), -np.inf, np.float32)
    for t in range(len(corners)):
        sx, sy = corners[t, :, 0], corners[t, :, 1]
        x0, x1 = int(max(0, np.floor(sx.min()))), int(min(w - 1, np.ceil(sx.max())))
        y0, y1 = int(max(0, np.floor(sy.min()))), int(min(h - 1, np.ceil(sy.max())))
        if x1 < x0 or y1 < y0:
            continue
        den = (sy[1] - sy[2]) * (sx[0] - sx[2]) + (sx[2] - sx[1]) * (sy[0] - sy[2])
        if abs(den) < 1e-12:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        l0 = ((sy[1] - sy[2]) * (gx - sx[2]) + (sx[2] - sx[1]) * (gy - sy[2])) / den
        l1 = ((sy[2] - sy[0]) * (gx - sx[2]) + (sx[0] - sx[2]) * (gy - sy[2])) / den
        l2 = 1 - l0 - l1
        inside = (l0 >= -0.02) & (l1 >= -0.02) & (l2 >= -0.02)
        if not inside.any():
            continue
        yy, xx = gy.astype(int)[inside], gx.astype(int)[inside]
        v = l0[inside, None] * values[t, 0] + l1[inside, None] * values[t, 1] + l2[inside, None] * values[t, 2]
        if depth is not None:
            z = l0[inside] * depth[t, 0] + l1[inside] * depth[t, 1] + l2[inside] * depth[t, 2]
            near = z > zbuf[yy, xx]
            yy, xx, v, z = yy[near], xx[near], v[near], z[near]
            zbuf[yy, xx] = z
        out[yy, xx] = v
        seen[yy, xx] = True
    return seen, out


def box_sum(a, r):
    """Sum over a (2r+1) square around each pixel."""
    p = np.pad(a, ((r + 1, r), (r + 1, r)) + ((0, 0),) * (a.ndim - 2))
    c = p.cumsum(0).cumsum(1)
    k = 2 * r + 1
    return c[k:, k:] - c[:-k, k:] - c[k:, :-k] + c[:-k, :-k]


def grow(mask, r):
    """Widens a mask by r pixels each way."""
    out = mask.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            out |= np.roll(np.roll(mask, dy, 0), dx, 1)
    return out


def paint_flecks_dark(doc, blob, prim, pos, uv, tri, luma, touch):
    """
    Gives each flecked triangle in the dark bands its own three corners, all pointing at a dark spot of the picture
    near it. Returns the rewritten buffer views (corners and triangles) by index.
    """
    h, w = luma.shape
    look = lambda u: luma[np.clip((u[:, 1] * h).astype(int), 0, h - 1), np.clip((u[:, 0] * w).astype(int), 0, w - 1)]
    U = uv[tri]
    samples = [U[:, 0], U[:, 1], U[:, 2], (U[:, 0] + U[:, 1]) / 2, (U[:, 1] + U[:, 2]) / 2, (U[:, 0] + U[:, 2]) / 2, U.mean(1)]
    lit = np.stack([look(u) for u in samples], 1)
    mid = pos[tri].mean(1)
    band = np.zeros(len(tri), bool)
    for y0, y1, *zmax in touch['flecks']:
        band |= (mid[:, 1] > y0) & (mid[:, 1] < y1) & (mid[:, 2] < (zmax[0] if zmax else np.inf))
    fx0, fx1, fy0, fy1 = touch['face']
    band &= ~((mid[:, 0] > fx0) & (mid[:, 0] < fx1) & (mid[:, 1] > fy0) & (mid[:, 1] < fy1) & (mid[:, 2] > 0.05))
    dark = lit.max(1) < 45
    # how dark the model is around each triangle (2 cm cells)
    cell = np.floor(mid / 0.02).astype(np.int64)
    key = (cell[:, 0] * 1000003 + cell[:, 1]) * 1000003 + cell[:, 2]
    order = np.argsort(key)
    starts = np.r_[0, np.nonzero(np.diff(key[order]))[0] + 1, len(key)]
    share = np.zeros(len(tri))
    nearest_dark = np.full(len(tri), -1)
    for a, b in zip(starts[:-1], starts[1:]):
        group = order[a:b]
        share[group] = dark[group].mean()
        ok = group[dark[group]]
        if len(ok):
            for t in group:
                nearest_dark[t] = ok[np.argmin(((mid[ok] - mid[t]) ** 2).sum(1))]
    fleck = band & (lit.max(1) > 75) & (share > 0.6) & (nearest_dark >= 0)
    picks = np.nonzero(fleck)[0]
    print(f'{len(picks)} flecked triangles painted dark')
    if not len(picks):
        return {}

    return repoint(doc, blob, prim, pos, tri, picks, U[nearest_dark[picks]].mean(1))


def smooth_shape(doc, blob, prim, pos, tri, cfg):
    """
    Evens out the shape of the face in an oval of the front (a toothy grin under a closed-mouth photo): each point there
    moves forward or back toward the middle of its neighbours, a little more each round, fading out at the oval's edge, and the light
    and shade (normals) are worked out again. Returns the rewritten buffer views (points and normals) by index.
    """
    # the tool's patches split points along their seams: join points at the same place so the face moves as one
    key = np.round(pos / 1e-5).astype(np.int64)
    _, weld, inverse = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inverse = inverse.reshape(-1)
    p = pos[weld].astype(np.float64)
    t = inverse[tri]
    edges = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    edges = np.unique(np.sort(edges, 1), axis=0)
    (cx, cy), (rx, ry) = cfg['centre'], cfg['radius']
    r = np.hypot((p[:, 0] - cx) / rx, (p[:, 1] - cy) / ry)
    move = np.clip((1 - r) / 0.4, 0, 1) * (p[:, 2] > cfg.get('front', 0.05))
    for _ in range(cfg['rounds']):
        acc = np.zeros_like(p)
        n = np.zeros(len(p))
        np.add.at(acc, edges[:, 0], p[edges[:, 1]])
        np.add.at(acc, edges[:, 1], p[edges[:, 0]])
        np.add.at(n, edges[:, 0], 1)
        np.add.at(n, edges[:, 1], 1)
        mid = acc / np.maximum(n, 1)[:, None]
        # depth only: across and up the face the points stay where the photo is laid
        p[:, 2] += (mid[:, 2] - p[:, 2]) * 0.5 * move
    new_pos = p[inverse].astype(np.float32)
    # normals: the welded faces' directions, summed by area, for the points that moved (the rest keep theirs)
    a, b, c = p[t[:, 0]], p[t[:, 1]], p[t[:, 2]]
    face_n = np.cross(b - a, c - a)
    vn = np.zeros_like(p)
    for k in range(3):
        np.add.at(vn, t[:, k], face_n)
    vn /= np.maximum(np.linalg.norm(vn, axis=1), 1e-12)[:, None]
    for _ in range(cfg.get('normal_rounds', 0)):
        # the slopes of a few points are blocky: soften them over their neighbours
        acc = vn.copy()
        np.add.at(acc, edges[:, 0], vn[edges[:, 1]])
        np.add.at(acc, edges[:, 1], vn[edges[:, 0]])
        vn = acc / np.maximum(np.linalg.norm(acc, axis=1), 1e-12)[:, None]
    attrs = prim['attributes']
    normals = accessor(doc, blob, attrs['NORMAL']).copy()
    # past the moved points too, so the welded light and shade meet the tool's own with no seam
    reach = cfg.get('normals', 1.8)
    moved = ((r < reach) & (p[:, 2] > cfg.get('front', 0.05)))[inverse]
    if 'normal_rounds' in cfg:
        # fade into the model's own slopes toward the edge, or the light changes along a line there
        k = np.clip((reach - r) / 0.4, 0, 1)[inverse][moved][:, None]
        mixed = normals[moved] * (1 - k) + vn[inverse][moved] * k
        normals[moved] = mixed / np.maximum(np.linalg.norm(mixed, axis=1), 1e-12)[:, None]
    else:
        normals[moved] = vn[inverse][moved]
    print(f'{moved.sum()} points smoothed')
    parts = {}
    for name, arr in (('POSITION', new_pos), ('NORMAL', normals.astype(np.float32))):
        a_ = doc['accessors'][attrs[name]]
        bv = doc['bufferViews'][a_['bufferView']]
        start = a_.get('byteOffset', 0)
        whole = bytearray(blob[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])
        stride = bv.get('byteStride', 12)
        if stride != 12:
            sys.exit('interleaved points are not handled')
        whole[start:start + arr.nbytes] = arr.tobytes()
        parts[a_['bufferView']] = bytes(whole)
    return parts


def unloop(doc, blob, prim, pos, tri, boxes):
    """
    Pulls loose bits of shape (a stray ring beside a lens) in level with the surface around them: points used only by
    triangles inside the boxes move, round by round, to the middle of their neighbours, while the points they share
    with the rest of the model stay put, so the bit flattens into the face like a drum skin. The light and shade
    (normals) of the moved points are worked out again. Returns the rewritten buffer views (points and normals) by index.
    """
    key = np.round(pos / 1e-5).astype(np.int64)
    _, weld, inverse = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inverse = inverse.reshape(-1)
    p = pos[weld].astype(np.float64)
    t = inverse[tri]
    mid = p[t].mean(1)
    inside = np.zeros(len(t), bool)
    for x0, x1, y0, y1, z0 in boxes:
        ax = np.abs(mid[:, 0])
        inside |= (ax > x0) & (ax < x1) & (mid[:, 1] > y0) & (mid[:, 1] < y1) & (mid[:, 2] > z0)
    free = np.zeros(len(p), bool)
    free[np.unique(t[inside])] = True
    free[np.unique(t[~inside])] = False
    edges = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    edges = np.unique(np.sort(edges, 1), axis=0)
    for _ in range(200):
        acc = np.zeros_like(p)
        n = np.zeros(len(p))
        np.add.at(acc, edges[:, 0], p[edges[:, 1]])
        np.add.at(acc, edges[:, 1], p[edges[:, 0]])
        np.add.at(n, edges[:, 0], 1)
        np.add.at(n, edges[:, 1], 1)
        p[free] = (acc / np.maximum(n, 1)[:, None])[free]
    a, b, c = p[t[:, 0]], p[t[:, 1]], p[t[:, 2]]
    face_n = np.cross(b - a, c - a)
    vn = np.zeros_like(p)
    for k in range(3):
        np.add.at(vn, t[:, k], face_n)
    vn /= np.maximum(np.linalg.norm(vn, axis=1), 1e-12)[:, None]
    attrs = prim['attributes']
    normals = accessor(doc, blob, attrs['NORMAL']).copy()
    moved = free[inverse]
    normals[moved] = vn[inverse][moved]
    print(f'{free.sum()} points pulled in')
    parts = {}
    for name, arr in (('POSITION', p[inverse].astype(np.float32)), ('NORMAL', normals.astype(np.float32))):
        a_ = doc['accessors'][attrs[name]]
        bv = doc['bufferViews'][a_['bufferView']]
        start = a_.get('byteOffset', 0)
        whole = bytearray(blob[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])
        if bv.get('byteStride', 12) != 12:
            sys.exit('interleaved points are not handled')
        whole[start:start + arr.nbytes] = arr.tobytes()
        parts[a_['bufferView']] = bytes(whole)
    return parts


def soft_normals(doc, blob, prim, pos, tri, cfg):
    """
    Evens out the light and shade over an oval of the face front. The tool cuts its picture into patches, and along a
    patch's edge the same spot on the face has two points with different slopes: the light changed sharply there, which
    showed as a hard shadow line down beside the nose and across one eye. Here every spot gets one slope, worked out from
    the faces around it and softened over its neighbours, fading into the model's own slopes at the oval's edge.
    Returns the rewritten buffer view (normals) by index.
    """
    key = np.round(pos / 1e-5).astype(np.int64)
    _, weld, inverse = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inverse = inverse.reshape(-1)
    p = pos[weld].astype(np.float64)
    t = inverse[tri]
    attrs = prim['attributes']
    old = accessor(doc, blob, attrs['NORMAL']).astype(np.float64)
    vn = np.zeros_like(p)
    if cfg.get('own'):
        # the model's own slopes, the two sides of a patch edge averaged into one
        np.add.at(vn, inverse, old)
    else:
        a, b, c = p[t[:, 0]], p[t[:, 1]], p[t[:, 2]]
        face_n = np.cross(b - a, c - a)
        for k in range(3):
            np.add.at(vn, t[:, k], face_n)
    edges = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0)
    for _ in range(cfg['rounds']):
        vn /= np.maximum(np.linalg.norm(vn, axis=1), 1e-12)[:, None]
        acc = vn.copy()
        np.add.at(acc, edges[:, 0], vn[edges[:, 1]])
        np.add.at(acc, edges[:, 1], vn[edges[:, 0]])
        vn = acc
    vn /= np.maximum(np.linalg.norm(vn, axis=1), 1e-12)[:, None]
    (cx, cy), (rx, ry) = cfg['centre'], cfg['radius']
    r = np.hypot((p[:, 0] - cx) / rx, (p[:, 1] - cy) / ry)
    k = (np.clip((1 - r) / 0.3, 0, 1) * (p[:, 2] > cfg.get('front', 0.0)))[inverse][:, None]
    new = old * (1 - k) + vn[inverse] * k
    new /= np.maximum(np.linalg.norm(new, axis=1), 1e-12)[:, None]
    print(f'{int((k > 0).sum())} points given soft light and shade')
    a_ = doc['accessors'][attrs['NORMAL']]
    bv = doc['bufferViews'][a_['bufferView']]
    whole = bytearray(blob[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])
    if bv.get('byteStride', 12) != 12:
        sys.exit('interleaved points are not handled')
    arr = new.astype(np.float32)
    start = a_.get('byteOffset', 0)
    whole[start:start + arr.nbytes] = arr.tobytes()
    return {a_['bufferView']: bytes(whole)}


def repoint(doc, blob, prim, pos, tri, picks, spot):
    """Gives each picked triangle its own three corners, all pointing at one spot of the picture. Returns the rewritten buffer views (corners and triangles) by index."""
    attrs = prim['attributes']
    corners = tri[picks].reshape(-1)
    n0 = len(pos)
    parts = {}
    for name, ai in attrs.items():
        a = doc['accessors'][ai]
        old = accessor(doc, blob, ai)
        extra = old[corners].copy()
        if name == 'TEXCOORD_0':
            extra[:] = np.repeat(spot, 3, 0)
        both = np.concatenate([old, extra]).astype(old.dtype)
        a['count'] = len(both)
        a['byteOffset'] = 0
        parts[a['bufferView']] = both.tobytes()
    new_tri = tri.astype(np.uint32).copy()
    new_tri[picks] = n0 + np.arange(len(picks) * 3).reshape(-1, 3)
    ia = doc['accessors'][prim['indices']]
    wide = n0 + len(corners) > 65535
    ia['componentType'] = 5125 if wide else 5123
    ia['byteOffset'] = 0
    parts[ia['bufferView']] = new_tri.astype(np.uint32 if wide else np.uint16).tobytes()
    return parts


def padded(seen, where):
    """
    Pixels just outside every triangle still show when the picture is filtered: give them the spot beside them,
    or the seams between the tool's patches come out as thin lines of the old colour. Returns (known, where).
    """
    known, where = seen.copy(), where.copy()
    for _ in range(4):
        acc, n = np.zeros_like(where), np.zeros(seen.shape)
        for step in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            k = np.roll(known, step, (0, 1))
            acc += np.roll(where, step, (0, 1)) * k[..., None]
            n += k
        fill = ~known & (n > 0)
        where[fill] = acc[fill] / n[fill][:, None]
        known |= fill
    return known, where


def photo_skin(ref, shrink=7):
    """How much each pixel of a photo is face (0 to 1): skin-coloured pixels, with the holes in them (eyes, brows, lips) filled, and a soft edge."""
    from PIL import ImageFilter
    r, g, b = ref[..., 0], ref[..., 1], ref[..., 2]
    skin = (r - b > 35) & (r > g) & ((ref @ [0.3, 0.59, 0.11]) > 80)
    m = Image.fromarray((skin * 255).astype(np.uint8))
    m = m.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))  # drop lone specks in the hair
    m = m.filter(ImageFilter.MaxFilter(31)).filter(ImageFilter.MinFilter(31))  # close over eyes, brows and lips
    m = m.filter(ImageFilter.MinFilter(shrink)).filter(ImageFilter.GaussianBlur(4))  # pull the edge in a little, softly
    return np.asarray(m).astype(np.float32) / 255


def delight(ref, strength):
    """
    Evens out the broad light and shade the photo was taken in (one cheek darker than the other, a shadow along the jaw):
    the model is lit again in the town, and the photo's own shading would show as dark bands on its cheeks. Only the
    broad shading goes; eyes, brows, lips and the shape of the nose keep theirs.
    """
    skin = photo_skin(ref)
    lum = ref @ [0.3, 0.59, 0.11]
    def blur(a):
        # three box blurs make a soft, nearly Gaussian one (about 28 pixels)
        for _ in range(3):
            a = box_sum(a, 16) / 33 ** 2
        return a
    broad = blur(lum * skin) / np.maximum(blur(skin), 1e-3)
    level = np.median(lum[skin > 0.5])
    gain = (level / np.maximum(broad, 1)) ** strength
    gain = 1 + (gain - 1) * skin
    return np.clip(ref * gain[..., None], 0, 255)


def thin_plate(src, dst, X, Y):
    """The smoothest bending of the plane that takes each src spot exactly to its dst spot, applied at (X, Y)."""
    n = len(src)
    kern = lambda d2: np.where(d2 > 0, d2 * np.log(np.maximum(d2, 1e-30)) / 2, 0)
    d2 = ((src[:, None, :] - src[None, :, :]) ** 2).sum(-1)
    P = np.c_[np.ones(n), src]
    A = np.zeros((n + 3, n + 3))
    A[:n, :n], A[:n, n:], A[n:, :n] = kern(d2), P, P.T
    sol = np.linalg.solve(A, np.r_[dst, np.zeros((3, 2))])
    w, a = sol[:n], sol[n:]
    out = a[0] + X[..., None] * a[1] + Y[..., None] * a[2]
    for k in range(n):
        out = out + kern((X - src[k, 0]) ** 2 + (Y - src[k, 1]) ** 2)[..., None] * w[k]
    return out[..., 0], out[..., 1]


def from_photo(cfg, seen, where, pos, xyz, facing=None, pic=None):
    """
    The photo's colour for every pixel of the model's picture, and how much of it to use (0 to 1): a fit that maps
    model spots to photo pixels (shift, turn, stretch), and an oval of the face front that fades out at its edge.
    With `facing` (the model's normals per pixel), the photo also fades where the surface turns away from the front:
    a photo taken from the front only holds true there, and stretches into streaks on the sides of the head.
    """
    ref = np.asarray(Image.open(Path(__file__).resolve().parent.parent / cfg['file']).convert('RGB')).astype(np.float32)
    if cfg.get('delight'):
        ref = delight(ref, cfg['delight'])
    known, where = padded(seen, where)
    X, Y, Z = where[..., 0], where[..., 1], where[..., 2]
    # the head is everything above this height (in the model's own units): a model that stands on y = 0 needs it higher
    head = pos[pos[:, 1] > cfg.get('head_above', 0.6)]
    front = known & (Z > head[:, 2].max() - cfg.get('depth', 0.09))
    model = np.c_[np.array(cfg['model'], float), np.ones(len(cfg['model']))]
    fit, *_ = np.linalg.lstsq(model, np.array(cfg['pixels'], float), rcond=None)
    (cx, cy), (rx, ry, *rx_left) = cfg['oval']['centre'], cfg['oval']['radius']
    rx = np.where(X > cx, rx_left[0], rx) if rx_left else rx
    r = np.hypot((X - cx) / rx, (Y - cy) / ry)
    px = X * fit[0, 0] + Y * fit[1, 0] + fit[2, 0]
    py = X * fit[0, 1] + Y * fit[1, 1] + fit[2, 1]
    if cfg.get('bend'):
        # more spots (nose, lips, the edge of the face down each side) bend the photo onto the model's own shape, so its
        # cheeks reach the model's cheeks and its lips sit on the model's mouth (a thin-plate fit through every spot)
        px, py = thin_plate(np.array(cfg['model'], float), np.array(cfg['pixels'], float), X, Y)
    weight = np.clip((1 - r) / cfg['oval']['fade'], 0, 1) * front
    if facing is not None and 'facing' in cfg:
        n0, n1 = cfg['facing']
        nz = facing[..., 2] / np.maximum(np.linalg.norm(facing, axis=-1), 1e-6)
        # the middle of the face (eyes, nose, lips) always takes the photo, whatever way its little slopes face
        weight = weight * np.maximum(np.clip((nz - n0) / (n1 - n0), 0, 1), np.clip((0.6 - r) / 0.15, 0, 1))
    if pic is not None and cfg.get('not_hair'):
        # never over the model's own hair (the tool's hairline sits lower on the forehead than the photo's)
        hair = pic.max(-1) < 70
        weight = weight * np.maximum(~hair, np.clip((0.6 - r) / 0.15, 0, 1))
    if cfg.get('skin_only'):
        # only the photo's skin and what it surrounds (eyes, brows, lips): never its hair, earrings or backdrop, where
        # the photo's face is narrower than the model's
        # (the middle of the oval always takes the photo: eyes and lips are not skin-coloured)
        skin = photo_skin(ref, cfg.get('shrink', 7))[np.clip(np.round(py).astype(int), 0, ref.shape[0] - 1), np.clip(np.round(px).astype(int), 0, ref.shape[1] - 1)]
        inner = cfg.get('inner', 0.8)
        weight = weight * np.maximum(skin, np.clip((inner - r) / 0.1, 0, 1))
    hh, ww = ref.shape[:2]
    x0 = np.clip(np.floor(px).astype(int), 0, ww - 2)
    y0 = np.clip(np.floor(py).astype(int), 0, hh - 2)
    fx, fy = np.clip(px - x0, 0, 1)[..., None], np.clip(py - y0, 0, 1)[..., None]
    colour = (ref[y0, x0] * (1 - fx) * (1 - fy) + ref[y0, x0 + 1] * fx * (1 - fy)
              + ref[y0 + 1, x0] * (1 - fx) * fy + ref[y0 + 1, x0 + 1] * fx * fy)
    return colour, weight


def photo_tint(photo, pic, skin):
    """How much to scale each colour of the model's skin to match the photo, measured on the oval's fading edge."""
    colour, weight = photo
    edge = (weight > 0) & (weight < 1) & (skin > 0.5)
    return np.median(colour[edge], 0) / np.median(pic[edge], 0)


def rebuild(doc, blob, parts):
    """The buffer with some of its views replaced (by index); the views' places in doc are updated to match."""
    views, chunks, at = [], [], 0
    for i, v in enumerate(doc['bufferViews']):
        part = parts.get(i, blob[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])
        pad = -at % 4
        chunks.append(b'\0' * pad)
        at += pad
        views.append({**v, 'byteOffset': at, 'byteLength': len(part)})
        chunks.append(part)
        at += len(part)
    doc['bufferViews'] = views
    doc['buffers'][0]['byteLength'] = at
    return b''.join(chunks)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('cast')
    ap.add_argument('--sheet', help='also write a picture of the face before and after')
    args = ap.parse_args()
    touch = TOUCH.get(args.cast)
    if not touch:
        sys.exit(f'no fixes listed for {args.cast}')
    path = CAST3D / f'{args.cast}.glb'
    doc, blob = read_glb(path)
    prim = doc['meshes'][0]['primitives'][0]
    pos = accessor(doc, blob, prim['attributes']['POSITION'])
    uv = accessor(doc, blob, prim['attributes']['TEXCOORD_0'])
    tri = accessor(doc, blob, prim['indices']).reshape(-1, 3)
    if 'unloop' in touch:
        blob = rebuild(doc, blob, unloop(doc, blob, prim, pos, tri, touch['unloop']))
        pos = accessor(doc, blob, prim['attributes']['POSITION'])
    if 'smooth' in touch:
        # first, so the picture is painted where the points now are (the inside of a grin comes forward)
        blob = rebuild(doc, blob, smooth_shape(doc, blob, prim, pos, tri, touch['smooth']))
        pos = accessor(doc, blob, prim['attributes']['POSITION'])
    if 'soft' in touch:
        blob = rebuild(doc, blob, soft_normals(doc, blob, prim, pos, tri, touch['soft']))
    tex_i = doc['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']
    view_i = doc['images'][doc['textures'][tex_i]['source']]['bufferView']
    bv = doc['bufferViews'][view_i]
    img = Image.open(io.BytesIO(blob[bv['byteOffset']:bv['byteOffset'] + bv['byteLength']])).convert('RGB')
    pic = np.asarray(img).astype(np.float32)
    h, w = pic.shape[:2]

    # where on the model each pixel of the picture sits
    seen, where = raster(uv[tri] * [w, h], pos[tri].astype(np.float32), (w, h))
    X, Y, Z = where[..., 0], where[..., 1], where[..., 2]
    head = pos[pos[:, 1] > touch.get('photo', {}).get('head_above', 0.6)]
    front = Z > head[:, 2].max() - 0.07  # the front of the face, not the back of the head

    # a straight-on view of the face, to find the brows by colour and to show before/after
    fx0, fx1, fy0, fy1 = touch['face']
    per_m = 3000
    fw, fh = int((fx1 - fx0) * per_m), int((fy1 - fy0) * per_m)

    def face_view(p):
        corners = np.stack([(pos[tri][..., 0] - fx0) * per_m, (fy1 - pos[tri][..., 1]) * per_m], -1)
        near = ((pos[tri][..., 1] > fy0 - 0.05) & (pos[tri][..., 2] > 0)).any(1)
        hit, at = raster(corners[near], uv[tri][near].astype(np.float32), (fw, fh), pos[tri][near][..., 2])
        view = p[np.clip((at[..., 1] * h).astype(int), 0, h - 1), np.clip((at[..., 0] * w).astype(int), 0, w - 1)]
        return view * hit[..., None]

    before = face_view(pic)
    luma = pic @ [0.3, 0.59, 0.11]
    out = pic.copy()

    new_images = {}
    photo = None
    if 'photo' in touch:
        facing = None
        if 'facing' in touch['photo']:
            nrm = accessor(doc, blob, prim['attributes']['NORMAL'])
            nseen, facing = raster(uv[tri] * [w, h], nrm[tri].astype(np.float32), (w, h))
            facing = padded(nseen, facing)[1]
        photo = from_photo(touch['photo'], seen, where, pos, (X, Y, Z), facing, pic)

    if 'skin' in touch:
        r, g, b = pic[..., 0], pic[..., 1], pic[..., 2]
        # soft edges, so shading painted into the picture doesn't turn into patches; gold badges (very little blue) are not skin
        skin = np.clip((r - b - 35) / 30, 0, 1) * np.clip((luma - 90) / 30, 0, 1) * (r > g) * (g > b)
        skin = skin * np.clip((b / np.maximum(r, 1) - 0.25) / 0.13, 0, 1)
        tint = np.array(touch['skin']) if touch['skin'] != 'photo' else photo_tint(photo, pic, skin)
        out = out * (1 - skin[..., None]) + out * tint * skin[..., None]

    if photo is not None:
        colour, weight = photo
        if touch['photo'].get('even') and 'skin' in touch:
            # where the photo fades out on the face (the sides of the cheeks and jaw), the model's own picture shows
            # through with the tool's grin painted in it (dimples, creases): even it out to one skin colour first,
            # the photo's own, so only the model's shape shades it
            known, near = padded(seen, where)
            (cx, cy), (rx, ry, *_) = touch['photo']['oval']['centre'], touch['photo']['oval']['radius']
            reach = touch['photo']['even']
            d = np.hypot((near[..., 0] - cx) / (rx * reach), (near[..., 1] - cy) / (ry * reach))
            flat = np.median(colour[(weight > 0.5) & (weight < 0.95)], 0)
            k = np.clip((1 - d) / 0.25, 0, 1) * known * (near[..., 2] > 0) * skin
            out = out * (1 - k[..., None]) + flat * k[..., None]
        out = out * (1 - weight[..., None]) + colour * weight[..., None]
        nt = doc['materials'][0].get('normalTexture')
        if touch['photo'].get('flatten') and nt:
            # the tool's bumps (a toothy grin's lips and creases) would still shade the photo: under it, the surface
            # takes its shape from the model's points alone
            nview = doc['images'][doc['textures'][nt['index']]['source']]['bufferView']
            nb = doc['bufferViews'][nview]
            nimg = Image.open(io.BytesIO(blob[nb['byteOffset']:nb['byteOffset'] + nb['byteLength']])).convert('RGB')
            npic = np.asarray(nimg).astype(np.float32)
            nh, nw = npic.shape[:2]
            wt = np.asarray(Image.fromarray((weight * 255).astype(np.uint8)).resize((nw, nh), Image.BILINEAR)) / 255
            npic = npic * (1 - wt[..., None]) + np.array([128, 128, 255]) * wt[..., None]
            nbuf = io.BytesIO()
            Image.fromarray(npic.clip(0, 255).astype(np.uint8)).save(nbuf, 'JPEG', quality=90)
            new_images[nview] = nbuf.getvalue()

    if 'lift' in touch:
        # lighter where the photo's own shadow falls on a part the model already shades (under the nose)
        known, near = padded(seen, where)
        for (cx, cy), (rx, ry), gain in touch['lift']:
            d = np.hypot((near[..., 0] - cx) / rx, (near[..., 1] - cy) / ry)
            k = np.clip(1 - d, 0, 1) ** 0.5 * (known & (near[..., 2] > 0.02))
            out = out * (1 + (gain - 1) * k[..., None])

    if 'specks' in touch:
        # thin dark lines of hair along the edges of the tool's skin patches (the seams pick up the hair patch next
        # to them in the picture): dark pixels in these boxes, seams included, take the skin around them
        known, near = padded(seen, where)
        PX, PY, PZ = near[..., 0], near[..., 1], near[..., 2]
        lum = out @ [0.3, 0.59, 0.11]
        for x0, x1, y0, y1 in touch['specks']:
            box = known & (PZ > 0.02) & (PX > x0) & (PX < x1) & (PY > y0) & (PY < y1)
            dark = grow(box & (lum < 120), 1) & box
            # beside a photo face, the skin around them is the photo's (its colour where it fades out), not the model's
            fill = np.median(photo[0][(photo[1] > 0.5) & (photo[1] < 0.95)], 0) if touch.get('specks_photo') else np.median(out[box & ~dark], 0)
            out[dark] = fill

    if 'streaks' in touch:
        # the other way round: a light streak painted down the dark hair beside her face takes the hair's colour
        known, near = padded(seen, where)
        PX, PY, PZ = near[..., 0], near[..., 1], near[..., 2]
        lum = out @ [0.3, 0.59, 0.11]
        for x0, x1, y0, y1 in touch['streaks']:
            box = known & (PZ > 0.0) & (PX > x0) & (PX < x1) & (PY > y0) & (PY < y1)
            light = grow(box & (lum > 45), 1) & box
            out[light] = np.median(out[box & ~light], 0)

    if 'brows' in touch:
        bx0, bx1, by0, by1 = touch['brows']['box']
        view_l = before @ [0.3, 0.59, 0.11]
        col_x = lambda x: ((x - fx0) * per_m).astype(int)
        row_y = lambda y: ((fy1 - y) * per_m).astype(int)
        r0, r1, c0, c1 = int((fy1 - by1) * per_m), int((fy1 - by0) * per_m), int((bx0 - fx0) * per_m), int((bx1 - fx0) * per_m)
        brow = np.zeros(view_l.shape, bool)
        brow[r0:r1, c0:c1] = view_l[r0:r1, c0:c1] < 150
        # hair that runs in past the box's edge is not brow: follow it in from the edges
        hair = brow & ~grow(np.pad(np.ones((r1 - r0 - 2, c1 - c0 - 2), bool), ((r0 + 1, fh - r1 + 1), (c0 + 1, fw - c1 + 1))), 0)
        for _ in range(80):
            hair = grow(hair, 1) & brow
        brow &= ~hair
        brow = ~grow(~grow(brow, 2), 2)  # close small light gaps inside the brow
        top, bottom = (int(round(t * per_m)) for t in touch['brows']['thin'])
        kept = brow.copy()
        for d in range(1, top + 1):
            kept &= np.roll(brow, d, 0)  # pixel d rows above is brow too: drop the top rows
        for d in range(1, bottom + 1):
            kept &= np.roll(brow, -d, 0)
        # the soft edge the old, thicker brow left behind goes too
        cut = brow & ~kept
        near = grow(cut, 3)
        near[:r0] = near[r1:] = False
        brow |= near & (view_l < 178)
        forehead = before[max(0, r0 - 30):r0 - 8, c0:c1].reshape(-1, 3)
        skin_col = np.median(forehead[(forehead @ [0.3, 0.59, 0.11]) > 120], 0) * touch.get('skin', (1, 1, 1))
        inbox = seen & front & (X > bx0) & (X < bx1) & (Y > by0 - 0.004) & (Y < by1 + 0.004)
        rr, cc = np.clip(row_y(Y[inbox]), 0, fh - 1), np.clip(col_x(X[inbox]), 0, fw - 1)
        # a soft edge: how much of the kept brow covers each spot, over a few pixels
        soft = box_sum(kept.astype(np.float32), 1) / 9
        was, how = brow[rr, cc], soft[rr, cc]
        idx = np.argwhere(inbox)[was]
        how = how[was][:, None]
        colour, mix = touch['brows']['tint']
        darker = out[idx[:, 0], idx[:, 1]] * (1 - mix) + np.array(colour) * mix
        out[idx[:, 0], idx[:, 1]] = skin_col * (1 - how) + darker * how

    if 'bindi' in touch:
        cx, cy = touch['bindi']['at']
        rad = touch['bindi']['radius']
        d = np.hypot(X - cx, Y - cy)
        a = np.clip((rad - d) / (rad * 0.25) + 0.5, 0, 1) * (seen & front)
        out = out * (1 - a[..., None]) + np.array(touch['bindi']['colour']) * a[..., None]

    if 'flecks' in touch:
        blob = rebuild(doc, blob, paint_flecks_dark(doc, blob, prim, pos, uv, tri, luma, touch))

    # put the new pictures back in place of the old ones
    out = np.clip(out, 0, 255).astype(np.uint8)
    buf = io.BytesIO()
    Image.fromarray(out).save(buf, 'JPEG', quality=90)
    blob = rebuild(doc, blob, {view_i: buf.getvalue(), **new_images})
    path.write_bytes(write_glb(doc, blob))
    print(f'{path}: {path.stat().st_size // 1024} KB')

    if args.sheet:
        after = face_view(out.astype(np.float32))
        sheet = np.concatenate([before, np.full((fh, 12, 3), 255), after], 1).clip(0, 255).astype(np.uint8)
        Image.fromarray(sheet).save(args.sheet)


if __name__ == '__main__':
    main()
