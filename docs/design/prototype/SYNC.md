# Design and app in step

| | |
|---|---|
| Design the app follows | `skinstudio-v1.html` |
| Chosen | 29-12-2026, the Animated prototype |
| App code | `src/web/` |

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

## Differences between the app and v1

The app is being built. These are the planned differences. Each one is checked off here when it is in the code.

| Where | In the app | Why |
|---|---|---|
| Start | A sign-in page. v1 switches person from a list. | Each person needs a login of their own. |
| People | A fifth view, for treatment staff | The spec has five roles. v1 shows four. |
| Rail | One more place, More, for enquiries, reports, team and settings | v1 shows only the daily part. |
| Diary | Confirmed is a status of its own, and there is a week view | Both are in the spec. |
| Consent | The full text and a signature drawn on the screen | v1 only ticks a box. |
| Motion | Entrances play once. Each person can choose full, calm or still | Motion that repeats all day tires staff. |
| Stock | Expiry in 30, 60 and 90 days | v1 says only "Expiring soon". |
| Clock | Real time | v1 stands still at 11:40 AM. |
| Font | Comes with the app | v1 loads it from Google. The app must work without outside services. |
