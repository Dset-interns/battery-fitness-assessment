"""The moving athlete of the ball throw page: the animator's drawings on one sheet, the ball, and the styles that play it.

python tools/generate/make_throw_film.py <the folder of the sheet of poses>
The drawings (swing.py of the sprite animator) all show one athlete at one size. The ball is in the drawings until it
leaves the hands; from there on it is a picture of its own that flies over the page, and gravity alone decides its way.
Writes web/throw-film.webp, web/throw-ball.webp and web/styles/throw-film.css, and prints the places
src/tests/ball-throw/drawing.js needs.
"""
import os
import sys

import numpy as np
from film import ROOT, Film, along, drawn, heart, low, soles, top, write_css
from PIL import Image
from scipy import ndimage as nd

TALL = 96  # the standing athlete on the page, in units of its drawing
DENSITY = 3.6
G = 9.81 * TALL / 1.65  # gravity: the athlete is about 1.65 m tall
HOP = G * 0.3**2 / 8  # a hop of the ball of 0.3 s, in units
FAR = 227.8  # from the heels to where the ball lands, in units
RISE = 45  # how far the ball still rises after it has left the hands, in units
# The drawings: 0 standing, 22 the ball at its lowest, 63 the ball leaves the hands, 64 empty hands, 84 standing again.
DEEP, HELD, AWAY, LAST = 22, 63, 64, 84
# In-betweens that are not clean.
SMEARED = {1, 2, 3, 21, 23, 36, 37, 38, 39, 45, 46, 47, 48, 57, 58, 59, 60, 61}
FAST, SLOW = 1 / 60, 1 / 30  # how long one step of the film lasts, s
smooth = lambda x: x**3 * (10 - 15 * x + 6 * x * x)
SECONDS = 2  # standing still before the throw, as in the app


def ball_picture(size=96):
    """The ball without hands: the same orange, lighter at the upper left, darker below."""
    n = size * 4
    y, x = (np.mgrid[0:n, 0:n] + 0.5) / n * 2 - 1
    r = np.hypot(x, y)
    light = np.clip(1.02 - 0.20 * (x * 0.35 + y) - 0.16 * r**4, 0, 1.2)[..., None]
    rgb = np.clip(np.array([246, 120, 44]) * light, 0, 255)
    out = np.dstack([rgb, np.where(r < 0.985, 255, 0)]).astype(np.uint8)
    Image.fromarray(out).resize((size, size), Image.LANCZOS).save(os.path.join(ROOT, "web/throw-ball.webp"), quality=90)


def order(a, b):
    return [k for k in range(a, b + 1) if k not in SMEARED]


def ball_in(a):
    """The middle and the radius of the ball in the hands, points of the canvas."""
    c = a.astype(int)
    orange = (c[..., 3] > 200) & (c[..., 0] > 200) & (c[..., 0] - c[..., 2] > 140) & (c[..., 1] < 160)
    names, _ = nd.label(orange)
    ys, xs = np.nonzero(names == np.bincount(names[names > 0]).argmax())
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    return np.array([(x0 + x1) / 2, (y0 + y1) / 2]), max(x1 - x0, y1 - y0) / 2


