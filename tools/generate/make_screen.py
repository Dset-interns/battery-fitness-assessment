"""What the phone on its stand shows: the athlete of the page against the white wall.

python tools/generate/make_screen.py <out.png> <height, reach, broad or throw>, after the script of that film. Needs pillow. For
make_phone_stand.py.
"""
import os
import sys

from PIL import Image, ImageDraw

WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "web")
W, H = (930, 430) if sys.argv[2] in ("broad", "throw") else (430, 930)  # those two are filmed sideways
# the sheet, its columns and rows, the drawing (upright; sitting), its size on the screen, and the floor
SHEET, COLS, ROWS, DRAWING, TALL, FLOOR = {
    "height": ("height-film.webp", 8, 6, 41, 700, 770),
    "reach": ("reach-film.webp", 10, 9, 47, 440, 600),
    "broad": ("broad-film.webp", 8, 10, 47, 210, 300),  # in the air, above the floor
    "throw": ("throw-film.webp", 8, 7, 33, 250, 300),
}[sys.argv[2]]

film = Image.open(os.path.join(WEB, SHEET)).convert("RGBA")
w, h = film.width // COLS, film.height // ROWS
c, r = DRAWING % COLS, DRAWING // COLS
one = film.crop((c * w, r * h, (c + 1) * w, (r + 1) * h))
one = one.crop(one.getbbox())
one = one.resize((round(one.width * TALL / one.height), TALL), Image.LANCZOS)
shown = Image.new("RGBA", (W, H), (244, 246, 251, 255))
ImageDraw.Draw(shown).rectangle((0, FLOOR, W, H), fill=(214, 219, 232, 255))
shown.alpha_composite(one, ((W - one.width) // 2, FLOOR + 45 - TALL))
corners = Image.new("L", (W, H), 0)
ImageDraw.Draw(corners).rounded_rectangle((0, 0, W - 1, H - 1), 56, fill=255)
shown.putalpha(corners)
if W > H:
    shown = shown.rotate(270, expand=True)  # the phone is turned in make_phone_stand.py
shown.save(sys.argv[1])
