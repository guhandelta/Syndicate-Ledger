#!/usr/bin/env python3
"""
Cuts the surface skins the harbor props wear from Guha's prop art (assets/props/harbor/<name>.webp).

The props are built in 3D (src/town/harbor.ts) and each part is painted in a colour from the art. On its own a flat
colour loses everything that makes the art look worn: wood grain, nail heads, rust runs, chipped paint, moss, the
blocks of the lighthouse. So a patch of each surface is cut from the art, made to tile without a seam, and turned
into a "detail" picture: each colour channel is scaled so it averages SKIN_MEAN (in linear light). The town lays
the picture over the part's own colour, which keeps the part's colour on average while the grain, rust and wear
come from Guha's drawing.

    src/town/props/skin-<name>.webp     one per entry in SKINS, SIZE pixels square

    python3 scripts/make-prop-skins.py
    python3 scripts/make-prop-skins.py --sheet check.png   # also show where each patch is cut, and the tiled skins

New art with the same name: drop it in assets/props/harbor and re-run. If the drawing moved, fix the boxes below.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets' / 'props' / 'harbor'
OUT = ROOT / 'src' / 'town' / 'props'

SIZE = 256
# How much of the patch's broad light and shade to keep (0 none, 1 all). The art is lit from one side and its
# low-poly facets shade in big steps; the town lights the props itself, so most of that is taken out and the fine
# detail (grain, rust, chips) stays.
BROAD = 0.2
# Each channel's average, in linear light, after scaling. harbor.ts brightens the part's colour by 1 / SKIN_MEAN to
# match (SKIN_MEAN in harbor.ts must be the same number).
SKIN_MEAN = 0.6

# name: (art, box (left, top, right, bottom) or four corners (top left, top right, bottom right, bottom left), turn)
# `turn` lays the grain the way harbor.ts expects: wood grain runs across the picture (along u).
SKINS = {
    'wood': ('crate-stack', [(590, 543), (1170, 505), (1170, 558), (590, 596)], 0),  # a crate's top board: grain, knots, scuffs
    'stave': ('barrel-cluster', (540, 548, 985, 632), 0),  # barrel staves between two hoops: grain runs up the picture
    'plank': ('harbor-bench', [(300, 128), (1060, 102), (1060, 160), (300, 195)], 0),  # the bench's back slat: grey wood, blue paint, moss
    'iron': ('bollards', (985, 275, 1225, 330), 0),  # a bollard post: dark iron with rust
    'rust': ('bollards', [(700, 852), (1000, 790), (1000, 806), (700, 876)], 0),  # the base plate's edge: rust and moss
    'yellow': ('harbor-crane', (270, 368, 378, 462), 0),  # the crane cab's wall: yellow paint, rust runs
    'steel': ('harbor-crane', (552, 735, 588, 850), 0),  # the crane's leg: grey steel, rust, salt
    'hull': ('fishing-trawler', (160, 706, 860, 790), 0),  # the trawler's side: worn paint, rust runs
    'cabin': ('fishing-trawler', (737, 485, 790, 600), 0),  # the wheelhouse: off-white with rust streaks
    'paint': ('small-skiff', (420, 615, 1120, 700), 0),  # the skiff's side: chipped blue paint
    'stone': ('lighthouse', (660, 590, 770, 700), 0),  # the tower: stone blocks
    'rock': ('lighthouse', (270, 1060, 420, 1140), 0),  # the island's rock
    'rope': ('bollards', [(300, 545), (640, 560), (640, 610), (300, 595)], 0),  # the mooring line's twist
}


def to_linear(a: np.ndarray) -> np.ndarray:
    a = a / 255.0
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def to_srgb(a: np.ndarray) -> np.ndarray:
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055) * 255


def patch(img: Image.Image, where) -> Image.Image:
    img = img.convert('RGB')
    if len(where) == 4 and isinstance(where[0], tuple):
        rows, rhs = [], []
        for (x, y), (u, v) in zip(where, [(0, 0), (SIZE, 0), (SIZE, SIZE), (0, SIZE)]):
            rows.append([u, v, 1, 0, 0, 0, -x * u, -x * v])
            rows.append([0, 0, 0, u, v, 1, -y * u, -y * v])
            rhs += [x, y]
        coeffs = np.linalg.solve(np.array(rows, float), np.array(rhs, float))
        return img.transform((SIZE, SIZE), Image.PERSPECTIVE, tuple(coeffs), Image.BICUBIC)
    return img.crop(where).resize((SIZE, SIZE), Image.LANCZOS)


def seamless(a: np.ndarray) -> np.ndarray:
    """Blends the patch with itself moved by half its size, so the picture's edges meet without a seam: the middle
    shows the patch, the edges show the moved copy (whose own seam lies in the middle, where it is hidden)."""
    n = a.shape[0]
    t = np.minimum(np.arange(n), n - 1 - np.arange(n)) / (n / 2)  # 0 at the edges, 1 in the middle
    t = np.clip(t * 1.6, 0, 1)
    t = t * t * (3 - 2 * t)
    w = np.outer(t, t)[..., None]
    moved = np.roll(a, (n // 2, n // 2), axis=(0, 1))
    return a * w + moved * (1 - w)


def skin(name: str) -> Image.Image:
    art, where, turn = SKINS[name]
    p = patch(Image.open(SRC / f'{art}.webp'), where)
    if turn:
        p = p.rotate(turn, expand=True)
    lin = to_linear(np.asarray(p).astype(float))
    broad = to_linear(np.asarray(p.filter(ImageFilter.GaussianBlur(SIZE / 6))).astype(float))
    lin = seamless(lin / np.maximum(broad, 1e-3) ** (1 - BROAD))
    lin = lin * (SKIN_MEAN / lin.reshape(-1, 3).mean(axis=0))
    return Image.fromarray(to_srgb(lin).round().astype(np.uint8))


def main(argv):
    OUT.mkdir(parents=True, exist_ok=True)
    made = {}
    for name in SKINS:
        made[name] = skin(name)
        path = OUT / f'skin-{name}.webp'
        made[name].save(path, quality=80, method=6)
        print(f'skin-{name}.webp {SIZE}x{SIZE} {path.stat().st_size // 1024} KB')
    if '--sheet' in argv:
        cell = 256
        sheet = Image.new('RGB', (cell * 3, cell * len(SKINS)), 'white')
        for i, (name, (art, where, _)) in enumerate(SKINS.items()):
            im = Image.open(SRC / f'{art}.webp').convert('RGB')
            d = ImageDraw.Draw(im)
            if isinstance(where[0], tuple):
                d.polygon(where, outline=(255, 0, 0), width=5)
            else:
                d.rectangle(where, outline=(255, 0, 0), width=5)
            im.thumbnail((cell, cell))
            sheet.paste(im, (0, i * cell))
            sheet.paste(patch(Image.open(SRC / f'{art}.webp'), where), (cell, i * cell))
            tiled = Image.new('RGB', (cell * 2, cell * 2))
            for x in (0, cell):
                for y in (0, cell):
                    tiled.paste(made[name], (x, y))
            sheet.paste(tiled.resize((cell, cell)), (cell * 2, i * cell))
        sheet.save(argv[argv.index('--sheet') + 1])


if __name__ == '__main__':
    main(sys.argv[1:])
