#!/usr/bin/env python3
"""
Cuts the few pictures the harbor props wear from Guha's prop art (assets/props/harbor/<name>.webp).

Most harbor props are built in 3D in the art's colours (src/town/harbor.ts). A few things are best shown as the art
draws them, so they are cut out here on a transparent background and laid on a flat or waving piece in the town:

    src/town/props/tea-sign.webp        the tea stall's painted board, squared up from its three-quarter view
    src/town/props/laundry-1..5.webp    the five things on the washing line (two shirts, a cloth, a towel, a sheet)
    src/town/props/nets.webp            the three nets hanging from their rack
    src/town/props/trawler-net.webp     the green net, which the trawler hangs from its gantry

    python3 scripts/make-prop-art.py
    python3 scripts/make-prop-art.py --sheet check.png   # also draw the cut boxes over the art, to check them

New art with the same name: drop it in assets/props/harbor and re-run. If the drawing moved, fix the boxes below
(pixels of the art).
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets' / 'props' / 'harbor'
OUT = ROOT / 'src' / 'town' / 'props'

# The painted board of the tea sign: its four corners (top left, top right, bottom right, bottom left), and the size
# of the squared-up picture.
TEA_BOARD = [(398, 215), (940, 183), (1050, 890), (488, 950)]
TEA_SIZE = (384, 464)

# Each thing on the washing line: (left, top, right, bottom). The top sits on the rope.
LAUNDRY = [(262, 228, 532, 582), (518, 268, 778, 682), (772, 288, 998, 562), (976, 258, 1122, 592), (1116, 218, 1348, 618)]
# The nets and their rack, and the green net alone for the trawler.
NETS = (225, 10, 1310, 1005)
TRAWLER_NET = (600, 120, 960, 920)

# How far (in RGB distance) a pixel can be from the grey backdrop and still count as backdrop.
TOL = 22


def backdrop_mask(img: Image.Image, tol: int = TOL) -> np.ndarray:
    """True where the picture is the plain grey backdrop, found by flooding in from the edges."""
    a = np.asarray(img.convert('RGB')).astype(int)
    h, w, _ = a.shape
    grey = np.median(np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]]), axis=0)
    near = (np.abs(a - grey).sum(axis=2) < tol) & (a.max(axis=2) - a.min(axis=2) < 10)
    seen = np.zeros((h, w), bool)
    stack = [(y, x) for x in range(w) for y in (0, h - 1)] + [(y, x) for y in range(h) for x in (0, w - 1)]
    while stack:
        y, x = stack.pop()
        if y < 0 or y >= h or x < 0 or x >= w or seen[y, x] or not near[y, x]:
            continue
        seen[y, x] = True
        stack += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
    # holes in a net are backdrop too, even when the net closes round them
    if tol > TOL:
        seen |= near
    return seen


def largest_part(solid: np.ndarray, thin: int) -> np.ndarray:
    """Keeps the biggest piece of the picture, dropping anything joined to it only by a strand thinner than `thin`
    pixels (the washing line and the edges of the things next to it on the line)."""
    core = np.asarray(Image.fromarray(solid.astype(np.uint8) * 255).filter(ImageFilter.MinFilter(thin))) > 0
    h, w = core.shape
    label = np.zeros((h, w), int)
    sizes = [0]
    for y0 in range(h):
        for x0 in range(w):
            if not core[y0, x0] or label[y0, x0]:
                continue
            n = len(sizes)
            sizes.append(0)
            stack = [(y0, x0)]
            while stack:
                y, x = stack.pop()
                if y < 0 or y >= h or x < 0 or x >= w or label[y, x] or not core[y, x]:
                    continue
                label[y, x] = n
                sizes[n] += 1
                stack += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
    keep = label == int(np.argmax(sizes))
    grown = np.asarray(Image.fromarray(keep.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(thin + 2))) > 0
    return solid & grown


def cut(img: Image.Image, box, tol: int = TOL, thin: int = 0) -> Image.Image:
    piece = img.crop(box).convert('RGB')
    bg = backdrop_mask(piece, tol)
    solid = ~bg
    if thin:
        solid = largest_part(solid, thin)
    alpha = Image.fromarray(np.where(solid, 255, 0).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    piece.putalpha(alpha)
    return piece


def square_up(img: Image.Image, corners, size) -> Image.Image:
    """Warps a four-cornered patch of the picture to a plain rectangle."""
    w, h = size
    # PIL's perspective transform maps output pixels back to input ones: solve for those eight numbers
    rows, rhs = [], []
    for (x, y), (u, v) in zip(corners, [(0, 0), (w, 0), (w, h), (0, h)]):
        rows.append([u, v, 1, 0, 0, 0, -x * u, -x * v])
        rows.append([0, 0, 0, u, v, 1, -y * u, -y * v])
        rhs += [x, y]
    coeffs = np.linalg.solve(np.array(rows, float), np.array(rhs, float))
    return img.convert('RGB').transform(size, Image.PERSPECTIVE, tuple(coeffs), Image.BICUBIC)


def save(img: Image.Image, name: str, height: int):
    if img.height > height:
        img = img.resize((round(img.width * height / img.height), height), Image.LANCZOS)
    img.save(OUT / f'{name}.webp', quality=82, method=6)
    print(f'{name}.webp {img.width}x{img.height} {(OUT / f"{name}.webp").stat().st_size // 1024} KB')


def main(argv):
    OUT.mkdir(parents=True, exist_ok=True)
    tea = Image.open(SRC / 'tea-stall-sign.webp')
    save(square_up(tea, TEA_BOARD, TEA_SIZE), 'tea-sign', 464)
    laundry = Image.open(SRC / 'laundry-line.webp')
    for i, box in enumerate(LAUNDRY):
        save(cut(laundry, box, thin=13), f'laundry-{i + 1}', 256)
    nets = Image.open(SRC / 'fishing-nets.webp')
    save(cut(nets, NETS, tol=30), 'nets', 600)
    save(cut(nets, TRAWLER_NET, tol=30), 'trawler-net', 400)
    if '--sheet' in argv:
        out = argv[argv.index('--sheet') + 1]
        sheets = []
        for name, boxes in [('tea-stall-sign', [TEA_BOARD]), ('laundry-line', LAUNDRY), ('fishing-nets', [NETS, TRAWLER_NET])]:
            im = Image.open(SRC / f'{name}.webp').convert('RGB')
            d = ImageDraw.Draw(im)
            for b in boxes:
                if isinstance(b[0], tuple):
                    d.polygon(b, outline=(255, 0, 0), width=4)
                else:
                    d.rectangle(b, outline=(255, 0, 0), width=4)
            im.thumbnail((768, 768))
            sheets.append(im)
        sheet = Image.new('RGB', (sum(s.width for s in sheets), max(s.height for s in sheets)), 'white')
        x = 0
        for s in sheets:
            sheet.paste(s, (x, 0))
            x += s.width
        sheet.save(out)


if __name__ == '__main__':
    main(sys.argv[1:])
