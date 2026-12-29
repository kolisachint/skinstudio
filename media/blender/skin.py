# Films of what happens inside the skin, one for each treatment. A cut block of skin: thin brown top, pink middle, pale deep layer.
from kit import *
import random, sys
TOP = {"laser": 1, "pigment": 2, "hydra": 0, "hifu": 1}
BG = {"laser": "#ffd9d0", "pigment": "#e9d7f7", "hydra": "#cdf1eb", "hifu": "#ffe3bd", "prp": "#ffd3d3"}
W, D = 3.6, 2.6
def hill(x, y): return .06 * math.sin(x * 1.3 + .6) * math.cos(y * 1.1) + .03 * math.sin(x * 3.1 + y * 2)
def layer(top, bottom, m, steps=90):
    """A slab with a wavy top and bottom, closed on every side."""
    v, f, nx, ny = [], [], steps, steps // 2
    for s in (top, bottom):
        for j in range(ny):
            for i in range(nx):
                x, y = -W + 2 * W * i / (nx - 1), D * 2 * j / (ny - 1) - .0
                v.append((x, y, s(x, y)))
    n = nx * ny; I = lambda i, j, k=0: k * n + j * nx + i
    for j in range(ny - 1):
        for i in range(nx - 1): f += [(I(i, j), I(i + 1, j), I(i + 1, j + 1), I(i, j + 1)), (I(i, j + 1, 1), I(i + 1, j + 1, 1), I(i + 1, j, 1), I(i, j, 1))]
    for i in range(nx - 1): f += [(I(i, 0, 1), I(i + 1, 0, 1), I(i + 1, 0), I(i, 0)), (I(i, ny - 1), I(i + 1, ny - 1), I(i + 1, ny - 1, 1), I(i, ny - 1, 1))]
    for j in range(ny - 1): f += [(I(0, j), I(0, j + 1), I(0, j + 1, 1), I(0, j, 1)), (I(nx - 1, j, 1), I(nx - 1, j + 1, 1), I(nx - 1, j + 1), I(nx - 1, j))]
    me = bpy.data.meshes.new("s"); me.from_pydata(v, [], f); o = bpy.data.objects.new("s", me); bpy.context.collection.objects.link(o); put(o, m)
    x = o.modifiers.new("n", "EDGE_SPLIT"); x.split_angle = .7
    return smooth(o)
def block(shade):
    skin = bump(mat("epi", SKIN[shade], .5, coat=.08), 9, .25, "voronoi"); dark = {0: "#3f2418", 1: "#7a4a33", 2: "#b98565"}[shade]
    e = lambda x, y: -.26 + .5 * hill(x, y) + .05 * math.sin(x * 9) * math.cos(y * 7)
    d = lambda x, y: -1.75 + .10 * math.sin(x * 1.6 + 1) + .05 * math.sin(x * 4 + y)
    layer(hill, e, skin); layer(e, d, bump(mat("derm", "#f0a598", .55), 5, .12)); layer(d, lambda x, y: -2.75, bump(mat("fat", "#ffdf9e", .5), 4, .5, "voronoi"))
    random.seed(4)
    # Small vessels on the cut face
    for c, z0 in (("#d64a4a", -1.05), ("#5f6fd0", -1.28)): tube([(-W - .0 + 2 * W * k / 9, -.0, z0 + .13 * math.sin(k * 1.3) + random.uniform(-.05, .05)) for k in range(10)], .035, mat("v", c, .4))
def studio(key):
    fresh(BG[key], 1.0); m = mat("floor", BG[key], .8); g = grid(lambda u, v: ((u - .5) * 400, (v - .1) * 400, -2.75), m, 2, 2)
    light((-5, -5, 7), (0, 1, -.6), 900, 3, "#fff2e6"); light((6, -4, 4), (0, 1, -.8), 320, 3, "#ffd6d0"); light((0, 6, 6), (0, 1, 0), 420, 4)
