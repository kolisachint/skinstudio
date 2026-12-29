# Known gaps

## Needed before real patients

| What | Who |
|---|---|
| Choose the server. PostgreSQL is planned on the same one. Turn on disk encryption there, because the app encrypts its backups but not the working data | Owner |
| Put the app behind HTTPS. Set a backup password, and keep a copy of the backups outside the server | Whoever runs the server |
| Make the two database logins with passwords of their own, and keep the owner's out of the app's reach. [docs/HOSTING.md](docs/HOSTING.md) shows how | Whoever runs the server |
| Test a restore on another server with the real backup password | Whoever runs the server |
| Enter each doctor's real degree, registration number and list of treatments | Owner |
| Set the GST rate of every price, and confirm the bill format | CA |
| Check every consent text and the privacy notice | Lawyer |
| Settle the six decisions in More, Settings: another doctor's visit, the tenant's notes, allergies at reception, packages, referral offers, and who may do which treatment | Owner, with the medical council where needed |
| Have someone outside the project test the security | Owner |
| Sign a data agreement with the hosting company, and write down who does what after a data leak | Owner, lawyer |

## Needed before the website is public

| What | Who |
|---|---|
| Send the real facts and photos in [docs/CLINIC_LIST.md](docs/CLINIC_LIST.md) | Clinic |
| Read every medical text in `src/content/treatments.ts` | A doctor of the clinic |
| Check the website against the advertising rules, and the privacy page | Lawyer |
| Choose the web address, and put the server behind HTTPS. The form, the private links and the sign-in need the server. The prototype keeps everything in the browser | Owner |
| Choose how a patient gets the code of a private link. Today reception says it at the desk or on the phone. Sending it by SMS needs a paid and registered sender | Owner |
| Decide how long a request from the website is kept. Nothing deletes it by itself yet | Owner, lawyer |

## Not built

- The website: sending links by WhatsApp or SMS without a person, online payment, choosing a free time slot, Hindi and Marathi.
- A consent without a finger, a pen or a mouse. The patient has to draw the signature on the screen. Somebody who can use only a keyboard cannot sign there, and the app has no place yet for a signature on paper.
- Two-step sign-in, and a way for owners to reset their own lost password. Another owner can reset it.
- Emergency access to the tenant doctor's notes.
- A price list in three languages, a daily medical waste register and a place for each doctor's QR code. The rules in [docs/RULES.md](docs/RULES.md) may ask for them later.
- Automatic copies of the backup to another place.
- A separate GST invoice series, HSN and SAC codes, and invoice numbers that start again each financial year. Ask the CA whether they are needed.
- Work without a connection. The screens say so when the server does not answer, and nothing is saved then.
- Hindi and Marathi. The interface is in English, as asked.

## Limits

- The one-page demo (`bun run demo-page`) keeps its data only until a reload, and cannot print or save files when another page shows it. It says so when you try. Its rules run in the browser, so only the server version is real protection.
- One server and one clinic. Changes are written one after another, which is enough for a clinic of this size.
- PostgreSQL must be 16 or newer. The app asks at the start and says so.
- A column that has data is never changed by the app itself. [docs/DATABASE.md](docs/DATABASE.md) says how to do it by hand.
- While a backup is restored, everybody waits: about 20 seconds with the large clinic below, a moment with a small one.
- A report by treatment counts bills, not what was paid.
- Text in the record cannot be removed, so a name stays there after personal data is removed. This is on purpose, see [docs/RULES.md](docs/RULES.md).
- The cash that should be in the drawer is one day's cash from patients and tenant rent, less what the owner entered as paid in cash that day. The coins that stay in the drawer overnight are not known to the app.
- Whoever types a name into a free text, for example a question without a patient attached, has to remove it by hand.
- "Free at about" is an estimate. It does not know how long a visit really takes.

## Checked

- 19 server tests on PostgreSQL through real logins: the seven checks from the spec, every read and step refused to every role without the right, consent, prescriptions, refunds, stock against its ledger, undo, sign-in limits, nightly backup, export and removal of one person's data.
- 68 tests of the hand-overs between people: requests, sales, refunds, orders, the cash count, calls, plans, the desk, and each fault that three independent walk-throughs found.
- 11 tests of the website: every link and file, page weight, sample marks, forbidden words, the request form, private links with wrong codes, limits, and the server that hands it out.
- 19 tests of the database: every query, every read and step as every role, the same answers from the browser's SQLite and PostgreSQL to every read, the record against change by the app and by the owner, two servers that book, bill and finish at the same moment, a backup compared table by table, damaged backups, a move to another server, later columns, lost connections, and the move from the older app's SQLite file.
- Every page of the website looked at in Chromium on phone and desktop width, in light and dark.
- Every module clicked through in Chromium at laptop, tablet and phone size, in light and dark, with full and reduced motion.
- The compiled program on Linux x64. The Arm version was built and started in an emulator, not on a real Arm server.
- On PostgreSQL with 10,000 patients, 60,000 bills and 1,000 photos of 0.3 MB: most pages answer within 0.05 seconds, the start page, the list of patients and Money within 0.35, a two-year report within 1.5. A backup of 320 MB takes 5 seconds. The app used 120 MB of memory then, and PostgreSQL 200 MB.

## Not checked

- A real iPhone, iPad, Android phone or Mac.
- PostgreSQL on a real server, on a Mac and on Arm, and any version other than 16. The steps in docs/HOSTING.md for making the logins and the tables were run on this computer only. The service files were not.
- Screen readers.
- Real printers. The A5 and A4 pages were checked as PDF.
