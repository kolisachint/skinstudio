# Design and app in step

| | |
|---|---|
| Design the app follows | `skinstudio-v1.html` |
| Chosen | 29-12-2026, the Animated prototype |
| App code | `src/web/` |
| Design the website follows | `skinstudio-site-v1.html` |
| Website code | `src/site/` |

## Rules

1. A version file is frozen. `prototypes/frozen.test.ts` fails when one changes.
2. A design change starts as a new file: `skinstudio-v1.1.html` for a small change, `skinstudio-v2.html` for a new direction. The older file stays.
3. Each new file gets a line under Versions: what changed and why.
4. The app follows one version, named at the top of this page. Change that line in the same commit that brings the change into `src/web/`.
5. When the app must differ from the design, write it under Differences. If the design should follow, the next version picks it up.

## Versions

| Version | Date | What changed | Why |
|---|---|---|---|
| v1 | 29-12-2026 | First version. The same page the owner approved, with only the version label changed. | The owner chose Animated. |

The website has its own line of versions:

| Version | Date | What changed | Why |
|---|---|---|---|
| site v1 | 29-12-2026 | First version: 20 pages, phone and desktop, light and dark. Colours, type and shapes come from v1 of the app. | The owner asked for a public website. Not chosen yet. |

`bun scripts/site.ts design` writes the current website as such a file. Copy it here under a new name when a design is settled, and add its print to `prototypes/frozen.test.ts`. The films are too large for it and lie in `src/site/media`.

## Differences between the app and v1

All of these are in the code.

| Where | In the app | Why |
|---|---|---|
| Start | A sign-in page. v1 switches person from a list. | Each person needs a login of their own. |
| People | A fifth view, for treatment staff | The spec has five roles. v1 shows four. |
| Rail | One more place, More, for enquiries, calls, packages, reports, team, settings and backup | v1 shows only the daily part. |
| Today | A row of small reminders on top: visits to confirm, calls, enquiries, stock alerts | The spec asks for them on the home screen. |
| Header | The person's name opens their own settings | Motion, light or dark, password and sign out live there. |
| Diary | A dot marks a confirmed visit. Day or week. Leave and breaks can be opened and changed | The spec asks for a week view, confirmed visits and leave. |
| Finish visit | The full session record: area, energy, pulse, passes, shots, who did it | The spec asks for one record per session. |
| Consent | The full text and a signature drawn on the screen | v1 only ticks a box. |
| Prescription | Each line can be changed. Templates, complaint and diagnosis | The spec asks for them. |
| Patient | Buttons in pairs, photos, consents and the person's data below the story | More to do on this page than in v1. |
| Money | Bills and payments of the day under the two main panels | Reception closes the day with them. |
| Stock | Expiry in 30, 60 and 90 days | v1 says only "Expiring soon". |
| Dates | DD-MM-YYYY in every date box, typed or picked | A browser's own date box follows the device and can show the month first. |
| Messages on top | At the bottom left while a panel is open on a wide screen | They covered the panel's title. |
| Motion | Entrances play once after signing in. Equipment moves for a short while. Each person can choose Full, Calm or Still | Motion that repeats all day tires staff. |
| Clock | Real time. The demo starts at 11:40 AM and runs on | v1 stands still. |
| Font | Comes with the app | v1 loads it from Google. The app must work without outside services. |
| Patient | A button "Send a private link", and a panel that shows the link and its code once | The website shows patients their own visit, bill, prescription or consent text. |
| Address | `/app` beside the website. A link such as `/app#visit-12` opens that screen | The team comes from messages and from the website. |
| Arriving | A tick marks a confirmed visit | The word did not fit on a narrow screen. |
| Today | A new website request stands on top, with one button, Confirm | A request looked like any older enquiry. |
| Today | "To pay" is now "Desk". Everybody stops there until reception says they can go home | Patients with nothing to pay left without the next visit. |
| Desk | A checklist: print, sell what was prescribed, take the money, book the next visit | v1 only takes the money. |
| Header | A button for help and requests, on every page, with the number that waits | The owner asked for help between colleagues. |
| Today, phone | One row: Walk-in and one more button. The rest is behind "things to do". The owner also sees "Waiting for you" | The owner asked for a phone page as calm as v1. |
| More, phone | A grid of places, one tap each | Eleven names did not fit in a strip. |
| Size | A choice, Phone or Desktop, on the sign-in page and under your own name. "Request Desktop Website" does the same | A phone kept the narrow page. |
| Visit | The next step is the only filled button. The others are quiet, and rare ones are behind "More for this visit" | One clear action on each screen. |
| Fields, chips, focus | A thin edge under a field, a ring on what is chosen, a dark ring for the keyboard | The colours of v1 differ too little for weak eyes: 1.2 to 1.8 where 3 is needed. |