def view(at=(-2.9, -10.6, 3.3), to=(0, 1.0, -.55), lens=60): camera(at, to, lens, 6)
def key(o, name, v): o.node_tree.nodes["Principled BSDF"].inputs[name].default_value = v
def ease(a, b, t): t = min(1, max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t)
def show(o, on): o.hide_render = not on

def handpiece(tip, body="#fff6f2", band=CORAL, cable=True):
    """A plain hand tool standing on the point (0,0,0), moved by its parent."""
    e = bpy.data.objects.new("hand", None); bpy.context.collection.objects.link(e); w, b, k = mat("w", body, .25, coat=.6), mat("band", band, .3, coat=.5), mat("k", PLUM, .35, coat=.4)
    parts = []
    if tip == "square": parts += [box((0, 0, .16), (.86, .6, .3), mat("lens", "#bfe9ff", .05, glass=.6), .05), box((0, 0, .62), (1.05, .8, .66), w, .14)]
    elif tip == "round": parts += [rod((0, 0, .3), .16, .6, mat("lens", "#d9c8ff", .1, coat=1), r2=.3), rod((0, 0, .72), .36, .3, b, bevel=.05)]
    elif tip == "cup": parts += [rod((0, 0, .16), .46, .32, mat("cup", "#e8fffb", .03, glass=.92, ior=1.2), r2=.34), rod((0, 0, .5), .36, .36, w, bevel=.06)]
    elif tip == "flat": parts += [box((0, 0, .1), (1.7, .56, .2), k, .07), box((0, 0, .52), (1.9, .74, .68), w, .16)]
    z = {"square": .95, "round": .86, "cup": .68, "flat": .86}[tip]
    parts += [lathe([(0, z - .05), (.33, z - .05), (.36, z), (.36, z + .12), (.3, z + .22)], b), lathe([(.29, z + .2), (.31, z + .5), (.34, z + 1.2), (.3, z + 1.9), (.2, z + 2.05), (0, z + 2.08)], w)]
    parts.append(tube([(0, 0, z + 2.0), (0, .1, z + 2.6), (.5, .9, z + 3.3), (1.8, 2.2, z + 3.6), (4, 3.5, z + 3.2)], .09, k))
    for p in parts: p.parent = e
    e.rotation_euler = (-.12, .16, 0); return e

def beam_mat(color, strength): m = mat("beam", color, 1, glow=strength, alpha=.25); return m

def laser():
    studio("laser"); block(1); view(); X = [-2.3, -.75, .8, 2.35]; hairs = []; ink = mat("hair", "#1b0d0c", .35, coat=.3)
    for n, x in enumerate(X):
        g = mat(f"bulb{n}", "#ff5a36", .4, glow=0); h = mat(f"hair{n}", "#1b0d0c", .35, coat=.3)
        sheath = tube([(x, -.02, -1.42), (x + .05, -.02, -1.0), (x + .16, -.02, -.4), (x + .24, -.02, hill(x, 0) + .02)], .115, mat("sheath", "#d9786f", .5))
        root = tube([(x, -.11, -1.40), (x + .05, -.11, -1.0), (x + .16, -.11, -.4), (x + .24, -.11, .02)], .05, h)
        out = tube([(0, 0, 0), (.05, 0, .2), (.12, 0, .42), (.24, 0, .66)], .045, h); out.location = (x + .24, -.09, .02)
        bulb = ball((x, -.07, -1.45), .17, g, 32); hairs.append((x, g, h, root, out, bulb))
    for y in (1.1, 2.2, 3.3, 4.4):
        for x in (-3, -1.6, -.2, 1.3, 2.7): t = tube([(x + .1 * y, y, hill(x, y)), (x + .1 * y + .05, y, .2), (x + .1 * y + .2, y, .5)], .035, ink)
    hand = handpiece("square"); lm = beam_mat("#ff3b1f", 7); ray = rod((0, 0, -.75), .1, 1.5, lm, r2=.34, bevel=0); ray.parent = hand; ray.location = (0, -.0, -.72)
    glow = light((0, -1.2, -.8), (0, 0, -1.2), 0, .6, "#ff6a3c")
    def frame(t):
        s = t * 5 - .35; k = min(3, max(0, int(s))); f = s - k
        x = X[k] + .1; nx = X[min(3, k + 1)] + .1; go = ease(.62, 1, f) if k < 3 else 0
        px = x + (nx - x) * go if s > 0 else X[0] - 2.6 * (1 - ease(-.35, 0, s)) ** 1
        if s > 3.62: px = X[3] + .1 + 3.6 * ease(3.62, 4.65, s)
        hand.location = (px, .1, .1 + .22 * math.sin(math.pi * (go if s < 3.62 else 0)))
        on = max(0, math.sin(math.pi * min(1, max(0, (f - .12) / .42)))) if 0 <= s < 3.6 else 0
        show(ray, on > .03); key(lm, "Emission Strength", 9 * on); key(lm, "Alpha", .1 + .4 * on); glow.data.energy = 90 * on; glow.location.x = px; aim(glow, (px, 0, -1.3))
        for n, (hx, g, h, root, out, bulb) in enumerate(hairs):
            hot = s - n - .15; heat = ease(0, .3, hot) * (1 - ease(.55, 1.5, hot)); key(g, "Emission Strength", 14 * heat)
            gone = ease(.45, 1.35, hot); out.location.z = .02 + .15 * gone; out.scale = (1, 1, 1 - gone * .98); show(out, gone < .97); sc = 1 - .75 * gone; root.data.bevel_depth = .05 * (1 - .85 * gone); bulb.scale = (sc,) * 3
    film("laser", frame, 100, 960, 600, 14)

