# Workflows: how work passes from one person to the next

The owner reviewed 29 scenarios on 29-12-2026 and said to build them as suggested. This page says how the app does it. The numbers are the numbers of that list.

## Three shared ideas

1. **A request** (`asks`): one person needs something from another. It waits on the other person's Today until it is answered. `raise()` in `src/core/asks.ts` makes one.
2. **A call** (`follows`): reception should phone a patient on a day. `call()` in `src/core/flow.ts` adds one, `uncall()` takes it away when the reason is gone.
3. **The desk**: a finished visit stays at the desk, paid or not, until reception taps Done. There reception prints the prescription, sells what was prescribed, takes the money and books what the doctor planned (`nexts`).

## Requests

| Kind | From | To | Made when | Answer |
|---|---|---|---|---|
| help | anyone | a person, a role or anyone free | Ask for help, on any screen | words |
| sale | reception | the clinic's doctors and the owner | a sale is stopped because of an allergy | yes or no. A yes opens this product for this patient once, today, up to the quantity that was asked. It ends when the allergies change |
| refund | reception | owner | Ask the owner, on a bill. A bill that nobody paid is a request to cancel | done by the owner on the bill, or no with words |
| order | treatment staff, reception | owner | Order this, on a stock item | yes means ordered. New stock closes it |
| reaction | the app, always urgent | the visit's doctor and the owner, a card for each | a session with "Other reaction". Corrected to another answer, the cards and the call go | words or seen. A call for the next day is added |
| question | the patient, through the private link | the visit's doctor | a question about the consent | words |
| problem | reception | the patient's last doctor | a call ends with "Has a problem" | words |
| refused | the doctor | reception | the patient does not agree to a treatment | seen |
| cash | reception | owner | counted cash differs from the app | words |

**Who sees a request:** the person who made it, and the person or role it is for. The owner has refunds, orders, the cash count, a reaction and the question about a sale. A doctor's own question or problem comes to the owner only when that doctor's login is switched off. The tenant doctor's patients stay with the tenant doctor and, for time and place, reception: nobody can send a question about them to the clinic's doctors or staff, and none about the clinic's patients to the tenant doctor.

**Who can end one:** the one who asked can take back a question, a sale, a refund or an order. A warning (reaction, problem, question of a patient, refusal, cash) stays until the person it is for has seen it. Each closing is in the record. If somebody was already on the way, the card stays with them as "No longer needed" until they have seen it. While one person is on the way, the others still see the card, but it no longer counts for them.

**When somebody leaves or changes jobs,** what waits for them goes to the others with that job, or to the owner.
**Never in a request that reception can see:** notes, allergies, diagnosis, the reason for a refusal, the text of a reaction. The app adds only the name, the time, the room and the bill. Reaction, question, and problem answers stay with doctors, the owner and the person who reported it. The server leaves out what a role may not read.

## What the doctor plans, and the calls

- A plan is on the call list from the moment it is written: two days before its date, or the next open day. Booking or dropping it takes the call away. Nobody has to send the patient home for that.
- A booking of the same treatment takes the open plan, also when nobody chose it, and also after a visit that was cancelled or missed.
- A plan of several sessions goes on: after each finished one, the sessions that are left are the next plan. A date typed at the end of a session moves the open plan.
- A treatment planned after a prescription does not replace the follow-up on that prescription. The follow-up stays as a call.
- A new package also covers the visits that are booked already.
- "Free at about" counts the visit that runs, the people who wait with an earlier time, people booked before, breaks and leave. Reception hears the same time that the card shows.
- A finished visit of an earlier day that nobody sent home stays on the desk's list of unfinished visits.

## The owner's six choices

A. Reception prints the finished prescription, without diagnosis, notes or allergies. B. Late: call after 15 minutes, offer a new time after 30. C. A treatment may follow on the day of the first consultation, if the doctor says so and the patient has signed. D. A website request books nothing until reception confirms it. E. Reception calls after a treatment, a problem goes to the doctor. F. No fee for not coming.
