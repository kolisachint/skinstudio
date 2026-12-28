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
- The clinic opens 10 AM to 7 PM, closes on Sunday, and stops for lunch from 2:00 to 2:30 PM. The tenant doctor starts at 4 PM.
- A room and a doctor hold one patient at a time.
- Undo takes back the last step for a few seconds. In the full build, undoing a payment or a final prescription will leave a record.
- Owner, Doctor and Reception views are shown. They hide screens only. Real access control belongs on the server in the full build.
