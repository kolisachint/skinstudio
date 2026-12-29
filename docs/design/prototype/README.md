# Prototypes

`skinstudio-v1.html` is the design the clinic app follows. It is the Animated prototype the owner chose on 29-12-2026. Open the file in any browser. [SYNC.md](SYNC.md) says how a design change becomes the next version, and where the app differs.

| File | Status | Page |
|---|---|---|
| `skinstudio-v1.html` | Chosen, frozen. The app follows this. | https://claude.ai/artifact/PWG4RRHMksnCAJxyXenXPg |
| `skinstudio-site-v1.html` | The public website, first version. Phone and desktop, light and dark on one sheet | https://claude.ai/artifact/9BcJ2LLeenZ9vxLbxcVGjX |
| `skinstudio-animated-v2.html` | The same design before it was chosen. Kept as the page shows it. | Same page |
| `skinstudio-simple-v2.html` | Not chosen | https://claude.ai/artifact/PcPx8Z4tUYrrD8qj7oxUbr |
| `skinstudio-professional-v2.html` | Not chosen | https://claude.ai/artifact/JCLDUv3wPcfnEG8kRUjBUe |

`bun run pages` builds the three `-v2` files from `prototypes/`. It never touches `skinstudio-v1.html`.

The owner decides who can open the pages. Anyone with a link can open the first pages now. The website page is private to the owner. They hold demo data only.

## Ask for a change

Quote the design, the screen, the device and the theme: "v1 / Take payment, iPhone, dark". Labels in the top bar puts a name on each part of a screen.

Choose a person at the top to see that person's app. Screens they do not have are grey.

Screens: Today, Visit, Get consent, Finish visit, Diary, Book a visit, New patient, Patients, Patient, Prescription, Money, Take payment, Stock, Stock item. Add the name to the address to open one, for example `#pay`.

For scripts: `skinstudioProto.shot("pay")` and `skinstudioProto.sign("ro")`, with `an`, `ro`, `me` or `ka`. An unknown name returns the list.