def pigment():
    studio("pigment"); block(2); view(); random.seed(8); hand = handpiece("round", band="#b9a2ff"); lm = beam_mat("#a86bff", 6); ray = rod((0, 0, -.35), .08, .8, lm, r2=.2, bevel=0); ray.parent = hand; ray.location = (0, 0, -.36)
    glow = light((0, -1.1, -.2), (0, 0, -.6), 0, .5, "#c79bff"); C = [-1.9, 0, 1.9]; grains = []
    m = mat("grain", "#3a1710", .5)
    for n, cx in enumerate(C):
        for _ in range(26):
            a, r = random.uniform(0, 6.28), abs(random.gauss(0, .3)); at = Vector((cx + r * 1.15 * math.cos(a), -.03 + random.uniform(-.05, .02), -.62 + r * .62 * math.sin(a))); o = ball(at, random.uniform(.055, .115), m, 16)
            out = Vector((random.gauss(0, .55), -random.uniform(.02, .16), random.uniform(-.55, .1))); grains.append((n, o, at, out))
    spots = []
    for cx in C: s = mat("spot", "#6b3b28", .6, alpha=.7); d = rod((cx, .7, hill(cx, .7) + .012), .42, .015, s, bevel=0); d.rotation_euler = (.0, .03, 0); spots.append(s)
    def frame(t):
        s = t * 4 - .3; k = min(2, max(0, int(s))); f = s - k; go = ease(.6, 1, f) if k < 2 else 0; x = C[k] + (C[min(2, k + 1)] - C[k]) * go
        if s < 0: x = C[0] - 2.8 * (1 - ease(-.3, 0, s))
        if s > 2.6: x = C[2] + 3.8 * ease(2.6, 3.7, s)
        hand.location = (x, .12, .1 + .2 * math.sin(math.pi * go))
        on = 0
        if 0 <= s < 2.6 and .1 < f < .55: on = max(0, math.sin((f - .1) / .45 * math.pi * 3)) ** 2
        show(ray, on > .03); key(lm, "Emission Strength", 10 * on); key(lm, "Alpha", .1 + .45 * on); glow.data.energy = 80 * on; glow.location.x = x; aim(glow, (x, 0, -.6))
        for n, o, at, out in grains: b = ease(.2, 1.7, s - n); o.location = at + out * b; z = 1 - .82 * b; o.scale = (z, z, z)
        for n, sp in enumerate(spots): key(sp, "Alpha", .72 - .5 * ease(.3, 1.8, s - n))
    film("pigment", frame, 100, 960, 600, 14)

