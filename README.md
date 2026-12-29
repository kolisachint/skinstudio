# The Skin Studio

Clinic management for The Skin Studio, Pune: patients, diary, visits, prescriptions, packages, bills, stock, enquiries, reports and backup, for five roles. The screens follow the Animated design the owner chose, [`skinstudio-v1.html`](docs/design/prototype/skinstudio-v1.html).

All people, numbers and prices in the demo are invented. **Do not enter real patient data yet.** [KNOWN_GAPS.md](KNOWN_GAPS.md) lists what is needed first.

## Start the demo

You need [Bun](https://bun.com). The project brings its own copy of Bun 1.5.

```
bun install
bun run start
```

Open http://localhost:4180. A tablet or phone on the same network can open the same address with the computer's name in place of `localhost`. What one person does shows on every other screen at once.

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

## A real clinic

```
bun run build          # makes ./dist/skinstudio, one file with everything inside
DATA_DIR=/srv/clinic ./dist/skinstudio
```

The first start prints a setup code. Open the address, enter the code and make the owner's login. The clinic starts empty, without prices. [docs/HOSTING.md](docs/HOSTING.md) says how to run it on a small server, and how to move it to another one.

## Work on it

| Command | What it does |
|---|---|
| `bun run start` | Builds the screens and starts the demo |
| `bun run clinic` | The same with a real, empty clinic in `./data` |
| `bun run test` | All automated tests, the seven checks from the spec among them |
| `bun run check` | Types, and whether everything compiles ahead of time |
| `bun run build` | One program for the computer you run it on |
| `bun run demo-page` | `dist/skinstudio-demo.html`: the whole app in one page, without a server |
| `bun run prototypes` | The three prototypes at http://localhost:4173 |

| Folder | What is in it |
|---|---|
| `src/core` | The clinic's rules. [`schema.sql`](src/core/schema.sql) is the database, [`access.ts`](src/core/access.ts) says who may do what, [`seed.ts`](src/core/seed.ts) makes the demo |
| `src/server` | Logins, sessions, live updates, backups. [`store.ts`](src/server/store.ts) is the only file that knows which database it is |
| `src/web` | The screens |
| `src/demo` | The same app inside one page |
| `test` | Tests through a real server. [`checks.test.ts`](test/checks.test.ts) holds the seven checks |
| `prototypes`, `docs/design/prototype` | The designs. [SYNC.md](docs/design/prototype/SYNC.md) keeps design and app in step |

See also [ASSUMPTIONS.md](ASSUMPTIONS.md), [KNOWN_GAPS.md](KNOWN_GAPS.md), [CHALLENGES.md](CHALLENGES.md) and [docs/RULES.md](docs/RULES.md).
