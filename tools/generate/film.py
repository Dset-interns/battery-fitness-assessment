"""What the moving athletes of the test pages share: reading the animator's drawings, one sheet of them, and its styles.

Used by the make_..._film.py scripts. Needs numpy, scipy, scikit-image and pillow.
"""
import base64
import io
import json
import os
import re
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image
from scipy import ndimage as nd
from skimage.segmentation import watershed

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
F = 1000 / 24  # how long one drawing of the animator lasts, ms


def drawings(path):
    """Every drawing on the full canvas, without its shadow (the page has its own ground)."""
    html = open(path, encoding="utf-8").read()
    size = tuple(int(v) for v in re.search(r'<canvas width="(\d+)" height="(\d+)"', html).groups())
    out = []
    for x, y, b in re.findall(r'\[(\d+), ?(\d+), ?"([A-Za-z0-9+/=]+)"\]', html):
        full = Image.new("RGBA", size)
        full.paste(Image.open(io.BytesIO(base64.b64decode(b))).convert("RGBA"), (int(x), int(y)))
        a = np.array(full)
        a[nd.distance_transform_edt(a[..., 3] < 150) > 2] = 0
        out.append(a)
    return out


TOP = np.array([84, 106, 176], np.float32)  # the tracksuit: the blue of the app, a little fresher
TROUSERS = np.array([46, 58, 102], np.float32)  # and its navy


def clothes(a):
    """Where the black clothes are, the soft share of their edges and stripes, and where the skin is."""
    c = a[..., :3].astype(np.float32)
    most, light = c.max(-1), c.mean(-1)
    grey = 1 - (most - c.min(-1)) / np.maximum(most, 1)  # 1 is a pure grey, skin and hair are far below
    solid = a[..., 3] > 150
    core = solid & (light < 95) & ((grey > 0.72) | (most - c.min(-1) < 9))
    warm = solid & (grey < 0.6)
    faces, _ = nd.label(nd.binary_opening(solid & (c[..., 0] > 170) & (c[..., 0] - c[..., 2] > 60), iterations=3))
    box = nd.find_objects((faces == np.bincount(faces[faces > 0]).argmax()).astype(np.int8))[0]
    face = np.zeros(solid.shape, bool)
    face[box] = True  # around the largest patch of skin
    names, n = nd.label(core)
    keep = np.zeros(n + 1, bool)
    for i, where in enumerate(nd.find_objects(names), 1):
        big = tuple(slice(max(0, w.start - 7), w.stop + 7) for w in where)
        me = names[big] == i
        ring = nd.binary_dilation(me, iterations=6) & ~nd.binary_dilation(me, iterations=3)
        # the eyes and brows are small and lie in the skin; the wristband reaches the edge of the drawing
        keep[i] = me.sum() > 3000 or (me.sum() > 12 and warm[big][ring].mean() < 0.6 and face[big][me].mean() < 0.5)
    cloth = keep[names]
    near = nd.distance_transform_edt(~cloth)
    part = np.clip((5 - near) / 2, 0, 1) * np.clip((grey - 0.55) / 0.15, 0, 1)
    skin = solid & (c[..., 0] > 170) & (c[..., 0] - c[..., 2] > 60)
    return cloth, np.where(cloth, 1, part), light, skin


