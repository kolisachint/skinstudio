# The four rooms of the sample clinic, one picture each, and the whole clinic with its roof off.
from kit import *
import random, sys
M = {}
def mats():
    M.update(wall=mat("wall", "#ffe3dc", .9), wall2=mat("wall2", "#f8c4b8", .9), plumw=mat("plumw", "#6a3a70", .85), floor=mat("floor", "#efd2bd", .45, coat=.15), white=mat("white", "#fffaf6", .35, coat=.3), plum=mat("plum", PLUM, .45), coral=mat("coral", CORAL, .55), sand=mat("sand", SAND, .5),
        aqua=mat("aqua", AQUA, .4, coat=.3), soft=mat("soft", "#fff1ea", .8, sheen=.4), cushion=mat("cushion", "#ff9f8b", .85, sheen=.5), wood=mat("wood", "#c98d5f", .5), metal=mat("metal", "#e8e2e0", .25, metal=.9), brass=mat("brass", "#e0a860", .3, metal=.9),
        leaf=mat("leaf", "#4d8f63", .6), leaf2=mat("leaf2", "#6fb07c", .6), lamp=mat("lamp", "#fff0da", .5, glow=3), screen=mat("screen", "#7de3d5", .3, glow=1.4), dark=mat("dark", "#2b0f2e", .3, coat=.4), sky=mat("sky", "#fff3e6", .5, glow=1.6), curtain=mat("curtain", "#fff6f0", .9, alpha=.8), rug=mat("rug", "#ffc9bd", .95, sheen=.5), water=mat("glass", "#d8fbf6", .05, alpha=.35, coat=1), mirror=mat("mirror", "#ffffff", .03, metal=1))
RW, RD, RH = 6.4, 5.0, 3.3
def shell(accent="wall2", window="left"):
    """Floor, back wall and left wall. The corner stands at (0, RD)."""
    box((RW / 2, RD / 2, -.06), (RW, RD, .12), M["floor"], 0); box((RW / 2, RD + .06, RH / 2), (RW + .24, .12, RH), M[accent], 0)
    box((RW / 2, RD - .02, .07), (RW, .04, .14), M["white"], .01); box((.02, RD / 2, .07), (.04, RD, .14), M["white"], .01)
    if window == "left":
        for (y, d, z, h) in [(.55, 1.1, RH / 2, RH), (4.35, 1.3, RH / 2, RH), (2.4, 2.6, .35, .7), (2.4, 2.6, 3.05, .5)]: box((-.06, y, z), (.12, d, h), M["wall"], 0)
        M.get("open") or box((-.5, 2.4, 1.75), (.02, 4, 3), M["sky"], 0)
        for y in (1.1, 2.4, 3.7): box((-.04, y, 1.75), (.08, .06, 2.12), M["white"], .01)
        for y0 in (1.02, 3.42): grid(lambda u, v, y0=y0: (.12 + .05 * math.sin(u * 26), y0 + .42 * u, .2 + 2.75 * v), M["curtain"], 60, 4)
    else: box((-.06, RD / 2, RH / 2), (.12, RD, RH), M["wall"], 0)
def plant(x, y, h=1.5, pot="coral", seed=1):
    random.seed(seed); lathe([(0, 0), (.2, 0), (.26, .42), (.23, .42), (.21, .36), (0, .36)], M[pot], (x, y, 0))
    for k in range(15):
        a, l, t = k * 2.4, h * random.uniform(.55, 1), random.uniform(.25, .75); m = M["leaf" if k % 3 else "leaf2"]
        def leaf(u, v, a=a, l=l, t=t): s = v * l; w = .15 * math.sin(math.pi * min(1, .06 + v)) * (u - .5) * 2; r = t * s * (.4 + v * .75); z = .36 + s * (1 - .33 * v * v * t * 1.6); return (x + r * math.cos(a) - w * math.sin(a), y + r * math.sin(a) + w * math.cos(a), z + abs(u - .5) * .06)
        grid(leaf, m, 7, 18)
