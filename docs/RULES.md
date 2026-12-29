# Who sees what, and the rules behind it

Checked on 28 and 29-12-2026. This is a product check, not legal advice. Most sources are news reports, guides or summaries of the official text, so confirm each point with the person named before real patients are entered.

## Who sees what

A hidden part is left out of what the screen receives, not just covered.

| | Owner | Doctor | Tenant doctor | Reception | Treatment staff |
|---|---|---|---|---|---|
| Diary | All | Clinic doctors | Own only | All | Today's treatments |
| Patients | All | Clinic patients | Own only | All, contact details only | Today's treatment patients, no phone numbers |
| Notes, allergies, prescriptions | Clinic patients | Clinic patients | Own only | Prints a finished prescription: medicines, advice and next date, no diagnosis or notes. No notes, no allergies | Allergies, whether a first visit was asked about them, and session records with their note |
| Start and finish | Any clinic visit | Own visits | Own visits | No | Start and log the session. The doctor finishes |
| Prescribe | Yes, homeopathy too | Creams and products | Creams and products | No | No |
| Bills and payments | Yes | No | No | Yes | No |
| Cancel a bill | Yes, with a reason | No | No | No | No |
| Stock | All, and write off | No | No | Sell, and ask for an order. No supplies of the treatment room, and not what is in an item | See, receive, and ask for an order. No purchase prices |
| Package prices | Yes | No, only the sessions | No | Yes | No, only the sessions |
| Who did what | Yes. For a tenant doctor's patients without the words, unless the owner may read those notes | No | No | No | No |

- **Treatment staff read the note of a session on purpose.** They run the machine, and the settings and the note of the last session belong together. The visit notes, the diagnosis and the reason for a refusal stay closed to them.
- **Reception never gets the reason.** A treatment or a sale that an allergy stops says only "Ask the doctor". Whoever may read the record is stopped from naming an allergy or a diagnosis where reception reads: questions, answers, calls, the reason for a cancelled visit.
- **A treatment that uses something the patient does not tolerate** says so before it, and it can be written down and finished only after somebody ticked that they checked. The record keeps that.
- **The record is written by the server:** each person who opens a file once a day, and each prescription that reception prints.

The server decides all of this. [`src/core/access.ts`](../src/core/access.ts) holds the list, and a test tries every read and every step as every role.


## Decisions for the owner

The first two, reception, packages and offers are switches in More, Settings. Treatments are set for each doctor in More, Team.

| Question | At the start | Why |
|---|---|---|
| May a clinic doctor finish another clinic doctor's visit? | No, read only. The owner can, in their own name. | The record then shows who treated the patient. |
| May the owner read the tenant doctor's notes? | No. The owner sees the time and the name. | The tenant runs a separate practice, and the patients trusted that doctor. |
| May reception see allergies? | No. Reception is told to ask the doctor. | Your spec says reception gets no clinical notes. The sale is still stopped. |
| Which treatments may each doctor do? | A made-up list. Send me the real degrees and registrations. | This list decides who can be booked, and who can prescribe what. |
| Keep prepaid packages? | Only for skin treatments. | The homeopathy commission named prepaid packages in January 2026. |
| Keep tenant referral offers and samples? | Left out. | The advertising rules of October 2026 bar offers and referral benefits. |

## Rules

### 1. Homeopaths and modern medicine

