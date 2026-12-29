# Known gaps

## Needed before real patients

| What | Who |
|---|---|
| Choose the server and the database. Turn on disk encryption there, because the app encrypts its backups but not the working file | Owner |
| Put the app behind HTTPS. Set a backup password, and keep a copy of the backups outside the server | Whoever runs the server |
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
- Moving to PostgreSQL is prepared, not done.
- A report by treatment counts bills, not what was paid.
- Text in the record cannot be removed, so a name stays there after personal data is removed.

## Checked

- 19 server tests through real logins: the seven checks from the spec, every read and step refused to every role without the right, consent, prescriptions, refunds, stock against its ledger, undo, sign-in limits, nightly backup, export and removal of one person's data.
- 11 tests of the website: every link and file, page weight, sample marks, forbidden words, the request form, private links with wrong codes, limits, and the server that hands it out.
- Every page of the website looked at in Chromium on phone and desktop width, in light and dark.
- Every module clicked through in Chromium at laptop, tablet and phone size, in light and dark, with full and reduced motion.
- The compiled program on Linux x64. The Arm version was built and started in an emulator, not on a real Arm server.
- With 10,000 patients, 60,000 bills and 1,000 photos, most pages answer within 0.2 seconds, a two-year report within 0.7 seconds, and the app needs at most 260 MB of memory. With the demo data it needs 40 to 80 MB.

## Not checked

- A real iPhone, iPad, Android phone or Mac.
- Screen readers.
- Real printers. The A5 and A4 pages were checked as PDF.