def pendant(x, y, z=2.35, r=.26): lathe([(.02, .34), (.08, .32), (r * .8, .16), (r, 0), (r - .02, 0), (.05, .3)], M["coral"], (x, y, z)); ball((x, y, z + .04), .085, M["lamp"], 24); rod((x, y, z + .33 + (RH - z - .33) / 2), .008, RH - z - .33, M["dark"], bevel=0)
def art(x, z, w, h, seed): 
    box((x, RD - .03, z), (w, .05, h), M["white"], .01); random.seed(seed)
    for k in range(3): c = M[["coral", "sand", "plum", "aqua"][(seed + k) % 4]]; o = rod((x + (k - 1) * w * .2, RD - .062 - k * .003, z + (k % 2 - .4) * h * .24), w * (.24 - .05 * k), .006, c, (math.pi / 2, 0, 0), bevel=0)
def chair(x, y, turn, m="cushion"):
    new = begin(); lathe([(0, .36), (.34, .36), (.38, .40), (.38, .50), (.33, .54), (0, .54)], M[m])
    grid(lambda u, v: (.40 * math.cos(math.pi * (.0 + u)) * (1 + .06 * v), .40 * math.sin(math.pi * u) * (1 + .06 * v), .42 + .46 * v), M[m], 40, 6).modifiers.new("t", "SOLIDIFY").thickness = .09
    for a in (.8, 2.35, 3.9, 5.5): rod((.25 * math.cos(a), .25 * math.sin(a), .18), .018, .37, M["brass"], (0, 0, 0), bevel=0)
    end(new, x, y, turn)
def stool(x, y): rod((x, y, .56), .21, .1, M["plum"], bevel=.04); rod((x, y, .3), .03, .46, M["metal"], bevel=0); [rod((x + .13 * math.cos(a), y + .13 * math.sin(a), .05), .018, .28, M["metal"], (0, math.pi / 2, a), bevel=0) for a in (0, 1.26, 2.51, 3.77, 5.03)]
def bed(x, y, turn=0, towel="aqua"):
    new = begin(); box((0, 0, .3), (1.5, .52, .42), M["white"], .08); box((0, 0, .62), (2.1, .78, .2), M["soft"], .09); h = box((-.82, 0, .76), (.62, .78, .18), M["soft"], .08); h.rotation_euler = (0, .42, 0)
    p = box((-.86, 0, .92), (.36, .5, .12), M["white"], .055); p.rotation_euler = (0, .42, 0); box((.55, 0, .735), (.5, .8, .04), M[towel], .018); end(new, x, y, turn)
def begin(): bpy.context.view_layer.update(); return set(bpy.data.objects)
def end(old, x, y, turn=0, z=0):
    e = bpy.data.objects.new("group", None); bpy.context.collection.objects.link(e)
    for o in set(bpy.data.objects) - old - {e}:
        if not o.parent: o.parent = e
    e.location = (x, y, z); e.rotation_euler.z = turn; return e
def tower(x, y, turn=0, band="coral", hand=True):
    new = begin(); box((0, 0, .62), (.5, .52, 1.05), M["white"], .1); box((0, -.262, .55), (.34, .02, .5), M[band], .01); s = box((0, -.04, 1.42), (.56, .07, .4), M["dark"], .03); s.rotation_euler = (-.22, 0, 0); g = box((0, -.082, 1.42), (.49, .01, .33), M["screen"], .004); g.rotation_euler = (-.22, 0, 0); rod((0, .03, 1.2), .04, .24, M["metal"], bevel=0)
    for a in (-.19, .19):
        for b in (-.2, .2): ball((a, b, .06), .06, M["dark"], 20)
    if hand: tube([(.25, 0, .95), (.5, -.1, 1.3), (.55, -.15, .7), (.42, -.2, .5), (.33, -.2, .9), (.31, -.12, 1.08)], .022, M["dark"]); lathe([(0, 0), (.05, 0), (.055, .2), (.035, .24), (0, .25)], M[band], (.31, -.12, 1.03))
    end(new, x, y, turn)
