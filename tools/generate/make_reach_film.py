"""The moving athlete of the sit and reach page: the animator's drawings on one sheet, and the styles that play it.

python tools/generate/make_reach_film.py <reach.html of the sprite animator>
Writes web/reach-film.webp and web/styles/reach-film.css, and prints the places src/tests/sit-reach/drawing.js needs.
"""
import sys

import numpy as np
from film import TOP, TROUSERS, F, Film, drawings, low, soles, write_css
from make_height_film import no_green
from scipy import ndimage as nd

TALL = 138  # the standing athlete on the page, in units of its drawing
DENSITY = 3.2  # picture points for one unit: many drawings, so a little less than on the other pages

# The animator's drawings: 0 standing, 47 sitting with the hands on the thighs, 64 leaning forward, 73 the farthest
# reach, 76 the same with the eyes closed, 82 half up again with a smile.
SIT, LEAN, FAR, BLINK, SMILE = 47, 64, 73, 76, 82
SMEARED = (34, 37)  # in-between drawings with a grey hand or foot: the one before stays a little longer
run = lambda a, b: [(k, F * (1.5 if k + 1 in SMEARED else 1)) for k in range(a, b) if k not in SMEARED]
back = lambda a, b: [(k, F) for k in range(a, b, -1)]
STAND = [(0, 1300)]
DOWN = run(1, SIT) + [(SIT, 700)]
REACH = run(SIT + 1, FAR) + [(FAR, 250)]
SECONDS = 2  # the hold, as in the app
SHUT = run(FAR + 1, BLINK) + [(BLINK, 2 * F)] + back(BLINK - 1, FAR)
HOLD = [(FAR, 900)] + SHUT + [(FAR, SECONDS * 1000 - 900 - sum(t for _, t in SHUT))]
RESULT = [(FAR, 1300)]
UP = back(FAR - 1, LEAN - 1) + run(BLINK + 1, SMILE) + [(SMILE, 1700)]
FILM = STAND + DOWN + REACH + HOLD + RESULT + UP


# How big the athlete was drawn, measured on the features of the face (drawing: size): the seated body came out larger
# than the standing one, and while leaning forward the head grew once more. one_size() takes both back.
BODY = {0: 1, 6: 1.066, 11: 1.105, 18: 1.1, 22: 1.13, 40: 1.134, 45: 1.165, 82: 1.165}
HEAD = {0: 1, 51: 1, 55: 1.044, 59: 1.07, 64: 1.066, 76: 1.075, 77: 1.066, 82: 1.08}
SEATED = 18  # from here on the hips stay where they are, before that the feet


