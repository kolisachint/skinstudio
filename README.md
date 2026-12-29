# The Skin Studio

Two parts that share one server: the public website, where people learn about treatments and ask for a visit, and the clinic app behind it.

The app is clinic management for The Skin Studio, Pune: patients, diary, visits, prescriptions, packages, bills, stock, enquiries, reports and backup, for five roles. The screens follow the Animated design the owner chose, [`skinstudio-v1.html`](docs/design/prototype/skinstudio-v1.html).

All people, numbers, prices and pictures in the demo and on the website are invented. [docs/CLINIC_LIST.md](docs/CLINIC_LIST.md) lists what the clinic must send. **Do not enter real patient data yet.** [KNOWN_GAPS.md](KNOWN_GAPS.md) lists what is needed first.

## Start the demo

You need [Bun](https://bun.com) and [PostgreSQL](https://www.postgresql.org) 16 or newer. The project brings its own copy of Bun 1.5.

| Computer | Install PostgreSQL |
|---|---|
| Mac | `brew install postgresql@16` |
| Ubuntu 24.04 | `sudo apt install postgresql` |

You set up nothing in it. The command below starts a PostgreSQL of its own, only for this folder, and stops it again. On a Mac this was not tried yet.

```
bun install
bun run start
```

Open http://localhost:4180 for the website and http://localhost:4180/app for the app. A tablet or phone on the same network can open the same address with the computer's name in place of `localhost`. What one person does shows on every other screen at once.

The demo runs on the latest Tuesday, and its clock starts at 11:40 AM, so there is always a busy morning. It starts again by itself when that day ends. The owner can also start it again: tap your name, then "Start the demo again".

## Demo logins

Choose a person on the first page. The password for all is `skin-studio-demo`.

| Login | Role | Person | Sees |
|---|---|---|---|
| `owner` | Owner | Dr. Ananya Deshmukh, homeopath | Everything, except the tenant doctor's notes |
| `doctor` | Doctor | Dr. Rohan Kulkarni, dermatologist | Clinic patients, diary, records, prescriptions, consent, photos. No money |
| `reception` | Reception | Kavita Sawant | Contact details, diary, bills, packages, enquiries, stock for sale. No medical record |
| `staff` | Treatment staff | Suresh Patil | Today's treatments, session records, stock |
| `tenant` | Tenant doctor | Dr. Meera Joshi | Only their own patients, visits and prescriptions |

The server checks every read and every step. A screen that hides a button is never the only protection.

## Walk through it in 10 minutes

1. **Reception, 2 minutes.** Tap Ritika Menon under Arriving, then Check in. Tap Pooja Nair under To pay and take ₹1,000 of the ₹2,500. The ring shows what is left. Take the rest.
2. **Reception, 1 minute.** Tap Walk-in, choose a patient and a treatment, and check them in. Only free doctors, rooms and machines are offered.
3. **Doctor, 2 minutes.** Sign in as the doctor. Finish Vikram Salunkhe's HIFU: write the area and how the skin reacted. The gel leaves the stock and the bill goes to reception. Start Neha Jadhav's laser session and finish it: her package goes from 6 to 5.
4. **Doctor, 1 minute.** Open Rutuja More from Patients. Sign the consent for photos with a finger, then add a photo. Open Pooja Nair and compare two photos.
5. **Owner, 2 minutes.** Sign in as the owner. Open Farhan Shaikh and write a prescription with Graphites 200C. The app warns about the allergy. Finalise it, then print it on A5.
6. **Owner, 1 minute.** Open Money, then a bill, and cancel it with a reason. Open More, then Record: the line is there, and nobody can remove it.
7. **Owner, 1 minute.** Open More, then Reports, then Backup. Make a backup, change something, and restore.

## The website

`bun run site:dev` opens it at http://localhost:4190 and builds it again after every change, in about half a second.

| To change | Edit |
|---|---|
| A price, a doctor, an address, opening hours, a product | `src/content`. The website and the app's demo both read it |
| What a page says about a treatment | One entry in `src/content/treatments.ts`. The page, the card, the price list and the form follow |
| A sample into the real thing | Take `sample(...)` away around the value. The mark on the page and the line in the clinic's list go away with it |
| A page | One file in `src/site/pages`, and one line in the list in `src/site/shell.ts` |
| A picture or a film | `media/blender` holds the scenes and `media/make.py` makes the small files. Or put a real photo through `media/make.py` |
| Colours and type | `src/site/style.css` |

The pages are plain HTML. Each needs one small script and works without it, apart from the request form and the private page. Films load only when somebody reaches them. The app's code never loads on a public page.

| Command | Makes |
|---|---|
| `bun run site` | `dist/site`, for the clinic's own server. The server shows it at `/` and the app at `/app` |
| `bun scripts/site.ts pages` | `dist/pages`, a prototype without a server, for example for GitHub Pages. Search engines are asked to stay out |
| `bun scripts/site.ts one` | `dist/one`, the same as one page with its files beside it, for a private claude.ai page |
| `bun scripts/site.ts design` | `dist/skinstudio-site.html`, the design on phone and desktop, light and dark |
| `bun run site:list` | `docs/CLINIC_LIST.md` |

### Speed

Measured on 29-12-2026.

| What | Result | How |
|---|---|---|
| First view of the home page on a phone | 75 KB: page 13, script 4, type 32, picture 26 | Sizes after Brotli |
| First view of the other pages | 44 to 62 KB | The same |
| First text, then the large picture | 0.41 s, then 0.45 s | A real browser at 390 pixels, a fast line, from a test address |
| The same on a slow phone line | About 1 s | Calculated for 1.6 Mbit/s and 150 ms, not measured |
| Movement of the page while it loads | 0.002 | Below 0.1 counts as good |
| Build of all 20 pages | 0.2 to 0.35 s | `bun run site` |
| The server as one file | 0.8 s | `bun run build` |

The hero film starts after the page has loaded. `test/site.test.ts` fails when a page grows past 20 KB or its scripts past 12 KB.

### Links from the website into the app

| Who | Link | What happens |
|---|---|---|
| Anyone | `/book/` | The request lands on reception's list of enquiries, with the source Website |
| Patient | `/my/#<key>` | One visit, bill, prescription or consent text, after a code of 6 digits. Reception makes it with "Send a private link". It closes after 7 days or 5 wrong codes |
| Team | `/app#visit-12`, `#patient-3`, `#bill-INV-0201`, `#enquiry-7` | Opens that screen after signing in, if the person may see it |

## A real clinic

```
bun run build                          # makes ./dist/skinstudio, one file with the whole app inside
export DATABASE_URL=postgres://skin_app:...@localhost:5432/clinic
export DATABASE_OWNER_URL=postgres://skin_owner:...@localhost:5432/clinic
./dist/skinstudio tables               # makes the tables. Again after each update
unset DATABASE_OWNER_URL
DATA_DIR=/srv/clinic ./dist/skinstudio # backups go to DATA_DIR
```

The data is in PostgreSQL, with two logins: the owner makes the tables, and the app works with a login that can add to the record of who did what but never change it.

The first start prints a setup code. Open the address, enter the code and make the owner's login. The clinic starts empty, without prices. [docs/HOSTING.md](docs/HOSTING.md) says how to make the two logins, run it on a small server, and move it to another one. [docs/DATABASE.md](docs/DATABASE.md) explains the database.

## Work on it

| Command | What it does |
|---|---|
| `bun run start` | Builds the website and the screens, and starts the demo |
| `bun run site:dev` | The website alone, built again after every change |
| `bun run clinic` | The same with an empty clinic, for trying the first start |
| `DATABASE_URL=... bun run start` | The demo on a PostgreSQL that runs already. `DATABASE_OWNER_URL` names the owner's login |
| `bun run test` | All automated tests, the seven checks from the spec among them. They start a throwaway PostgreSQL, or use the server in `TEST_DATABASE_URL` |
| `bun run check` | Types, and whether everything compiles ahead of time |
| `bun run build` | One program for the computer you run it on |
| `bun run demo-page` | `dist/skinstudio-demo.html`: the whole app in one page, without a server |
| `bun run prototypes` | The three prototypes at http://localhost:4173 |

| Folder | What is in it |
|---|---|
| `src/core` | The clinic's rules. [`schema.sql`](src/core/schema.sql) holds the tables, [`access.ts`](src/core/access.ts) says who may do what, [`seed.ts`](src/core/seed.ts) makes the demo |
| `src/server` | Logins, sessions, live updates, backups. Only `store.ts`, `sql.ts`, `backup.ts` and `copy.ts` know which database it is |
| `src/web` | The screens |
| `src/content` | Everything the clinic says about itself: treatments, doctors, products, prices, hours |
| `src/site` | The website. [`shell.ts`](src/site/shell.ts) lists the pages, `client` holds its small scripts |
| `media` | How the pictures and films were made |
| `src/demo` | The same app inside one page, with a small SQLite in the browser |
| `test` | Tests through a real server. [`checks.test.ts`](test/checks.test.ts) holds the seven checks, [`sql.test.ts`](test/sql.test.ts) reads every query with PostgreSQL |
| `prototypes`, `docs/design/prototype` | The designs. [SYNC.md](docs/design/prototype/SYNC.md) keeps design and app in step |

See also [ASSUMPTIONS.md](ASSUMPTIONS.md), [KNOWN_GAPS.md](KNOWN_GAPS.md), [CHALLENGES.md](CHALLENGES.md), [docs/DATABASE.md](docs/DATABASE.md) and [docs/RULES.md](docs/RULES.md).
