# The four products sold at the desk: plain sample packs, one picture each and one of all four.
from kit import *
import sys
def stage(color):
    fresh(color, .9)
    m = mat("floor", color, rough=.7)
    def sweep(u, v):
        x, d = (u - .5) * 24, v * 16
        return (x, -5 + min(d, 8), 0) if d < 8 else (x, 3 + 2.2 * math.sin(min((d - 8) / 3.4, 1.57)), 2.2 * (1 - math.cos(min((d - 8) / 3.4, 1.57))) + max(0, d - 8 - 5.3) * 1)
    grid(sweep, m, 10, 120)
    light((-4.5, -3, 6), (0, 0, 1), 520, 2.5, "#fff4ec"); light((5, -1, 3.2), (0, 0, 1), 220, 3, "#ffc8c0"); light((0, 3, 6.5), (0, 0, 1), 260, 4, "#ffffff")
def text(s, at, size, m, rot=(math.pi / 2, 0, 0), align="CENTER"):
    c = bpy.data.curves.new("t", "FONT"); c.body = s; c.size = size; c.align_x = align; c.extrude = .002
    f = os.environ.get("FONT")
    if f: c.font = bpy.data.fonts.load(f)
    o = bpy.data.objects.new("t", c); bpy.context.collection.objects.link(o); o.location = at; o.rotation_euler = rot; c.materials.append(m); return o
def label(lines, r, z, m, x=0, y=0):
    """Text wrapped on a round pack."""
    for s, size, dz in lines:
        o = text(s, (0, 0, 0), size, m); bpy.context.view_layer.update()
        bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.convert(target="MESH")
        for v in o.data.vertices:
            a = v.co.x / r; v.co = ((r + .006 + v.co.z) * math.sin(a), -(r + .006 + v.co.z) * math.cos(a), v.co.y)
        o.rotation_euler = (0, 0, 0); o.location = (x, y, z + dz)
INK = "#3d1743"
def tube_pack(x, y, name, tone, cap):
    body, c, ink = mat("tube", tone, .38, coat=.3), mat("cap", cap, .3, coat=.4), mat("ink", INK, .6)
    def shape(u, v):
        a = 2 * math.pi * u; z = .42 + v * 2.55; k = min(1, max(0, (v - .15) / .85)); k = k * k * (3 - 2 * k)
        return ((.56 + .08 * k) * math.cos(a) + x, (.56 * (1 - k) + .035 * k) * math.sin(a) + y, z)
    grid(shape, body, 128, 80)
    box((x, y, 3.07), (1.3, .08, .26), body, .02)
    rod((x, y, .22), .55, .44, c, bevel=.05)
    for s, size, z, d in [("SAMPLE", .11, 2.3, .33), (name[0], .205, 1.86, .43), (name[1], .205, 1.6, .47), (name[2], .1, 1.28, .53)]:
        o = text(s, (x, y - d - .02, z), size, ink, (math.pi / 2 - .17, 0, 0))
        o.data.offset = 0
        bpy.context.view_layer.update()
def bottle(x, y, name, tone, cap, pump=False):
    body, c, ink = mat("b", tone, .22, coat=.5), mat("cap", cap, .3, coat=.4), mat("ink", INK, .6)
    lathe([(0, 0), (.5, 0), (.56, .05), (.58, .15), (.58, 1.75), (.55, 1.95), (.42, 2.1), (.24, 2.17), (.22, 2.3)], body, (x, y, 0))
    rod((x, y, 2.38), .27, .26, c, bevel=.03); rod((x, y, 2.58), .09, .3, c); box((x - .14, y - .05, 2.76), (.66, .26, .13), c, .06)
    label([("SAMPLE", .1, 1.5), (name[0], .24, 1.12), (name[1], .24, .87), (name[2], .1, .6)], .58, 0, ink, x, y)
def dropper(x, y, name, liquid, cap):
    g, l, c, ink = mat("glass", "#f6c98f", .03, glass=1, ior=1.3), mat("liq", liquid, .05, glass=.35, ior=1.33), mat("cap", cap, .3, coat=.4), mat("paper", "#fff4ee", .6)
    lathe([(0, 0), (.44, 0), (.5, .05), (.52, .14), (.52, 1.25), (.48, 1.42), (.3, 1.55), (.2, 1.6), (.2, 1.78)], mat("amber", "#c8742c", .08, coat=1), (x, y, 0))
    lathe([(.527, .28), (.53, .3), (.53, 1.12), (.527, 1.14)], ink, (x, y, 0))
    rod((x, y, 1.86), .24, .3, c, bevel=.03); lathe([(.15, 0), (.17, .1), (.15, .36), (.1, .5), (0, .55)], mat("bulb", "#2b0f2e", .5), (x, y, 2.0))
    label([("SAMPLE", .085, .92), (name[0], .19, .68), (name[1], .19, .47), (name[2], .085, .34)], .53, 0, mat("ink", INK, .6), x, y)
P = {
 "sunscreen": lambda x=0, y=0: tube_pack(x, y, ("Sunscreen", "SPF 50", "Morning"), "#ffcf8f", "#fff4ea"),
 "moisturiser": lambda x=0, y=0: tube_pack(x, y, ("Barrier", "moisturiser", "Morning and night"), "#fff1ee", "#ff7f67"),
 "facewash": lambda x=0, y=0: bottle(x, y, ("Clearing", "face wash", "Night"), "#a9ece1", "#fff4ea"),
 "serum": lambda x=0, y=0: dropper(x, y, ("Vitamin C", "serum", "Morning"), "#ffb45e", "#fff1ee"),
}
BACK = {"sunscreen": "#ffe2bd", "moisturiser": "#ffd3cd", "facewash": "#cdf3ec", "serum": "#ffd9b0"}
def one(k):
    stage(BACK[k]); P[k]()
    camera((-1.6, -10.5, 2.5), (0, 0, 1.5 if k != "serum" else 1.2), 92 if k != "serum" else 108, 4); still(f"product-{k}", 1200, 1200, 56)
def all_():
    stage("#ffd9d2"); st = mat("stone", "#f3b9ae", .75)
    rod((-2.15, .1, .25), 1.0, .5, st, bevel=.04); rod((.05, .7, .5), 1.0, 1.0, st, bevel=.04); rod((2.2, .1, .15), 1.0, .3, st, bevel=.04)
    n0 = len(bpy.data.objects)
    def lift(k, x, y, z):
        old = set(bpy.data.objects); P[k](x, y)
        for o in set(bpy.data.objects) - old: o.location.z += z
    lift("sunscreen", -2.15, .1, .5); lift("moisturiser", .05, .7, 1.0); lift("facewash", 2.2, .1, .3); lift("serum", .72, -1.1, 0)
    camera((-.6, -13, 3.0), (.05, 0, 1.95), 66, 5); still("products", 1800, 1200, 56)
if __name__ == "__main__":
    for k in (sys.argv[1:] or [*P, "all"]): all_() if k == "all" else one(k)
