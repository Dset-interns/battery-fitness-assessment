"""The phone on its tripod for the test pages, rendered in Blender without a background: black, matt and round
like the athlete (the page draws the room and the shadows).

blender --background --factory-startup --python tools/generate/make_phone_stand.py -- <out.png> <turn> <screen.png> [flat]
turn: 58 looks to the right (web/phone-stand.webp), 146 looks away from us and to the right (web/phone-stand-back.webp),
214 away from us and to the left (web/phone-stand-reach.webp); 180 with "flat" sideways, seen from behind
(web/phone-stand-flat.webp, web/phone-stand-throw.webp); saved 330 points wide. screen.png is what the phone shows
(tools/generate/make_screen.py). One Blender unit is 100 units of the page's drawing; the picture is 110 x 140 units.
"""
import math
import sys

import bpy
from mathutils import Vector

ARGS = sys.argv[sys.argv.index("--") + 1 :]
OUT, TURN, PICTURE = ARGS[:3]
FLAT = "flat" in ARGS[3:]  # the phone sideways, for the tests filmed in landscape
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def material(name, color, rough=0.75):
    """color as on the page, 0 to 255"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    linear = [((v / 255 + 0.055) / 1.055) ** 2.4 for v in color]
    b.inputs["Base Color"].default_value = (*linear, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Specular IOR Level"].default_value = 0.25
    return m


BLACK = material("black", (44, 46, 52), 0.6)
DEEP = material("deep", (24, 25, 29), 0.6)
GREY = material("grey", (92, 95, 104), 0.6)  # the thin parts, so that they are seen on a dark floor too


def finish(o, mat, parent=None):
    o.data.materials.append(mat)
    for p in o.data.polygons:
        p.use_smooth = True
    if parent:
        o.parent = parent
    return o


def box(size, at, mat, round_by, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    b = o.modifiers.new("round", "BEVEL")
    b.width, b.segments, b.limit_method = round_by, 6, "NONE"
    return finish(o, mat, parent)


def rod(a, b, r1, r2, mat, parent=None):
    a, b = Vector(a), Vector(b)
    d = b - a
    bpy.ops.mesh.primitive_cone_add(vertices=40, radius1=r1, radius2=r2, depth=d.length, location=(a + b) / 2)
    o = bpy.context.object
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = d.to_track_quat("Z", "Y")
    e = o.modifiers.new("edge", "BEVEL")
    e.width, e.segments, e.limit_method = min(r1, r2) * 0.25, 3, "ANGLE"
    return finish(o, mat, parent)


# The phone. At 0 its back, with the camera, looks at us.
head = bpy.data.objects.new("head", None)
scene.collection.objects.link(head)
head.location = (0, 0, 0.816 if FLAT else 0.892)
head.scale = (0.76, 0.76, 0.76)
w, h, t = 0.2, 0.4, 0.03
phone = bpy.data.objects.new("phone", None)  # the phone without its holder
scene.collection.objects.link(phone)
phone.parent = head
phone.rotation_euler = (0, math.radians(90 if FLAT else 0), 0)


def slab(width, height, corner, depth, y, mat, x=0.0, z=0.0, parent=phone):
    """A plate with round corners, facing -Y."""
    c = bpy.data.curves.new("slab", "CURVE")
    c.dimensions, c.fill_mode = "2D", "BOTH"
    s = c.splines.new("POLY")
    pts = []
    for cx, cy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(13):
            a = math.radians(a0 + i * 7.5)
            pts.append((cx * (width / 2 - corner) + corner * math.cos(a), cy * (height / 2 - corner) + corner * math.sin(a)))
    s.points.add(len(pts) - 1)
    for p, q in zip(s.points, pts):
        p.co = (*q, 0, 1)
    s.use_cyclic_u = True
    c.extrude, c.bevel_depth, c.bevel_resolution = depth / 2 - 0.007, 0.007, 6
    o = bpy.data.objects.new("slab", c)
    scene.collection.objects.link(o)
    o.rotation_euler = (math.pi / 2, 0, 0)
    o.location = (x, y, z)
    o.parent = parent
    c.materials.append(mat)
    return o


slab(w, h, 0.036, t, 0, BLACK)
slab(w - 0.012, h - 0.012, 0.031, 0.01, t / 2 - 0.001, DEEP)
# what the phone shows, on its front
sw, sh, y = w / 2 - 0.014, h / 2 - 0.014, t / 2 + 0.011
mesh = bpy.data.meshes.new("shown")
mesh.from_pydata([(sw, y, -sh), (-sw, y, -sh), (-sw, y, sh), (sw, y, sh)], [], [(0, 1, 2, 3)])
for loop, uv in zip(mesh.uv_layers.new().data, ((0, 0), (1, 0), (1, 1), (0, 1))):
    loop.uv = uv
shown = material("shown", (255, 255, 255), 0.5)
tree = shown.node_tree
image = tree.nodes.new("ShaderNodeTexImage")
image.image = bpy.data.images.load(PICTURE)
paint = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
tree.links.new(image.outputs["Color"], paint.inputs["Base Color"])
tree.links.new(image.outputs["Alpha"], paint.inputs["Alpha"])
mesh.materials.append(shown)
o = bpy.data.objects.new("shown", mesh)
scene.collection.objects.link(o)
o.parent = phone
# on the back: the camera
slab(0.09, 0.12, 0.03, 0.018, -t / 2 - 0.004, GREY, -w / 2 + 0.059, h / 2 - 0.074)
for z in (h / 2 - 0.047, h / 2 - 0.101):
    x, y = -w / 2 + 0.059, -t / 2 - 0.011
    rod((x, y, z), (x, y - 0.012, z), 0.021, 0.021, DEEP, phone)
# the holder: a slim fork that grips the phone low on both sides, or a clip that holds it from below
slab(0.075, 0.12, 0.02, 0.022, -t / 2 - 0.013, DEEP, 0, -0.04 if FLAT else -0.12, head)
if FLAT:
    box((0.1, 0.06, 0.018), (0, 0, -w / 2 - 0.008), DEEP, 0.0085, head)
else:
    box((w + 0.024, 0.02, 0.03), (0, -t / 2 - 0.013, -0.1), DEEP, 0.009, head)
    for x in (-1, 1):
        box((0.018, 0.056, 0.05), (x * (w / 2 + 0.008), 0, -0.1), DEEP, 0.0085, head)
head.rotation_euler = (0, 0, math.radians(float(TURN)))


def ball(at, r, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=r, location=at)
    return finish(bpy.context.object, mat)


# The stand: one slim pole of two parts on three short feet
ball((0, 0, 0.725), 0.03, DEEP)
rod((0, 0, 0.42), (0, 0, 0.715), 0.015, 0.015, GREY)
rod((0, 0, 0.405), (0, 0, 0.45), 0.028, 0.026, DEEP)
rod((0, 0, 0.14), (0, 0, 0.42), 0.0225, 0.0225, BLACK)
rod((0, 0, 0.115), (0, 0, 0.19), 0.04, 0.034, DEEP)
for a in (-150, -30, 90):
    c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
    at = lambda r, z: (c * r, s * r, z)
    rod(at(0.02, 0.155), at(0.12, 0.085), 0.022, 0.0205, BLACK)
    ball(at(0.12, 0.085), 0.0205, BLACK)
    rod(at(0.12, 0.085), at(0.225, 0.022), 0.0205, 0.018, BLACK)
    ball(at(0.23, 0.022), 0.022, GREY)


def light(at, size, power, aim=(0, 0, 0.6)):
    d = bpy.data.lights.new("light", "AREA")
    d.size, d.energy = size, power
    o = bpy.data.objects.new("light", d)
    scene.collection.objects.link(o)
    o.location = at
    o.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat("-Z", "Y").to_euler()


light((-1.6, -2.4, 3.0), 2.4, 62)
light((2.6, -1.8, 1.6), 2.0, 22)
world = bpy.data.worlds.new("room")
scene.world = world
world.use_nodes = True
bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
bg.inputs[0].default_value = (1, 1, 1, 1)
bg.inputs[1].default_value = 0.62

cam = bpy.data.cameras.new("cam")
cam.type, cam.ortho_scale = "ORTHO", 1.4
o = bpy.data.objects.new("cam", cam)
scene.collection.objects.link(o)
tilt = math.radians(9)
aim = Vector((0, 0, 0.6))
o.location = aim + Vector((0, -5 * math.cos(tilt), 5 * math.sin(tilt)))
o.rotation_euler = (math.pi / 2 - tilt, 0, 0)
scene.camera = o
r = scene.render
r.engine = "CYCLES"
scene.cycles.samples = 96
scene.cycles.use_denoising = True
r.resolution_x, r.resolution_y = 660, 840
r.film_transparent = True
scene.view_settings.view_transform = "Standard"
r.image_settings.file_format = "PNG"
r.image_settings.color_mode = "RGBA"
r.filepath = OUT
bpy.ops.render.render(write_still=True)
