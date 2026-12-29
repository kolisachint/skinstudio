# Assumptions

Where the spec left something open, this is what the app does.

## The build

- Bun 1.5 with ahead-of-time compile replaces Vite, Node, Express and Prisma. React and TypeScript stay.
- The data is in PostgreSQL, the owner's choice of 29-12-2026. The plan is PostgreSQL on the same server as the app. The demo in the browser keeps SQLite. Both share one `schema.sql` and one set of queries.
- The app adds new tables and columns by itself when its tables are made ready, and never changes or removes one that has data.
- The app calls no outside service. WhatsApp opens with the text filled in, and a person presses send.

## Who sees what

- The owner sees the time and the name of the tenant doctor's visits, not the notes. The owner can change this.
- A clinic doctor sees all clinic patients. Only the visit's own doctor or the owner finishes a visit. The owner can change this.
- Reception sees no allergies. When a product may not suit a patient, reception is told to ask the doctor. The owner can change this.
- Treatment staff see today's treatments only, with allergies and without phone numbers. They log the session. The doctor checks it and finishes.
- A patient belongs either to the clinic or to the tenant doctor. The tenant doctor bills their own patients.
- Expenses, reports and exports are for the owner only.

## The daily work

- Statuses follow from what people do: Check in, Start, Finish. Nobody picks a status from a list.
- A treatment starts only with a signed consent for that treatment. Under 18, the guardian signs.
- Finishing a visit does the paperwork. It uses a package session, or a membership, or makes a bill. It takes the usual consumables from stock, earliest expiry first. It adds calls after 7 and 30 days.
- A booking keeps one package session free. A package never goes below zero.
- Undo works for 10 minutes for booking, moving, check in, start, cancelling a visit, calls and enquiries. Money, records and stock are corrected with a new entry, never undone.
- A room, a doctor, a machine and a patient can each be in one place at a time.

## Money

- A bill made at the desk or by a visit gets the next number. Numbers have no gaps, and a cancelled bill keeps its own.
- Prices include GST. The owner can change this. **No GST rate is set**: the spec asked for 0%, but a silent 0% could be wrong, so each price says "Not set" until the owner enters the rate from the CA. The sum is the same as with 0%.
- Staff can give at most 5% off. The owner can change the limit.
- A refund lowers the bill by the same amount. Closing a package keeps the share of the used sessions and returns the rest of what was paid.
- An advance counts as collected on the day it comes in, not when it is used.
- In reports, a refund lowers the billed amount on the day of the bill, and the collected amount on the day of the refund.
- A membership month starts on the day of joining. A pause keeps the days that are left.

## Medicine

- A homeopath prescribes homeopathic medicines, and other doctors cannot. Each doctor's list of treatments is in Team.
- A prescription needs the doctor's degree and registration number. Without both, nothing can be finalised.
- A medicine sells only to a patient with a prescription for it from the last 90 days. The owner can change the days.

## Privacy and records

- The app writes down who opened a patient's file, once per person and day.
- The record only grows, also through a restore: lines written after the backup stay, and lines of another server's backup are added. Only the demo starts with an empty record each day.
- Before a restore, today's data is saved as a backup of its own.
- Personal data can be removed only when the last visit is older than the record years, 3 by default. Bills stay without the name. Lines in the record that name the person stay.
- Photos are made smaller on the device, and the place and camera data that phones hide in them are dropped.

## The demo

- Three doctors, four rooms, four machines, 25 patients and two weeks of visits, all invented. Mobile numbers start with 00000. Photos are drawings.
- Prices, treatment lengths, doses, allergies, degrees and consent texts are examples, not advice.
- The demo day is the latest Tuesday, when every doctor is in.

## The website

- It books nothing. Reception calls, answers questions and finds the time.
- A request goes to reception's list. The same mobile number twice changes the first request while it is new.
- A private link shows one thing and never the notes, the diagnosis, the mobile number or other visits. Only its print is stored, so nobody can read a link out of the database.
- A patient can confirm a visit, ask for another time, or say that they have a question about a consent text. They sign in the clinic, not at home.
- Reception can send links to visits, bills and consent texts. Prescriptions are sent by a doctor.
- A tenant doctor's patients get links only from the tenant doctor.
- The homeopathy page says that there is no good evidence that homeopathy works for any health condition. The clinic's doctor should read it.