def trousers(cloth, light, skin):
    """The part of the clothes below the seam at the waist: the seam is a dark line, the two sides flow up to it."""
    whole = nd.binary_closing(cloth, iterations=9)  # the white stripes belong to it
    seam = nd.grey_closing(np.where(cloth, light, 50), size=(13, 13)) - np.where(cloth, light, 50)
    seam = nd.gaussian_filter(np.clip(seam, 0, 25), 0.8)
    names, _ = nd.label(cloth)
    body = names == np.bincount(names[names > 0]).argmax()
    ys = np.nonzero(body.any(1))[0]
    y0, y1 = ys[0], ys[-1]
    flat = nd.gaussian_filter(seam * cloth, (2, 24))  # long level lines only
    rows = flat[int(y0 + 0.2 * (y1 - y0)) : int(y0 + 0.62 * (y1 - y0))]
    hem, mid = np.unravel_index(rows.argmax(), rows.shape)
    hem += int(y0 + 0.2 * (y1 - y0))
    marks = np.zeros(cloth.shape, np.int32)
    y, x = np.indices(cloth.shape)
    marks[body & (y > hem + 45)] = 2
    marks[body & (y < hem - 22)] = 1
    hands, n = nd.label(skin)
    far = nd.distance_transform_edt(~skin) > 60
    marks[cloth & ~body & (y > hem + 90) & far] = 2  # the strip beyond the white stripe
    for i, where in enumerate(nd.find_objects(hands), 1):
        up = where[0].start
        if where[0].stop > hem and up < hem + 170 and (hands[where] == i).sum() > 700:  # a hand hanging down
            wrist = (hands == i) & (y < up + 12)
            cuff = nd.binary_dilation(wrist, iterations=14) & cloth & (y < up + 4)
            arm = nd.binary_dilation(wrist, iterations=60) & cloth & (y > hem - 22)
            marks[arm] = 0
            marks[cuff] = 1
    return watershed(np.round(seam * 8).astype(np.int32), marks, mask=whole | cloth) == 2, hem


def round_light(part):
    """Light from the upper left on a rounded form, about -1 to 1."""
    soft = nd.gaussian_filter(part.astype(np.float32), 11)
    gy, gx = np.gradient(soft)
    return np.clip((gx * 0.75 + gy * 0.65) * 30, -1, 1)


def in_blue(a, usual):
    """The drawing in the tracksuit of the app: blue top, navy trousers, white stripes, and the folds made clearer.

    usual: how bright the black cloth is in these drawings, 0 to 255.
    """
    c = a[..., :3].astype(np.float32)
    cloth, part, light, skin = clothes(a)
    low_, _ = trousers(cloth, light, skin)
    low_ &= part > 0
    soft = nd.gaussian_filter(np.where(cloth, light, usual), 1)
    fold = np.clip(soft / usual, 0.5, 1.25) ** 1.9
    form = np.where(low_, round_light(low_), round_light((part > 0.5) & ~low_))
    tone = np.clip(fold * (1 + 0.3 * form), 0.38, 1.4)[..., None]
    share = nd.gaussian_filter(low_.astype(np.float32), 0.7)[..., None]
    base = TOP * (1 - share) + TROUSERS * share
    lit = np.where(tone < 1, base * tone, base + (np.array([150, 176, 236]) - base) * (tone - 1) * 0.9)
    pale = np.clip((light - usual - 12) / (215 - usual), 0, 1)[..., None]
    blue = lit * (1 - pale) + 252 * pale
    a[..., :3] = np.clip(c * (1 - part[..., None]) + blue * part[..., None], 0, 255)
    return a


def top(a):
    return int(np.nonzero((a[..., 3] > 150).any(1))[0][0])


def low(a):
    return int(np.nonzero((a[..., 3] > 150).any(1))[0][-1]) + 1


def middle(all_, floor):
    """Every drawing in the middle of its window and on the floor; returns how far each was moved, in points."""
    moved = []
    for k, a in enumerate(all_):
        xs = np.nonzero((a[..., 3] > 0).any(0))[0]
        dx, dy = a.shape[1] // 2 - (xs[0] + xs[-1]) // 2, floor - low(a)
        all_[k] = np.roll(a, (dy, dx), (0, 1))
        moved.append(np.array([dx, dy]))
    return moved


