"""Small tools shared by every scene. Run a scene with: python3 media/blender/<scene>.py [still|film|look]"""
import bpy, math, os, sys
from mathutils import Vector

PLUM, CORAL, SAND, BLUSH, AQUA, CREAM = "#3d1743", "#ff7f67", "#ffb45e", "#ffdcd8", "#5fdccb", "#fff1ea"
SKIN = ["#5b3626", "#9a6a50", "#d0a184"]  # deep, medium and light brown

def rgb(h, a=1.0):
    h = h.lstrip("#"); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4) for x in c) + (a,)

def fresh(world="#ffe6e6", strength=.6):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True
    bg = w.node_tree.nodes.get("Background") or w.node_tree.nodes.new("ShaderNodeBackground")
    bg.inputs[0].default_value = rgb(world); bg.inputs[1].default_value = strength
    s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - High Contrast"
    return s

def mat(name, color, rough=.5, metal=0, glass=0, glow=0, coat=0, sss=0, alpha=1, ior=1.45, sheen=0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = rgb(color); p.inputs["Roughness"].default_value = rough; p.inputs["Metallic"].default_value = metal
    p.inputs["Transmission Weight"].default_value = glass; p.inputs["IOR"].default_value = ior; p.inputs["Coat Weight"].default_value = coat; p.inputs["Alpha"].default_value = alpha
    p.inputs["Sheen Weight"].default_value = sheen
    if sss: p.inputs["Subsurface Weight"].default_value = sss; p.inputs["Subsurface Radius"].default_value = (1, .5, .35); p.inputs["Subsurface Scale"].default_value = .06
    if glow: p.inputs["Emission Color"].default_value = rgb(color); p.inputs["Emission Strength"].default_value = glow
    return m

def bump(m, scale=60, strength=.15, kind="noise", detail=4):
    t = m.node_tree; p = t.nodes["Principled BSDF"]
    n = t.nodes.new("ShaderNodeTexNoise" if kind == "noise" else "ShaderNodeTexVoronoi"); n.inputs["Scale"].default_value = scale
    if kind == "noise": n.inputs["Detail"].default_value = detail
    c = t.nodes.new("ShaderNodeTexCoord"); t.links.new(c.outputs["Object"], n.inputs["Vector"])
    b = t.nodes.new("ShaderNodeBump"); b.inputs["Strength"].default_value = strength; b.inputs["Distance"].default_value = .02
    t.links.new(n.outputs[0], b.inputs["Height"]); t.links.new(b.outputs[0], p.inputs["Normal"])
    return m

def put(o, m=None, name=None):
    if m: o.data.materials.clear(); o.data.materials.append(m)
    if name: o.name = name
    return o
def smooth(o, sub=0):
    for f in o.data.polygons: f.use_smooth = True
    if sub: x = o.modifiers.new("s", "SUBSURF"); x.levels = x.render_levels = sub
    return o
def box(at, size, m, r=.03, seg=4):
    bpy.ops.mesh.primitive_cube_add(location=at); o = bpy.context.object; o.scale = [v / 2 for v in size]
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if r: b = o.modifiers.new("b", "BEVEL"); b.width = r; b.segments = seg; b.limit_method = "ANGLE"
    return smooth(put(o, m))
def ball(at, r, m, seg=48):
    bpy.ops.mesh.primitive_uv_sphere_add(location=at, radius=r, segments=seg, ring_count=seg // 2); return smooth(put(bpy.context.object, m))
def rod(at, r, h, m, rot=(0, 0, 0), r2=None, bevel=.01, seg=64):
    bpy.ops.mesh.primitive_cone_add(location=at, radius1=r, radius2=r if r2 is None else r2, depth=h, vertices=seg, rotation=rot); o = bpy.context.object
    if bevel: b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = 3; b.limit_method = "ANGLE"
    return smooth(put(o, m))
def tube(points, r, m, cyclic=False):
    c = bpy.data.curves.new("c", "CURVE"); c.dimensions = "3D"; c.bevel_depth = r; c.bevel_resolution = 6; c.resolution_u = 24; c.use_fill_caps = True
    s = c.splines.new("NURBS"); s.points.add(len(points) - 1); s.use_endpoint_u = not cyclic; s.order_u = 4; s.use_cyclic_u = cyclic
    for p, v in zip(s.points, points): p.co = (*v, 1)
    o = bpy.data.objects.new("tube", c); bpy.context.collection.objects.link(o); c.materials.append(m); return o
def lathe(profile, m, at=(0, 0, 0), steps=96):
    """Turns a list of (radius, height) into a round body."""
    v, f, n = [], [], len(profile)
    for k in range(steps):
        a = 2 * math.pi * k / steps
        v += [(r * math.cos(a), r * math.sin(a), z) for r, z in profile]
    for k in range(steps):
        j = (k + 1) % steps
        f += [(k * n + i, j * n + i, j * n + i + 1, k * n + i + 1) for i in range(n - 1)]
    me = bpy.data.meshes.new("l"); me.from_pydata(v, [], f); me.validate(); o = bpy.data.objects.new("l", me); bpy.context.collection.objects.link(o); o.location = at
    return smooth(put(o, m))
def grid(fn, m, u=120, w=120):
    v = [fn(i / (u - 1), j / (w - 1)) for j in range(w) for i in range(u)]
    f = [(j * u + i, j * u + i + 1, (j + 1) * u + i + 1, (j + 1) * u + i) for j in range(w - 1) for i in range(u - 1)]
    me = bpy.data.meshes.new("g"); me.from_pydata(v, [], f); o = bpy.data.objects.new("g", me); bpy.context.collection.objects.link(o); return smooth(put(o, m))

def light(at, to, power, size, color="#ffffff", kind="AREA", size_y=None):
    d = bpy.data.lights.new("l", kind); d.energy = power; d.color = rgb(color)[:3]
    if kind == "AREA": d.size = size; d.shape = "RECTANGLE" if size_y else "DISK"
    if size_y: d.size_y = size_y
    if kind in ("SPOT", "POINT"): d.shadow_soft_size = size
    o = bpy.data.objects.new("l", d); bpy.context.collection.objects.link(o); o.location = at; aim(o, to); return o
def aim(o, to): o.rotation_euler = (Vector(to) - Vector(o.location)).to_track_quat("-Z", "Y").to_euler()
def camera(at, to, lens=50, f=None):
    c = bpy.data.cameras.new("c"); c.lens = lens; o = bpy.data.objects.new("c", c); bpy.context.collection.objects.link(o); o.location = at; aim(o, to); bpy.context.scene.camera = o
    if f: c.dof.use_dof = True; c.dof.aperture_fstop = f; c.dof.focus_distance = (Vector(to) - Vector(at)).length
    return o

def setup(w, h, samples):
    s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.use_adaptive_sampling = True; s.cycles.adaptive_threshold = .03
    s.cycles.max_bounces = 8; s.cycles.caustics_reflective = s.cycles.caustics_refractive = False; s.cycles.seed = 1
    s.render.resolution_x = w; s.render.resolution_y = h; s.render.resolution_percentage = 100; s.render.use_persistent_data = True; s.render.image_settings.file_format = "PNG"
OUT = os.environ.get("RENDERS", "/tmp/r")
def still(name, w=1600, h=1000, samples=96):
    if os.environ.get("LOOK"): w, h, samples = w // 3, h // 3, 24
    setup(w, h, samples); os.makedirs(OUT, exist_ok=True); bpy.context.scene.render.filepath = f"{OUT}/{name}.png"; bpy.ops.render.render(write_still=True)
def film(name, frame, count, w=1280, h=720, samples=32):
    """Calls frame(t) with t from 0 to 1 for each picture. The film ends where it starts."""
    look = os.environ.get("LOOK"); setup(w // 2 if look else w, h // 2 if look else h, 12 if look else samples)
    os.makedirs(f"{OUT}/{name}", exist_ok=True)
    first, step = int(os.environ.get("FROM", 0)), int(os.environ.get("STEP", 1))
    for k in ([int(count * float(x)) for x in look.split(",")] if look else range(first, count, step)):
        path = f"{OUT}/{name}/{k:04d}.png"
        if os.path.exists(path) and not look: continue
        frame(k / count); bpy.context.scene.render.filepath = path; bpy.ops.render.render(write_still=True)
def wave(t, k=1, p=0): return math.sin(2 * math.pi * (k * t + p))
