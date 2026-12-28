# Known gaps

These are prototypes. Do not enter real patient data.

## Not built yet

Real logins, session timeout and server-side permissions, a saved database, treatment staff login, emergency access, photos, consent texts and signatures on screen, treatment settings, leads and WhatsApp messages, memberships, tenant referrals, expenses, reports and CSV export, refunds and package extensions, printing, backup and restore, GST on bills.

## Needed before real patients

- Choose where the app runs, and encrypt its data, photos and backups.
- Test a restore on another computer.
- Get GST rates and the invoice format from your CA.
- Settle the points in [docs/RULES.md](docs/RULES.md) with a lawyer, your medical council and your CA.
- Enter each doctor's real degree, registration number and list of treatments.
- Test permissions by calling the server directly.

## Checked

- Clinic rules by automated tests: part payment, sessions, first-expiry stock, double booking, what each person receives and may do, refusals when a rule is called directly, consent, doctor scope, medicine sales, undo, cancelled bills.
- Every main flow in all three designs in Chromium at laptop, tablet and phone sizes, plus dark theme with reduced motion at tablet size.
- All 14 screens in both frames and both themes by screenshot. Selected screens in WebKitGTK, the same engine family as Safari.
- The compiled Bun 1.5 file on Linux.

## Not checked

- A real iPhone, iPad or Mac.
- Screen readers.
- Prisma with Bun's compiler.