def hydra():
    studio("hydra"); block(0); view(); light((-2, -5, 3), (0, 0, 0), 260, 2, "#ffd2b0"); hand = handpiece("cup", band=AQUA); water = mat("water", "#9ff0e6", .02, glass=.95, ior=1.2); drop = mat("drop", "#a9efe6", .04, coat=1, alpha=.4, glow=.05); random.seed(5)
    swirl = [tube([(.02 + (.05 + .36 * k / 20) * math.cos(k * .62 + p), (.05 + .36 * k / 20) * math.sin(k * .62 + p), .29 - .22 * k / 20) for k in range(21)], .03, mat("sw", "#4fd4c6", .1, glow=.35)) for p in (0, 2.1, 4.2)]
    spin = bpy.data.objects.new("spin", None); bpy.context.collection.objects.link(spin); spin.parent = hand
    for s in swirl: s.parent = spin
    pores = []
    for n in range(9):
        x = -2.9 + n * .73; rod((x, -.0, -.17), .09, .42, mat("pore", "#8b3f36", .6), r2=.13, bevel=0); plug = ball((x, -.06, -.1), .085, mat("plug", "#f1e2a8", .5), 20); pores.append((x, plug))
    drops = [(random.uniform(-3.4, 3.4), random.uniform(.2, 4.6), random.uniform(.05, .15)) for _ in range(70)]; wet = []
    for x, y, r in drops: o = ball((x, y, hill(x, y)), r, drop, 20); o.scale = (1, 1, .45); wet.append((x, o))
    def frame(t):
        p = -3.4 + 7.6 * ease(0, .92, t) - 1.2 * (1 - ease(0, .1, t)); hand.location = (p, .15, .02); spin.rotation_euler.z = -t * 40
        for x, o in pores: g = ease(0, .5, p - x + .35); o.location = (x + .15 * g, -.06, -.1 + .55 * g); s = 1 - g; o.scale = (s, s, s); show(o, s > .04)
        for x, o in wet: s = ease(.1, .9, p - x); s *= 1 - .0 * t; o.scale = (s, s, s * .45); show(o, s > .03)
    film("hydra", frame, 100, 960, 600, 14)

def hifu():
    studio("hifu"); block(1); view(); hand = handpiece("flat", band=SAND); X = [-2.7 + .6 * k for k in range(10)]; dots = []
    for x in X: m = mat("dot", "#ff7a2f", .4, glow=0); dots.append((x, m, ball((x, -.05, -1.68), .1, m, 24)))
    rings = []
    for k in range(5):
        m = beam_mat("#ffb03b", 2); a = 1.05; pts = lambda r: [(r * math.sin(q), -.06, r * math.cos(q)) for q in [(-.62 + 1.24 * i / 12) for i in range(13)]]
        o = tube(pts(1), .028, m); o.location = (0, 0, -1.68); rings.append((o, m))
    glow = light((0, -1.2, -1.0), (0, 0, -1.3), 0, .5, "#ff9a4a")
    def frame(t):
        s = min(9.999, max(0, (t - .06) / .78 * 10)); k = int(s); f = s - k; live = .06 < t < .84; x = X[k]
        c = -1.8 if s < 3.3 else 0 if s < 6.6 else 1.8
        slide = lambda a, b, u0, u1: a + (b - a) * ease(u0, u1, s)
        hx = slide(-1.8, 0, 2.9, 3.4) if s < 5 else slide(0, 1.8, 6.2, 6.7)
        if t < .06: hx = -1.8 - 3 * (1 - ease(0, .06, t))
        if t > .84: hx = 1.8 + 4.5 * ease(.84, .99, t)
        hand.location = (hx, .1, .06); hand.rotation_euler = (-.12, 0, 0)
        for n, (o, m) in enumerate(rings):
            r = 1.6 * (1 - ((f * 1 + n / 5) % 1)) + .06; o.scale = (r, 1, r); o.location.x = x; show(o, live); key(m, "Alpha", .15 + .6 * (1 - r / 1.4)); key(m, "Emission Strength", 1 + 3 * (1 - r / 1.4))
        glow.data.energy = 70 * math.sin(math.pi * f) if live else 0; glow.location.x = x; aim(glow, (x, 0, -1.6))
        for n, (dx, m, o) in enumerate(dots):
            a = ease(n + .3, n + .8, (t - .06) / .78 * 10); key(m, "Emission Strength", 9 * a * (1 - .75 * ease(n + 1, n + 3, (t - .06) / .78 * 10))); z = .02 + a * (1 - .15 * ease(.86, 1, t)); o.scale = (z,) * 3
    film("hifu", frame, 100, 960, 600, 14)

