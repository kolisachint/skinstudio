"""Turns the renders into small web files: python3 media/make.py <folder with renders>
Needs Pillow, numpy and ffmpeg. Writes src/site/media/*.webp, *.mp4 and media.json."""
import json, os, subprocess, sys, glob
import numpy as np
from PIL import Image
SRC, OUT = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), "../src/site/media")
# name: (first frame shown, frames each second, times each frame is blended into the next)
FILMS = {"hero": (12, 24, 4), "laser": (46, 20, 1), "pigment": (50, 20, 1), "hydra": (48, 20, 1), "hifu": (52, 20, 1), "prp": (62, 20, 1)}
STILLS = ["products", "product-sunscreen", "product-moisturiser", "product-facewash", "product-serum", "room-reception", "room-consult", "room-laser-room", "room-care-room", "clinic", "remedies"]
listing = json.load(open(f"{OUT}/media.json")) if os.path.exists(f"{OUT}/media.json") else {}
def picture(name, im, quality=78):
    im = im.convert("RGB"); w, h = im.size; sizes = [s for s in (480, 800, 1280, 1920) if s < w * .9] + [w]
    for s in sizes: im.resize((s, round(h * s / w)), Image.LANCZOS).save(f"{OUT}/{name}-{s}.webp", quality=quality, method=6)
    r, g, b = im.resize((1, 1), Image.BOX).getpixel((0, 0)); listing[name] = {"w": w, "h": h, "sizes": sizes, "blur": f"#{r:02x}{g:02x}{b:02x}"}
# Phones hold a tall screen, so they get their own cut of these: how wide it is for its height, and where in the picture it lies.
TALL = {"hero": (.62, .62)}
def cut(w, h):
    wide = round(h * TALL["hero"][0] / 2) * 2; left = round((w - wide) * TALL["hero"][1]); return slice(left, left + wide)
def movie(name, a, fps):
    h, w, _ = a[0].shape
    p = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-r", str(fps), "-i", "-", "-c:v", "libx264", "-preset", "veryslow", "-crf", "27", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", f"{OUT}/{name}.mp4"], stdin=subprocess.PIPE)
    for f in a: p.stdin.write(np.clip(f, 0, 255).astype(np.uint8).tobytes())
    p.stdin.close(); p.wait()
def film(name, first, fps, blend):
    files = sorted(glob.glob(f"{SRC}/{name}/*.png")); a = [np.asarray(Image.open(f).convert("RGB"), np.float32) for f in files]; n = len(a)
    if blend > 1: a = [a[i] * (1 - k / blend) + a[(i + 1) % n] * (k / blend) for i in range(n) for k in range(blend)]; first *= blend
    else:  # The end melts into the start, so the loop has no jump.
        m = 10; a = a[m:n - m] + [a[n - m + k] * (1 - (k + 1) / (m + 1)) + a[k] * ((k + 1) / (m + 1)) for k in range(m)]; first = max(0, min(first, n) - m)
    a = a[first:] + a[:first]; h, w, _ = a[0].shape
    if name in TALL: movie(f"{name}-tall", [f[:, cut(w, h)] for f in a], fps)
    movie(name, a, fps); big = f"{SRC}/{name}.png"; first = Image.open(big) if os.path.exists(big) else Image.fromarray(np.clip(a[0], 0, 255).astype(np.uint8)); picture(name, first, 88); listing[name]["film"] = round(len(a) / fps, 2)
    if name in TALL: W, H = first.size; s = cut(W, H); picture(f"{name}-tall", first.crop((s.start, 0, s.stop, H)), 90)
only = sys.argv[2:]
for k, v in FILMS.items():
    if (not only or k in only) and glob.glob(f"{SRC}/{k}/*.png"): film(k, *v)
for k in STILLS:
    if (not only or k in only) and os.path.exists(f"{SRC}/{k}.png"): picture(k, Image.open(f"{SRC}/{k}.png"))
json.dump(dict(sorted(listing.items())), open(f"{OUT}/media.json", "w"), indent=1)
print(f"{len(listing)} pictures and films, {sum(os.path.getsize(f) for f in glob.glob(OUT + '/*')) // 1024} KB")
