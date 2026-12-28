# Prototypes

One self-contained HTML file per design, built by `bun run pages`.

| Design | File | Page |
|---|---|---|
| Simple | `skinstudio-simple-v2.html` | https://claude.ai/artifact/PcPx8Z4tUYrrD8qj7oxUbr |
| Animated | `skinstudio-animated-v2.html` | https://claude.ai/artifact/PWG4RRHMksnCAJxyXenXPg |
| Professional | `skinstudio-professional-v2.html` | https://claude.ai/artifact/JCLDUv3wPcfnEG8kRUjBUe |

The owner decides who can open the pages. Anyone with a link can open them now. They hold demo data only.

## Ask for a change

Quote the design, the screen, the device and the theme: "Animated / Take payment, iPhone, dark". Labels in the top bar puts a name on each part of a screen.

Choose a person at the top to see that person's app. Screens they do not have are grey.

Screens: Today, Visit, Get consent, Finish visit, Diary, Book a visit, New patient, Patients, Patient, Prescription, Money, Take payment, Stock, Stock item. Add the name to the address to open one, for example `#pay`.

For scripts: `skinstudioProto.shot("pay")` and `skinstudioProto.sign("ro")`, with `an`, `ro`, `me` or `ka`. An unknown name returns the list.
