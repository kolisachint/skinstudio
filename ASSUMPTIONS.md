# Assumptions

## About the request

- "Prototypes 3. Simple. Highly animated. Professional." I made three designs. Each one leads with one of the three words, and all three are animated and clickable.
- The full app waits until one design is chosen.
- Bun 1.5 with ahead-of-time compile replaces Vite, Node and Express. React and TypeScript stay.
- The viewer follows the Inkuno 6.3 prototype: desktop and iPhone, light and dark, named screens.

## About the demo

- The clock is fixed at 11:40 AM on 29-12-2026, so everyone sees the same busy morning.
- Three doctors, four rooms, four machines and 25 patients, all invented. Mobile numbers start with 00000.
- Prices, treatment lengths, doses and allergies are examples, not advice.
- The clinic opens 10 AM to 7 PM, closes on Sunday, and stops for lunch from 2:00 to 2:30 PM. The tenant doctor starts at 11 AM. Dr. Rohan is off on Thursday, and Dr. Meera on Monday and Wednesday.
- A room and a doctor hold one patient at a time.
- Undo works for check in, start, booking, moving, cancelling a visit, no-show and calls. The record keeps the step and the undo.
- Degrees and registration numbers are invented. The owner is shown as a homeopath and Dr. Rohan as a dermatologist, so that the limits on each can be seen.
- A prescription counts for 90 days when medicine is sold.
- A patient belongs either to the clinic or to the tenant doctor. A patient of both is for the full build.
- The tenant doctor bills their own patients.
- Owner, doctor, tenant doctor and reception can sign in. One shared file decides what each receives and may do. It runs in the browser here, so it is not real protection. The full build runs the same file on the server.