def lampstand(x, y): rod((x, y, .03), .22, .05, M["white"], bevel=.02); rod((x, y, .85), .018, 1.65, M["metal"], bevel=0); tube([(x, y, 1.65), (x + .05, y - .15, 1.95), (x + .1, y - .5, 1.95), (x + .1, y - .72, 1.78)], .016, M["metal"]); bpy.ops.mesh.primitive_torus_add(location=(x + .1, y - .74, 1.72), major_radius=.17, minor_radius=.028, rotation=(.5, 0, 0)); smooth(put(bpy.context.object, M["lamp"]))
def bottles(x, y, z, n, seed=2):
    random.seed(seed)
    for k in range(n): h, r = random.uniform(.13, .24), random.uniform(.035, .055); c = ["sand", "white", "aqua", "coral", "plum"][random.randrange(5)]; lathe([(0, 0), (r, 0), (r, h * .7), (r * .5, h * .82), (r * .5, h), (0, h)], M[c], (x + k * .15, y, z))
def shelf(x, z, w, n, seed): box((x, RD - .14, z), (w, .26, .04), M["wood"], .01); bottles(x - w / 2 + .12, RD - .15, z + .02, n, seed)
def sign(s, at, size, m):
    c = bpy.data.curves.new("t", "FONT"); c.body = s; c.size = size; c.align_x = "CENTER"; c.extrude = .015
    if os.environ.get("FONT"): c.font = bpy.data.fonts.load(os.environ["FONT"])
    o = bpy.data.objects.new("t", c); bpy.context.collection.objects.link(o); o.location = at; o.rotation_euler = (math.pi / 2, 0, 0); c.materials.append(m)

def reception():
    shell("plumw"); sign("The Skin Studio", (3.55, RD - .02, 2.2), .42, M["lamp"])
    grid(lambda u, v: (3.55 + 1.55 * math.cos(math.pi * (1.02 + .96 * u)), 3.75 + .8 * math.sin(math.pi * (1.02 + .96 * u)), 1.02 * v), M["coral"], 120, 4).modifiers.new("t", "SOLIDIFY").thickness = .08
    rod((3.55, 3.72, 1.05), 1, .06, M["white"], bevel=.02).scale = (1.66, .92, 1)
    for k in range(26): a = math.pi * (1.04 + .92 * k / 25); rod((3.55 + 1.58 * math.cos(a), 3.75 + .83 * math.sin(a), .5), .035, .96, M["cushion"], bevel=0)
    box((3.9, 3.85, 1.28), (.5, .04, .34), M["dark"], .02); bottles(2.6, 3.35, 1.08, 3, 7)
    for x in (2.6, 3.55, 4.5): pendant(x, 3.4)
    rod((1.35, 1.75, .012), 1.15, .02, M["rug"], bevel=0); chair(1.0, 2.35, .5, "cushion"); chair(1.75, 1.25, 2.6, "soft"); rod((1.95, 2.1, .4), .27, .04, M["wood"], bevel=.01); rod((1.95, 2.1, .2), .03, .4, M["brass"], bevel=0); plant(.5, 4.3, 1.9, "sand", 3); plant(5.75, 4.35, 1.5, "white", 8)
def consult():
    shell("wall2"); rod((2.9, 2.5, .012), 1.6, .02, M["rug"], bevel=0); box((3.1, 2.75, .74), (1.9, .85, .06), M["wood"], .03); [rod((3.1 + a, 2.75 + b, .36), .03, .72, M["brass"], bevel=0) for a in (-.82, .82) for b in (-.32, .32)]
    chair(3.1, 3.65, 0, "soft"); chair(2.45, 1.65, math.pi, "cushion"); chair(3.65, 1.6, math.pi - .2, "cushion"); box((3.55, 2.95, .98), (.52, .04, .34), M["dark"], .02); box((3.55, 2.95, .8), (.05, .05, .1), M["metal"], .01); box((2.75, 2.6, .785), (.3, .42, .02), M["white"], .004); bottles(2.25, 2.95, .77, 2, 5)
    shelf(5.1, 1.35, 1.7, 9, 3); shelf(5.1, 1.85, 1.7, 9, 4); box((5.1, RD - .3, .42), (1.8, .5, .8), M["white"], .03); art(2.05, 2.05, .8, 1.0, 1); art(3.1, 2.05, .8, 1.0, 2); plant(.55, 4.3, 1.7, "plum", 5); pendant(3.1, 2.6, 2.3, .34)