def head_of(a):
    """The middle of the hair and its half width, in points."""
    c = a[..., :3].astype(int)
    brown = (a[..., 3] > 200) & (c[..., 0] - c[..., 2] > 25) & (c[..., 0] < 150) & (c[..., 0] > 50)
    names, _ = nd.label(nd.binary_opening(brown, iterations=4))
    ys, xs = np.nonzero(names == np.bincount(names[names > 0]).argmax())
    return (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2, (xs.max() - xs.min()) / 2


def one_size(all_):
    """The athlete at one size in every drawing; also returns where a point of the seated drawings has gone."""
    n = len(all_)
    curve = lambda d: nd.gaussian_filter1d(np.interp(range(n), list(d), list(d.values())), 1.5, mode="nearest")
    body, head = curve(BODY), curve(HEAD)
    body[0] = 1
    where = np.array([head_of(a) for a in all_])
    for a, b in ((0, 77), (77, n)):  # 77 begins again from the lean
        where[a:b] = nd.gaussian_filter1d(where[a:b], 1.5, axis=0, mode="nearest")
    h, w = all_[0].shape[:2]
    feet = np.array([w / 2 + sum(soles(all_[0])) / 2, low(all_[0])])
    c = all_[SIT][..., :3].astype(int)
    navy = nd.binary_opening((all_[SIT][..., 3] > 200) & (c[..., 2] > c[..., 0]) & (c[..., 2] < 118), iterations=6)
    ys, xs = np.nonzero(navy)
    hips = np.array([xs.min() + 60, np.percentile(ys[xs < xs.min() + 90], 99)])
    hips_at = feet + (hips - feet) / body[SEATED]
    y, x = np.indices((h, w), np.float32)
    out = []
    for k, a in enumerate(all_):
        old, new = (feet, feet) if k < SEATED else (hips, hips_at)
        px, py = old[0] + (x - new[0]) * body[k], old[1] + (y - new[1]) * body[k]
        cx, cy, r = where[k]
        share = np.clip((1.5 - np.hypot(px - cx, py - cy) / r) / 0.45, 0, 1)
        grow = 1 + (head[k] - 1) * share * share * (3 - 2 * share)
        nx, ny = cx, cy + 0.9 * r  # the neck stays
        px, py = nx + (px - nx) * grow, ny + (py - ny) * grow
        b = a.astype(np.float32)
        b[..., :3] *= b[..., 3:] / 255
        b = np.dstack([nd.map_coordinates(b[..., i], [py, px], order=1) for i in range(4)])
        b[..., :3] = np.where(b[..., 3:] > 0, b[..., :3] * 255 / np.maximum(b[..., 3:], 1), 0)
        out.append(b.clip(0, 255).round().astype(np.uint8))
    return out, lambda p: hips_at + (np.array(p) - hips) / body[FAR]


def same_blue(a):
    """The clothes of these drawings in the blue and the navy of the other pages (film.py)."""
    c = a[..., :3].astype(np.float32)
    red, blue, light = c[..., 0], c[..., 2], c.mean(-1)
    cloth = np.clip((blue - red - 8) / 14, 0, 1)
    top = nd.gaussian_filter(np.clip((blue - red - 55) / 25, 0, 1), 0.8)[..., None]
    tone_top = np.clip(light / 108, 0.35, 1.35) ** 1.25
    tone_low = np.clip(light / 62, 0.4, 1.5) ** 1.1
    new = TOP * tone_top[..., None] * top + TROUSERS * tone_low[..., None] * (1 - top)
    pale = np.clip((light - 135) / 80, 0, 1)[..., None]
    new = new * (1 - pale) + 250 * pale
    a[..., :3] = np.clip(c * (1 - cloth[..., None]) + new * cloth[..., None], 0, 255)
    return a


def main(path):
    all_ = [same_blue(no_green(a)) for a in drawings(path)]
    assert len(all_) == SMILE + 1, "the animator's plan has changed: look at the numbers above"
    all_, gone = one_size(all_)
    film = Film(all_, FILM, 0, TALL, DENSITY, 10)
    film.save("reach-film.webp")
    # the lines of the page before and after, for drawing.js: units from the feet of the standing athlete
    zero = np.array([film.foot * film.unit, 0])
    x0 = all_[0].shape[1] / 2 - film.left * film.unit
    for name, (x, y) in {"heels": (12, 5), "tips": (32, 9)}.items():
        old = np.array([x * film.unit + x0 + zero[0], film.floor + y * film.unit])
        print(name, "move by", np.round((gone(old) - old) / film.unit, 1))
    ms = lambda part: sum(t for _, t in part)
    long, pc = f"{film.total / 1000:.2f}s", film.pc
    hold = ms(STAND + DOWN + REACH)
    done = hold + ms(HOLD)
    css = (
        "/* The moving athlete of the sit and reach page. GENERATED by tools/generate/make_reach_film.py. */\n\n"
        "/* With no motion wanted: the farthest reach, with its lines. */\n"
        f".sr-film {{\n  transform: {film.place[FAR]};\n  animation: sr-film {long} step-end infinite;\n}}\n"
        ".sr-draw {\n  stroke-dasharray: 1;\n}\n"
        f".sr-body {{\n  animation: sr-body {long} linear infinite;\n}}\n"
        f".sr-up {{\n  opacity: 0;\n  animation: sr-up {long} linear infinite;\n}}\n"
        f".sr-down {{\n  animation: sr-down {long} linear infinite;\n}}\n"
    )
    for n in ("heels", "tips", "gap"):
        css += f".sr-show-{n} {{\n  animation: sr-{n} {long} ease-out infinite;\n}}\n"
    css += film.show("sr-heels", hold - 700, 350) + film.show("sr-tips", done + 100, 300)
    css += film.show("sr-gap", done + 400, 350) + film.timer("sr", hold, SECONDS)
    # the soft beginning and end, and the shadow: small under the feet, then wide under the seated body
    css += (
        f"@keyframes sr-body {{\n  0%,\n  100% {{\n    opacity: 0;\n  }}\n"
        f"  {pc(250)},\n  {pc(film.total - 300)} {{\n    opacity: 1;\n  }}\n}}\n"
    )
    a, b = film.first(11), film.first(36)
    for n, one, two in (("up", 1, 0), ("down", 0, 1)):
        css += (
            f"@keyframes sr-{n} {{\n  0%,\n  {pc(a)} {{\n    opacity: {one};\n  }}\n"
            f"  {pc(b)},\n  100% {{\n    opacity: {two};\n  }}\n}}\n"
        )
    write_css("reach-film.css", css + film.steps("sr-film"))


if __name__ == "__main__":
    main(sys.argv[1])
