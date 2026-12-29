# The first picture on the home page: light moving over skin of three shades.
from kit import *
import random
fresh("#6b3a58", .45)
def form(shade, at, size, turn, seed):
    m = mat("skin", SKIN[shade], rough=.5, coat=.06); bump(m, 60, .07, "voronoi")
    m.node_tree.nodes["Principled BSDF"].inputs["Coat Roughness"].default_value = .3
    def at_(u, v):
        x, y = (u - .5) * 14, (v - .5) * 9
        z = 1.5 * math.exp(-(y * .55) ** 2) + .32 * math.sin(x * .55 + seed) * math.exp(-(y * .4) ** 2) + .10 * math.sin(x * 1.1 + y * .6 + seed * 2)
        return (x, y, z)
    o = grid(at_, m, 260, 160); o.location = at; o.rotation_euler = turn; o.scale = (size,) * 3; return o
form(2, (-1.6, 5.4, .5), 1.25, (.25, .14, .42), 1.2)
form(1, (1.4, 1.6, -.35), 1.05, (.16, .02, .22), 3.1)
form(0, (2.6, -1.9, -1.0), .95, (.05, .10, .34), 5.0)
key = light((-6, 2, 5), (0, 1, 0), 620, 2.4, "#ffd9bf")
light((7, 6, 4), (0, 2, 0), 420, 3.5, "#ff9aa0")
light((0, -6, 6), (0, 0, 0), 300, 6, "#ffe9dc")
camera((0, -9.2, 4.7), (0, 1.0, .1), 42, 2.2)
def frame(t):
    key.location = (-5.5 + 4.6 * (1 - math.cos(2 * math.pi * t)), 1.4 + 1.2 * wave(t), 4.4 + .5 * wave(t, 1, .25)); aim(key, (0, 1.2, 0))
if __name__ == "__main__":
    import sys
    # "still" makes the large first picture, the same moment that the film starts with (frame 12 in media/make.py).
    if "still" in sys.argv: frame(12 / 48); still("hero", 2400, 1350, 20)
    else: film("hero", frame, 48, 1280, 720, 20)