def laser():
    shell("plumw", "none"); bed(2.75, 2.6, .12, "coral"); tower(4.55, 3.5, -.5, "coral"); stool(3.0, 1.35); lampstand(1.35, 3.6); shelf(2.2, 1.75, 1.5, 0, 1)
    for k, c in enumerate(("coral", "aqua", "sand")): # eye shields
        g = 1.66 + .5 * k; [ball((g + d, RD - .16, 1.83), .075, M[c], 24) for d in (0, .17)]; rod((g + .085, RD - .16, 1.84), .015, .12, M["dark"], (0, math.pi / 2, 0), bevel=0)
    box((5.45, RD - .32, .45), (1.4, .55, .9), M["white"], .03); bottles(5.0, RD - .3, .92, 6, 9); s = box((3.9, RD - .02, 2.55), (.9, .03, .22), M["lamp"], .01); art(5.4, 2.05, .75, .95, 3); grid(lambda u, v: (.1 + .05 * math.sin(u * 60), .4 + 2.6 * u, .15 + 2.8 * v), M["curtain"], 140, 4); plant(.6, 4.35, 1.5, "coral", 12)
def care():
    shell("wall"); bed(2.9, 2.5, -.1, "aqua"); tower(1.25, 3.55, .5, "aqua"); stool(3.4, 1.3); lampstand(4.1, 3.4); box((5.2, RD - .33, .45), (1.7, .6, .9), M["white"], .03); lathe([(.05, .0), (.24, .06), (.3, .2), (.28, .2), (.2, .08), (0, .03)], M["aqua"], (5.35, RD - .35, .9)); tube([(5.35, RD - .1, .9), (5.35, RD - .1, 1.25), (5.35, RD - .2, 1.33), (5.35, RD - .3, 1.22)], .018, M["brass"]); bottles(4.55, RD - .3, .9, 3, 11)
    rod((5.3, RD - .03, 1.95), .5, .03, M["mirror"], (math.pi / 2, 0, 0), bevel=0); bpy.ops.mesh.primitive_torus_add(location=(5.3, RD - .04, 1.95), major_radius=.5, minor_radius=.025, rotation=(math.pi / 2, 0, 0)); smooth(put(bpy.context.object, M["brass"])); shelf(2.7, 1.8, 1.6, 8, 6); rod((2.9, 2.2, .012), 1.7, .02, M["rug"], bevel=0); plant(.5, 4.4, 1.6, "white", 21)
ROOMS = {"reception": reception, "consult": consult, "laser-room": laser, "care-room": care}
def one(k):
    fresh("#ffeae2", .75); mats(); ROOMS[k](); box((RW + .06, RD / 2, RH / 2), (.12, RD, RH), M["wall"], 0); box((RW / 2, RD / 2, RH + .05), (RW + .3, RD, .1), M["white"], 0)
    light((-.2, 2.4, 2.0), (3.5, 2.4, .6), 240, 2.4, "#fff0dc", size_y=2.0); light((3.2, .1, 2.6), (3.2, 3, .8), 170, 2.5, "#ffeadd"); light((3.2, 3.2, 3.2), (3.2, 3.2, 0), 90, 2, "#fff4e8")
    camera((3.95, -3.4, 1.5), (3.1, 3.4, 1.2), 31); still(f"room-{k}", 1600, 1000, 56)
def clinic():
    fresh("#ffd9d2", 1.0); mats(); M["open"] = True; grid(lambda u, v: ((u - .5) * 300, (v - .3) * 300, -.32), mat("ground", "#ffd3cb", .9), 2, 2)
    box((RW, RD * .5 - RD * .5 + .0, -.2), (2 * RW + .7, 2 * RD + .7, .22), M["white"], .08)
    for (k, f), (x, y) in zip(ROOMS.items(), [(0, -RD), (RW, -RD), (0, 0), (RW, 0)]):
        old = begin(); f(); end(old, x, y)
    light((-7, -9, 13), (6, 0, 0), 4200, 4, "#ffe9d2"); light((18, -8, 9), (6, 0, 0), 900, 6, "#ffc9c4")
    camera((1.2, -17, 25), (6.5, .2, .3), 52); still("clinic", 1800, 1200, 56)
if __name__ == "__main__":
    for k in sys.argv[1:] or [*ROOMS, "clinic"]: clinic() if k == "clinic" else one(k)
