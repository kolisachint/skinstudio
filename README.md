# The Skin Studio

Clinic management for The Skin Studio, Pune. The owner chose the Animated prototype on 29-12-2026. The full app is being built in that design on this branch.

| Prototype | Idea |
|---|---|
| Simple | One person and one button at a time |
| Animated, chosen | The clinic as a live floor. People move through it |
| Professional | Everything on one desk, with keyboard shortcuts |

All people, numbers and prices are invented.

## Look at them

The chosen design is [`skinstudio-v1.html`](docs/design/prototype/skinstudio-v1.html). [SYNC.md](docs/design/prototype/SYNC.md) says how it changes.

Open a file from [`docs/design/prototype`](docs/design/prototype) in a browser. Each file is complete by itself. It shows the live app in a desktop and an iPhone frame, in light and dark, with a name for every screen.

## Run them

You need [Bun](https://bun.com). The project brings its own copy of Bun 1.5.

```
bun install
bun run dev
```

Then open http://localhost:4173. Add `/app` to a prototype's address (for example `/simple/app`) to use it without frames on a tablet or phone.

## Compile one file with Bun 1.5 AOT

```
bun run build
./dist/skinstudio
```

This compiles for the computer you run it on, so build on your Mac to run on your Mac.

## Change them

```
bun run pages   # rebuild the three files in docs/design/prototype
bun run check   # types
bun run test    # clinic rules
```

- `prototypes/shared`: demo data and clinic rules. All three designs use the same ones.
- `prototypes/simple`, `animated`, `professional`: one design each.
- `prototypes/shell`: the viewer with frames, themes, screen names and notes.

## People to sign in as

| Person | Role |
|---|---|
| Dr. Ananya | Owner |
| Dr. Rohan | Doctor |
| Dr. Meera | Tenant doctor |
| Kavita | Reception |

Choose one at the top. There is no password in the prototypes. [docs/RULES.md](docs/RULES.md) shows what each one sees and the rules behind it.

See also [CHALLENGES.md](CHALLENGES.md), [ASSUMPTIONS.md](ASSUMPTIONS.md) and [KNOWN_GAPS.md](KNOWN_GAPS.md).
