# Small bottles with white pills, for the homeopathy page.
from kit import *
import random
from products import stage
def main():
    stage("#c9dfa9"); random.seed(6); g = mat("glass", "#a8561c", .06, alpha=.5, coat=1); pill = mat("pill", "#fffdf8", .5, coat=.2); cork = mat("cork", "#c79a6a", .8); paper = mat("paper", "#fff6ea", .7); leaf = mat("leaf", "#5f9c68", .6)
    for k, (x, y, h) in enumerate([(-1.75, .5, 1.5), (-.6, -.1, 1.9), (.6, .5, 1.55), (1.75, 0, 1.75)]):
        r = .42; lathe([(0, 0), (r - .04, 0), (r, .05), (r, h * .78), (r * .62, h * .9), (r * .62, h)], g, (x, y, 0)); rod((x, y, h + .02), r * .58, .26, cork, r2=r * .66, bevel=.02)
        lathe([(r + .006, h * .22), (r + .008, h * .23), (r + .008, h * .55), (r + .006, h * .56)], paper, (x, y, 0))
        for _ in range(150):
            a, d = random.uniform(0, 6.28), r * .82 * math.sqrt(random.random()); ball((x + d * math.cos(a), y + d * math.sin(a), random.uniform(.07, h * .62)), .058, pill, 12)
    for _ in range(26): ball((random.uniform(-2.4, 2.4), random.uniform(-2.2, -.9), .06), .06, pill, 16)
    camera((-1.6, -11.5, 3.6), (.1, 0, .85), 66, 5); still("remedies", 1600, 1000, 56)
main()