def main(folder):
    all_, _ = drawn(folder)
    assert len(all_) == LAST + 1, "the animator's plan has changed: look at the numbers above"
    unit = (low(all_[0]) - top(all_[0])) / TALL
    x0 = -soles(all_[0])[0] / unit  # the page counts from the heels
    balls = {k: ball_in(all_[k])[0] / unit for k in order(0, HELD)}
    hearts = {k: heart(all_[k]) / unit for k in range(AWAY, LAST + 1)}
    r = ball_in(all_[HELD])[1] / unit
    out = balls[HELD] + [x0 - all_[0].shape[1] / 2 / unit, -low(all_[0]) / unit]  # where the ball leaves the hands
    vy = np.sqrt(2 * G * RISE)
    fly = (vy + np.sqrt(vy * vy + 2 * G * (-out[1] - r))) / G
    vx = -(FAR + out[0]) / fly
    speed = np.hypot(vx, vy)
    film_ = [(0, 500 + SECONDS * 1000 + 250)]
    film_ += along(order(0, DEEP), balls, 0.9, smooth, SLOW)[0] + [(DEEP, 60)]
    swing = order(DEEP, HELD)
    push = 2 * along(swing, balls, 1, smooth, FAST)[1] / speed  # even, and ends with the speed of the flight
    film_ += along(swing, balls, push, lambda x: x * x, FAST)[0]
    go = sum(ms for _, ms in film_)
    film_ += along(order(AWAY, 73), hearts, 0.4, lambda x: x, FAST)[0]
    film_ += along(order(73, LAST), hearts, 0.7, smooth, SLOW)[0] + [(LAST, 3000)]
    film = Film(all_, film_, 0, TALL, DENSITY, 12)
    film.save("throw-film.webp")
    ball_picture()
    last, off = LAST, (x0, 0)
    long, pc = f"{film.total / 1000:.2f}s", film.pc
    spot_at = lambda s: (out[0] + vx * s, out[1] - vy * s + G / 2 * s * s)
    print(f"push {push:.2f} s, the ball leaves at {speed * 1.65 / TALL:.2f} m/s and flies {fly:.2f} s")
    print("ball", round(r, 2), "leaves at", np.round(out, 1), "|", round(go), "ms")

    # The way of the ball: under gravity alone to the floor, then a small hop and a short roll.
    steps = 30
    way = [(go + 1000 * s, *spot_at(s)) for s in np.linspace(0, fly, steps + 1)]
    far = -way[-1][1]
    print("line 2, where the ball lands:", round(far, 1))
    land = way[-1][0]
    for i in range(1, 9):
        p = i / 8
        way.append((land + 300 * p, -far - 14 * p, -r - 4 * HOP * p * (1 - p)))
    for p in (0.25, 0.5, 0.75, 1):  # slower and slower
        way.append((land + 300 + 700 * p, -far - 14 - 10 * (1 - (1 - p) ** 2), -r))
    x, y = way[-1][1:]
    spot = lambda x, y: f"transform: translate({x:.2f}px, {y:.2f}px);"
    ball = f"  0%,\n  {pc(go - 1)} {{\n    {spot(*way[0][1:])}\n    opacity: 0;\n  }}\n"
    dark = f"  0%,\n  {pc(go - 1)} {{\n    transform: translate({way[0][1]:.2f}px, 0);\n    opacity: 0;\n  }}\n"
    for t, bx, by in way:
        near = max(0.15, 1 + (by + r) / 110)
        ball += f"  {pc(t)} {{\n    {spot(bx, by)}\n    opacity: 1;\n  }}\n"
        dark += f"  {pc(t)} {{\n    transform: translate({bx:.2f}px, 0);\n    opacity: {near:.2f};\n  }}\n"
    end = f"  {pc(film.total - 300)} {{\n    @;\n    opacity: 1;\n  }}\n  100% {{\n    @;\n    opacity: 0;\n  }}\n"
    ball += end.replace("@;", spot(x, y))
    dark += end.replace("@;", f"transform: translate({x:.2f}px, 0);")

    css = (
        "/* The moving athlete of the ball throw page. GENERATED by tools/generate/make_throw_film.py. */\n\n"
        "/* With no motion wanted: after the throw, the ball on the floor, with its lines. */\n"
        f".bt-film {{\n  transform: {film.place[last]};\n  animation: bt-film {long} step-end infinite;\n}}\n"
        f".bt-move {{\n  transform: translate({off[0]:.2f}px, {off[1]:.2f}px);\n"
        f"  animation: bt-move {long} step-end infinite;\n}}\n"
        ".bt-draw {\n  stroke-dasharray: 1;\n}\n"
        f".bt-body {{\n  animation: bt-body {long} linear infinite;\n}}\n"
        f".bt-ball {{\n  {spot(x, y)}\n  animation: bt-ball {long} linear infinite;\n}}\n"
        f".bt-dark {{\n  transform: translate({x:.2f}px, 0);\n  animation: bt-dark {long} linear infinite;\n}}\n"
    )
    for n in ("one", "two", "gap"):
        css += f".bt-show-{n} {{\n  animation: bt-{n} {long} ease-out infinite;\n}}\n"
    css += film.show("bt-one", 500, 400) + film.show("bt-two", land + 250, 300) + film.show("bt-gap", land + 650, 450)
    css += film.timer("bt", 500, SECONDS)
    css += (
        f"@keyframes bt-body {{\n  0%,\n  100% {{\n    opacity: 0;\n  }}\n"
        f"  {pc(250)},\n  {pc(film.total - 300)} {{\n    opacity: 1;\n  }}\n}}\n"
        f"@keyframes bt-ball {{\n{ball}}}\n@keyframes bt-dark {{\n{dark}}}\n"
    )
    write_css("throw-film.css", css + film.steps("bt-film") + film.moves("bt-move", [off] * len(film.film)))


if __name__ == "__main__":
    main(sys.argv[1])