- Status: Changing now. The Bombay High Court struck down the 2014 Maharashtra law on 21-12-2026. That judgment is on hold until 31-01-2027, so the State can go to the Supreme Court.
- In the prototype: Each doctor has a list of what they may do. A homeopath prescribes only homeopathic medicines, and other doctors cannot prescribe those.
- In the app: Built. Homeopathy or modern medicine, and the list of treatments, are set for each doctor in Team. Each change is in the record.
- Confirm with: Medical council or lawyer
- Read: [LiveLaw, the judgment](https://www.livelaw.in/high-court/bombay-high-court/bombay-high-court-strikes-down-maharashtra-law-allowing-homoeopaths-to-practise-allopathy-after-one-year-certificate-course-563563), [Free Press Journal, the hold](https://www.freepressjournal.in/mumbai/bombay-hc-strikes-down-maharashtra-law-allowing-homeopaths-to-practise-allopathy-after-ccmp-judgment-stayed-until-january-31)

### 2. Who may do lasers, peels and PRP

- Status: Partly confirmed. The Health Ministry's minimum standards say a dermatologist or plastic surgeon runs a cosmetology clinic, and a trained assistant may run a laser only under their direct supervision. Press reports of August 2026 call them binding. I could not confirm that they bind clinics in Maharashtra.
- In the prototype: In the demo, only the dermatologist can be booked for lasers, HIFU, Hydrafacial and PRP. The booking screen does not offer anyone else.
- In the app: Built. Each doctor's list is in Team, with invented entries until the real ones are known. Treatment staff log a session, and the named doctor finishes the visit.
- Confirm with: Medical council or lawyer
- Read: [Health Ministry, cosmetology minimum standards](https://clinicalestablishments.mohfw.gov.in/sites/default/files/2025-12/14.%20Cosmetology%20Minimum%20standards.pdf), [Arogya Compliance, 18-08-2026](https://www.arogyacompliance.com/news/government-tightens-standards-for-india-s-cosmetology-sector), [Medical Dialogues, NMC guidance on training](https://medicaldialogues.in/news/health/nmc-guidelines-on-aesthetic-surgery-hair-transplant-procedures-ensure-patient-safety-health-ministry-on-dedicated-framework-175993)

### 3. Consent before a treatment

- Status: The same ministry standards ask for recorded, informed consent before any procedure.
- In the prototype: Start stays closed until the doctor records a signed consent. Under 18, the guardian signs.
- In the app: Built. Each text has a version, the patient signs on the screen, and photos for care, photos in promotion and offers have consents of their own.
- Confirm with: Lawyer, for the wording
- Read: [Health Ministry, cosmetology minimum standards](https://clinicalestablishments.mohfw.gov.in/sites/default/files/2025-12/14.%20Cosmetology%20Minimum%20standards.pdf)

### 4. Registration number, copies and keeping records

- Status: In force. Homeopathy ethics rules of 2022 and the medical ethics rules of 2002. The 2023 medical rules are on hold.
- In the prototype: A prescription carries the name, degree and registration number of the person who signed in. It locks when final.
- In the app: Built, apart from certificates, which the app does not make. The number is on prescriptions and bills, one person's file can be exported, and records stay at least three years.
- Confirm with: Medical council
- Read: [Homeopathy commission, ethics rules 2022](https://nch.org.in/upload/professional_conduct_etiquette_and_code_of_ethics_compressed.pdf), [Guide to the 2002 rules, October 2026](https://www.vitels.in/blog/nmc-professional-conduct-regulations-clinic-guide)

### 5. Selling medicine at the desk

- Status: In force. Under Schedule K of the Drugs Rules, a doctor may supply medicine to their own patients without a sale licence, but may not keep an open shop or sell across the counter.
- In the prototype: A medicine can be sold only to a patient with a prescription for it from the last 90 days. The 90 days are my choice. Creams and sunscreen stay open.
- In the app: Built. Each batch keeps its number, supplier, cost and date.
- Confirm with: Drugs inspector (FDA) or lawyer
- Read: [Schedule K text](https://pashudhanpraharee.com/wp-content/uploads/2023/05/SCHEDULE-K.pdf)

### 6. Prepaid packages

- Status: Unclear for this clinic. A homeopathy commission circular of 29-01-2026 lists selling prepaid packages for long-term treatment as malpractice.
- In the prototype: Packages exist only for skin treatments, never for homeopathy.
- In the app: Built. A homeopathy service cannot become a package unless the owner switches that on.
- Confirm with: Homeopathy council
- Read: [Homeopathy commission circular, 29-01-2026](https://nch.org.in/upload/NCH(BERH)%20Circular%2029.01.2026.pdf)

### 7. Offers, referral rewards and before-and-after photos

- Status: In force since 06-10-2026 for modern-medicine doctors: no discounts, free procedures, referral benefits, testimonials or before-and-after pictures in promotion. The homeopathy circular also names testimonials and before-and-after photos.
- In the prototype: No offers or rewards are shown. Agreement to messages is a separate, optional tick that starts empty.
- In the app: Built. Rewards, samples and offers are hidden unless the owner switches them on.
- Confirm with: Medical council
- Read: [Summary of the October 2026 advertising guidelines](https://treatoapp.com/for-doctors/nmc-social-media-rules), [Homeopathy commission circular, 29-01-2026](https://nch.org.in/upload/NCH(BERH)%20Circular%2029.01.2026.pdf)

**The public website.** The same rules cover websites. Read on 29-12-2026 as a published summary of the notice of 06-10-2026, not as legal advice. A lawyer should read the finished pages.

| The rules say | On the website |
|---|---|
| A clinic may show plain facts: name, place, equipment, services and charges | Prices, rooms, machines and treatments are shown without praise |
| A list of doctors with name, degree, registration and hours is information | The doctors page has exactly this. Drawings stand in for photos |
| No reviews or patient stories, even with consent | There are none. The safety page says why |
| No before-and-after pictures and no success rates of the clinic | Films show how a treatment works. Numbers come from published studies, name their source, and say that they are not the clinic's |
| No offers, discounts, free sessions or prepaid deals | None. The website shows the price of one session only |
| No promises, no "best" | A test in `test/site.test.ts` looks for such words |
| Pictures made with AI must say so, and may not show patients or results | Every page says "Computer-made". No picture shows a person's skin before or after |
| Doctors may not recommend a product | Products say what is in them, how to use them and who should be careful |

Asking for a visit online is not named in the summary. The form books nothing and asks nothing about health.

- Read: [Notice of 06-10-2026, as published by Medical Dialogues](https://medicaldialogues.in/pdf_upload/2026/10/07/nmc-guidelines-on-ethical-advertising-and-public-communication-478642.pdf)

### 8. Patient privacy (DPDP Act and Rules)

- Status: Rules notified in November 2025. The main duties start on 13-05-2027. Until then the 2011 rules already treat medical records as sensitive.
- In the prototype: Each person gets only what the job needs. New patients get a privacy notice. Opening a file is recorded by name.
- In the app: Built: the record of who opened a file, export, correction and removal. The record is never emptied or changed, and so it keeps names on purpose, also after a person's data is removed: it must show later who did what with whose file. The name goes everywhere else, also from the stock list and the lists of patients that the tenant doctor sent. Not built: a plan for a data leak, which is for the clinic to write.
- Confirm with: Lawyer
- Read: [Government summary, November 2025](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf), [Rule 7, data leaks](https://www.dpdpa.com/dpdparules/rule7.html), [Guide for clinics](https://dpdprules.org/blog/dpdp-act-for-hospitals-and-health-apps)

### 9. Maharashtra Clinical Establishments Bill 2026

- Status: Not in force. Both Houses passed it on 16 and 17-12-2026. It still needs the Governor's assent and a start date. Single-doctor clinics are covered.
- In the prototype: Nothing yet.
- In the app: Partly. Bills are itemised and a patient's file can be exported. The rate list in three languages is not built.
- Confirm with: Lawyer
- Read: [Doctor Lawyer, clinics and the Bill](https://www.doctorlawyer.in/articles/maharashtra-clinical-establishments-bill-opd-clinic-registration), [GoClinicBox, status on 20-12-2026](https://goclinicbox.com/rules/maharashtra-clinical-establishments-act-2026)

### 10. Doctor QR code outside the clinic

- Status: Announced on 14-12-2026. I found no order yet, and no word on homeopaths.
- In the prototype: Nothing yet.
- In the app: Not built.
- Confirm with: Maharashtra Medical Council
- Read: [Medical Dialogues, 14-12-2026](https://medicaldialogues.in/news/health/doctors/maharashtra-to-introduce-qr-based-doctor-verification-system-under-know-your-doctor-initiative-185302)

### 11. GST on skin treatments

- Status: Depends on the treatment. The healthcare exemption leaves out most cosmetic surgery. A Kerala ruling kept medical skin care exempt and set cosmetic work apart.
- In the prototype: Bills show no GST.
- In the app: Built. No rate at the start, one rate for each price, and a list of prices without one.
- Confirm with: CA
- Read: [ClearTax](https://cleartax.in/s/gst-doctors-medical-fees), [Taxscan, January 2026](https://www.taxscan.in/top-stories/gst-not-applicable-on-clinical-treatments-for-psoriasis-and-other-dermatological-disorders-aar-1441727)

### 12. Medical waste

- Status: In force. Clinics without beds also need an authorisation from the pollution board, a daily register and a yearly report. The page I read was from the Odisha board, on the central rules of 2016.
- In the prototype: Nothing yet. PRP kits and razors are already counted as they are used.
- In the app: Not built. Waste costs can be entered as an expense.
- Confirm with: Maharashtra Pollution Control Board
- Read: [Duties under the 2016 rules](https://ospcboard.odisha.gov.in/wp-content/uploads/2017/01/Duties-of-the-occupier.pdf), [CPCB, the rules](https://cpcb.nic.in/rules-3/)

## How other systems do it

| System | What it does | Here |
|---|---|---|
| [OpenEMR](https://www.open-emr.org/wiki/index.php/Access_Controls_Listing) | Separates rights on my own visits from rights on any visit. | A doctor finishes only their own visits. |
| [OpenEMR](https://www.open-emr.org/wiki/index.php/Admin_Globals_4.2.0_E-Sign) | Locks a visit form once it is signed. | A finished visit and a final prescription do not open again. |
| [OpenEMR](https://www.open-emr.org/wiki/index.php/6._Emergency_Access_Procedure) | Has an emergency login. Everything done with it is recorded. | Not built yet. |
| [Bahmni](https://bahmni.atlassian.net/wiki/spaces/BAH/pages/2241462320) | Records who viewed, entered or changed patient data. Only an administrator sees that list. | Opening a file is recorded. Only the owner sees the list. |
| [Practo Ray](https://help.practo.com/practo-ray/settings/an-overview-of-access-control/) | Gives a doctor their own visits, and gives front desk staff no right to edit payments. | Reception takes payments but cannot cancel a bill. |
| [India's record standards of 2013](https://clinicalestablishments.mohfw.gov.in/sites/default/files/2021-12/107.pdf) | Saved records are never overwritten. A change makes a new version, and every view and change is logged. | Undo adds a line to the record and removes none. |
