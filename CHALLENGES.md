# Challenges to the spec

Each point names what the spec asks and what I suggest in its place. The last line of each point says what the app does now. A point marked as the owner's decision is a switch or a choice, not a change for good.

## 1. GST at 0% by default is a risk

- Spec: GST starts at 0% on every item.
- Instead: Start with no rate at all. A bill cannot be made final until your CA has set the rate for each item. The GST exemption for healthcare leaves out most cosmetic and plastic surgery, and a Kerala ruling reported in the press repeats that for cosmetic or aesthetic procedures, so 0% may be wrong for lasers, HIFU and Hydrafacial.
- Status: In the app, a little softer. No rate is set at the start, and each price says so. Bills can still be made, and count as 0% until the rate is there.

## 2. One laptop cannot serve a tablet and a phone

- Spec: It runs locally, with a database in one file.
- Instead: Decide now where it lives: one small computer in the clinic that is always on, or a hosted server. Staff devices then open it in a browser. This changes logins, backup and photos, so it should not wait.
- Status: Decided: hosted. The app is built for one small server. The owner still chooses which one.

## 3. A one-click backup gets forgotten

- Spec: The owner clicks to back up.
- Instead: Back up by itself every night, encrypted, to a place outside the clinic. Keep the button for extra copies. Show the date of the last good restore on the owner's home screen.
- Status: Mostly in the app. An encrypted backup runs every night and is opened once to test it. Sending the copy outside the server is still to be set up on the server.

## 4. Never deleting may clash with the privacy law

- Spec: Patients are never hard deleted.
- Instead: Keep deactivate for daily work. Add one owner-only action that erases personal details on request, and keeps the bill number and amount. India's data protection rules bring in the right to erasure in May 2027. Ask a lawyer how long medical records must stay.
- Status: In the app. The owner can export one person's data, and can remove it once the record years have passed.

## 5. Choosing from seven statuses slows people down

- Spec: Staff set one of seven statuses by hand.
- Instead: Each visit has one button with the only sensible next step: Check in, Start, Finish. No-show and cancel sit apart. All statuses are still stored.
- Status: In the app.

## 6. Staff should not type a bill after a session

- Spec: Treatment record, package, stock and invoice are four modules.
- Instead: Finish does the four jobs at once: takes one session off the package or makes the bill, uses up the consumables, and adds the 7 and 30 day follow-ups. The doctor first says how the skin reacted, because software must not write that.
- Status: In the app.

## 7. Refusing a double booking is too late

- Spec: Prevent double booking.
- Instead: Show only times that work, or say who is in the way and offer the nearest free times.
- Status: In the app.

## 8. Too many confirmations train people to click Yes

- Spec: Confirm before irreversible actions.
- Instead: Give everyday steps, like check in, an Undo for a few seconds. Payments, final prescriptions and finished visits have no Undo, because the record must stay. Cancelling a bill always asks for a reason.
- Status: In the app. Undo stays open for 10 minutes.

## 9. Fourteen modules in one go is slow to trust

- Spec: Phase 1 holds every module.
- Instead: Put the daily six in use first: patients, diary, visits, prescriptions, billing and stock. Add leads and consents next, then memberships, referrals, payouts and reports. Nothing is dropped.
- Status: Your decision. All modules are built, so the clinic can still start with the daily six.

## 10. Some modules are the same thing twice

- Spec: Memberships and tenant referrals stand alone.
- Instead: Treat a membership as a package that renews each month, and a tenant referral as a lead with an offer. Staff learn two things in place of four.
- Status: Partly. Memberships and packages share one page, and enquiries come from the tenant doctor too. The data stays apart, as the spec asks.

## 11. Referral offers and samples may break the advertising rules

- Spec: Record the offer claimed and the sample given for each tenant referral.
- Instead: Record only who sent the patient. The medical commission's guidelines of October 2026 bar discounts, free procedures and referral benefits.
- Status: Your decision. A switch in More, Settings, off at the start.

## 12. One doctor login for all doctors hides who did what

- Spec: Provide one demo login per role.
- Instead: Give each person a login. The record, the prescription and the undo all follow the person.
- Status: In the app.

## 13. Bun 1.5 AOT: right choice, with a way back

- Spec: You asked for Bun 1.5 AOT. The spec says Vite, Node, Express and Prisma.
- Instead: I followed you. Bun calls this compiler experimental, so the normal Bun build stays one flag away. It compiles the server only, so screens do not get faster. Bun's own SQLite worked in a small compiled test, so I suggest it in place of Prisma, which I have not tested.
- Status: In the app. The server runs ahead-of-time compiled on Linux x64 and Arm. PostgreSQL holds the data, through Bun's own connection, without Prisma. The demo in the browser uses SQLite.

## What I read

- GST exemption and cosmetic surgery: https://cleartax.in/s/gst-doctors-medical-fees (dated January 2024)
- Kerala advance ruling on skin treatment, as reported: https://www.livelaw.in/amp/tax-cases/dermatological-treatments-for-psoriasis-and-skin-disorders-exempt-from-gst-kerala-aar-clarifies-517994
- Data protection rules and dates: https://www.legal500.com/firms/237811-saga-legal/c-india/news-and-developments/the-privacy-timer-starts-now-analysing-the-dpdp-rules-and-its-18-month-countdown
- Bun 1.5 and its compiler: https://bun.com/1.5

This is not tax or legal advice. Confirm the GST points with your CA and the privacy points with a lawyer.