def prp():
    fresh(BG["prp"], 1.0); m = mat("floor", BG["prp"], .8); grid(lambda u, v: ((u - .5) * 60, -14 + 20 * v if v < .9 else 4 + 3 * math.sin((v - .9) * 15.7), 0 if v < .9 else 3 * (1 - math.cos((v - .9) * 15.7)) if v < .999 else 40), m, 2, 200)
    light((-5, -5, 7), (0, 0, 1.5), 700, 3, "#fff2e6"); light((6, -3, 4), (0, 0, 1.5), 320, 3, "#ffd6d0"); light((0, 6, 5), (0, 0, 1.5), 500, 4)
    glass = mat("glass", "#ffffff", .05, alpha=.16, coat=1); mix = mat("mix", "#c4142e", .25, coat=.4); plasma = mat("plasma", "#ffbf4a", .2, coat=.4); buffy = mat("buffy", "#fff3df", .4); red = mat("red", "#a80d24", .25, coat=.4); cap = mat("cap", AQUA, .35, coat=.4); st = mat("stand", "#fff6f2", .4, coat=.4)
    tubes = []
    for n, (x, y) in enumerate([(-1.7, .5), (0, 0), (1.7, .5)]):
        e = bpy.data.objects.new("t", None); bpy.context.collection.objects.link(e); e.location = (x, y, .55)
        g = lathe([(0, 0), (.22, .04), (.36, .16), (.42, .36), (.42, 3.3)], glass); c = rod((0, 0, 3.42), .5, .46, cap, bevel=.06)
        def fluid(m, a, b): o = rod((0, 0, 0), .385, 1, m, bevel=0); o.parent = e; return o
        r, bu, pl, mi = fluid(red, 0, 1), fluid(buffy, 0, 1), fluid(plasma, 0, 1), fluid(mix, 0, 1); bot = lathe([(0, .03), (.2, .07), (.33, .18), (.385, .37)], red); bot.parent = e
        for o in (g, c): o.parent = e
        tubes.append((e, r, bu, pl, mi, n))
    lathe([(0, 0), (2.9, 0), (3.0, .06), (3.0, .5), (2.9, .58), (0, .58)], st, (0, .3, 0))
    drop = [ball((0, 0, 0), .1, plasma, 24) for _ in range(0)]
    camera((-1.6, -11.5, 3.6), (0, 0, 2.1), 52, 5)
    def span(o, a, b): o.location = (0, 0, (a + b) / 2); o.scale = (1, 1, max(.001, b - a)); show(o, b - a > .01)
    def frame(t):
        for e, r, bu, pl, mi, n in tubes:
            q = ease(.12 + .06 * n, .72 + .06 * n, t); lo, hi = .36, 2.75; a = lo + (hi - lo) * (1 - .55 * q); p = lo + (hi - lo) * .45
            top_red = hi - (hi - p) * q; b = .11 * ease(.3, 1, q)
            span(r, lo, top_red - b if q > 0 else hi); span(bu, top_red - b, top_red); span(pl, top_red, hi); span(mi, 0, 0)
            e.rotation_euler.z = 14 * ease(0, .6, t)
    film("prp", frame, 100, 960, 600, 14)
if __name__ == "__main__":
    for k in sys.argv[1:] or ["laser", "pigment", "hydra", "hifu", "prp"]: globals()[k]()