def drawn(folder):
    """The drawings made from one sheet of poses, and what is known of the poses.

    Returns the drawings and rise(pose, name): the middle of the body of a pose, seen from the point that stays on the
    floor (its anchor `name`), in points of the drawings: x to the right, y up.
    """
    steps = json.load(open(os.path.join(folder, "steps.json")))
    scale = np.load(os.path.join(folder, "tones.npy"), allow_pickle=True).item()["scale"]

    def rise(pose, name):
        a = np.array(Image.open(os.path.join(folder, f"work/pose_{pose:02d}.png")))[..., 3] > 128
        ys, xs = np.nonzero(a)
        x, y = steps["anchor"][name]
        return np.array([xs.mean() - x, y - ys.mean()]) * scale[name]

    all_ = np.load(os.path.join(folder, "swung.npy"))
    for a in all_:  # what is left of the green background on the edges and hands: nothing of the athlete is green
        c = a[..., :3].astype(np.int16)
        a[..., 1] = np.minimum(c[..., 1], (c[..., 0] + c[..., 2]) // 2 + 2)
    return list(all_), rise


def heart(a):
    """The middle of the body in a drawing, points of the canvas."""
    ys, xs = np.nonzero(a[..., 3] > 128)
    return np.array([xs.mean(), ys.mean()])


def along(order, place, seconds, way, tick):
    """[(drawing, ms)] through `order`: way(0..1) is the share of the path of `place` that is behind the athlete."""
    path = np.array([place[k] for k in order])
    done = np.append(0, np.cumsum(np.hypot(*np.diff(path, axis=0).T)))
    n = max(1, round(seconds / tick))
    out = []
    for i in range(n):
        k = order[int(np.abs(done - done[-1] * way((i + 1) / n)).argmin())]
        if out and out[-1][0] == k:
            out[-1] = (k, out[-1][1] + seconds / n * 1000)
        else:
            out.append((k, seconds / n * 1000))
    return out, done[-1]


def soles(a):
    """The first and the last point of the shoes on the floor, from the middle of the canvas."""
    floor = low(a)
    xs = np.nonzero((a[floor - 40 : floor, :, 3] > 150).any(0))[0]
    return xs[0] - a.shape[1] / 2, xs[-1] - a.shape[1] / 2


def dressed(path, usual, clean=None):
    """Every drawing of the animator in the tracksuit; four at a time, because each takes a second or two."""
    all_ = [clean(a) if clean else a for a in drawings(path)]
    with ProcessPoolExecutor(4) as pool:
        return list(pool.map(in_blue, all_, [usual] * len(all_)))


class Film:
    """film: [(drawing, ms)]; stand: the drawing that is `tall` units high on the page."""

    def __init__(self, all_, film, stand, tall, density, cols=8):
        self.film, self.all = film, all_
        self.total = sum(ms for _, ms in film)
        self.used = used = sorted({k for k, _ in film})
        self.floor = low(all_[stand])
        self.unit = unit = (self.floor - top(all_[stand])) / tall  # points of the original for one unit
        ys, xs = np.nonzero(np.max([all_[k][..., 3] for k in used], 0) > 0)
        x0, x1, y0, y1 = int(xs.min()) - 4, int(xs.max()) + 5, int(ys.min()) - 4, int(ys.max()) + 5
        self.w, self.h = w, h = round((x1 - x0) / unit, 2), round((y1 - y0) / unit, 2)
        cw, ch = round(w * density), round(h * density)
        rows = -(-len(used) // cols)
        self.sheet = Image.new("RGBA", (cw * cols, ch * rows))
        self.place = {}
        for i, k in enumerate(used):
            c, r = i % cols, i // cols
            self.place[k] = f"translate({-c * w:.2f}px, {-r * h:.2f}px)"
            cell = Image.fromarray(all_[k][y0:y1, x0:x1]).resize((cw, ch), Image.LANCZOS)
            self.sheet.paste(cell, (c * cw, r * ch))
        self.left = round((all_[0].shape[1] / 2 - x0) / unit, 2)  # the middle of the canvas in the window
        feet = np.nonzero(all_[stand][self.floor - 40 : self.floor, :, 3].max(0) > 150)[0]
        self.foot = round(((feet.min() + feet.max()) / 2 - x0) / unit, 2)
        self.ground = round((self.floor - y0) / unit, 2)
        self.grid = (cols, rows)

    def save(self, name):
        out = os.path.join(ROOT, "web", name)
        self.sheet.save(out, quality=82, method=6, alpha_quality=90)
        c, r = self.grid
        print("one drawing", self.w, "x", self.h, "| whole sheet", round(self.w * c, 2), "x", round(self.h * r, 2))
        print(len(self.used), "drawings", self.sheet.size, os.path.getsize(out) // 1024, "KB")
        print("feet at", self.foot, "middle at", self.left, "floor at", self.ground, "| film", round(self.total), "ms")

    def pc(self, ms):
        return f"{100 * ms / self.total:.2f}%"

    def first(self, k):
        """When the drawing is first seen, ms."""
        t = 0
        for q, ms in self.film:
            if q == k:
                return t
            t += ms
        raise KeyError(k)

    def steps(self, name):
        t, out = 0, []
        for k, ms in self.film:
            out.append(f"  {self.pc(t)} {{\n    transform: {self.place[k]};\n  }}")
            t += ms
        return f"@keyframes {name} {{\n" + "\n".join(out) + "\n}\n"

    def moves(self, name, at):
        """The athlete's way across the page: at[drawing] is (x, y) in units, changed together with the drawing.

        A list has one place for every step of the film instead.
        """
        t, out = 0, []
        for i, (k, ms) in enumerate(self.film):
            x, y = at[i if isinstance(at, list) else k]
            out.append(f"  {self.pc(t)} {{\n    transform: translate({x:.2f}px, {y:.2f}px);\n  }}")
            t += ms
        return f"@keyframes {name} {{\n" + "\n".join(out) + "\n}\n"

    def show(self, name, start, ms):
        """A line drawn from `start` on, gone just before the film begins again."""
        pc = self.pc
        return (
            f"@keyframes {name} {{\n  0%,\n  {pc(start)} {{\n    stroke-dashoffset: 1;\n    opacity: 0;\n  }}\n"
            f"  {pc(start + 1)} {{\n    stroke-dashoffset: 1;\n    opacity: 1;\n  }}\n"
            f"  {pc(start + ms)},\n  {pc(self.total - 350)} {{\n    stroke-dashoffset: 0;\n    opacity: 1;\n  }}\n"
            f"  100% {{\n    stroke-dashoffset: 0;\n    opacity: 0;\n  }}\n}}\n"
        )


    def see(self, name, a, b):
        """Something seen from a to b, ms."""
        pc = self.pc
        return (
            f"@keyframes {name} {{\n  0%,\n  {pc(a)} {{\n    opacity: 0;\n  }}\n  {pc(a + 80)},\n  {pc(b - 80)} {{\n"
            f"    opacity: 1;\n  }}\n  {pc(b)},\n  100% {{\n    opacity: 0;\n  }}\n}}\n"
        )

    def timer(self, short, start, seconds):
        """The app's timer beside the athlete (heroParts.js): a ring and the seconds counted down, from `start` on."""
        long, pc, end = f"{self.total / 1000:.2f}s", self.pc, start + seconds * 1000
        css = (
            "/* The timer: only while the film plays. */\n"
            f".{short}-timer,\n.{short}-timer text {{\n  opacity: 0;\n}}\n"
            f".{short}-timer {{\n  animation: {short}-timer {long} linear infinite;\n}}\n"
            f".{short}-ring {{\n  stroke-dasharray: 1;\n  animation: {short}-ring {long} linear infinite;\n}}\n"
        )
        css += self.see(f"{short}-timer", start - 150, end + 150)
        for i, n in enumerate(range(seconds, 0, -1)):
            css += f".{short}-timer .{short}-n{n} {{\n  animation: {short}-n{n} {long} linear infinite;\n}}\n"
            css += self.see(f"{short}-n{n}", start + i * 1000, start + (i + 1) * 1000)
        return css + (
            f"@keyframes {short}-ring {{\n  0%,\n  {pc(start)} {{\n    stroke-dashoffset: 0;\n  }}\n"
            f"  {pc(end)},\n  100% {{\n    stroke-dashoffset: 1;\n  }}\n}}\n"
        )


def write_css(name, css):
    open(os.path.join(ROOT, "web/styles", name), "w", encoding="utf-8", newline="\n").write(css)
