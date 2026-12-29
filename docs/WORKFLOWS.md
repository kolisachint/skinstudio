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
| sale | reception | the clinic's doctors and the owner | a sale is stopped because of an allergy | yes or no. A yes opens this product for this patient once, today |
| refund | reception | owner | Ask the owner, on a bill | done by the owner on the bill, or no with words |
| order | treatment staff, reception | owner | Order this, on a stock item | yes means ordered. New stock closes it |
| reaction | the app | the visit's doctor and the owner | a session with "Other reaction" | words. A call for the next day is added |
| question | the patient, through the private link | the visit's doctor | a question about the consent | words |
| problem | reception | the patient's last doctor | a call ends with "Has a problem" | words |
| refused | the doctor | reception | the patient does not agree to a treatment | seen |
| cash | reception | owner | counted cash differs from the app | words |

**Who sees a request:** the person who made it, the person or role it is for, and the owner for every kind except help between others and anything about a tenant doctor's patients. The tenant doctor's patients stay with the tenant doctor and, for time and place, reception.
**Never in a request that reception can see:** notes, allergies, diagnosis, the reason for a refusal, the text of a reaction. The app adds only the name, the time, the room and the bill. Reaction, question, and problem answers stay with doctors, the owner and the person who reported it. The server leaves out what a role may not read.

## The owner's six choices

A. Reception prints the finished prescription, without diagnosis, notes or allergies. B. Late: call after 15 minutes, offer a new time after 30. C. A treatment may follow on the day of the first consultation, if the doctor says so and the patient has signed. D. A website request books nothing until reception confirms it. E. Reception calls after a treatment, a problem goes to the doctor. F. No fee for not coming.
