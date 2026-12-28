# Who sees what, and the rules behind it

Checked on 28 and 29-12-2026. This is a product check, not legal advice. Most sources are news reports, guides or summaries of the official text, so confirm each point with the person named before real patients are entered.

## Who sees what

A hidden part is left out of what the screen receives, not just covered.

| | Owner | Doctor | Tenant doctor | Reception |
|---|---|---|---|---|
| Diary | All | Clinic doctors | Own only | All |
| Patients | All | Clinic patients | Own only | All, contact details only |
| Notes, allergies, prescriptions | Clinic patients | Clinic patients | Own only | None |
| Start and finish | Any clinic visit | Own visits | Own visits | No |
| Prescribe | Yes, homeopathy too | Creams and products | Creams and products | No |
| Bills and payments | Yes | No | No | Yes |
| Cancel a bill | Yes, with a reason | No | No | No |
| Stock | All, and write off | No | No | Sell only |
| Who did what | Yes | No | No | No |

Treatment staff get their own login in the full build.

## Decisions for the owner

| Question | In the prototype | Why |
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
- In the full build: Keep that list in settings with dates, so the owner can change it when the law changes.
- Confirm with: Medical council or lawyer
- Read: [LiveLaw, the judgment](https://www.livelaw.in/high-court/bombay-high-court/bombay-high-court-strikes-down-maharashtra-law-allowing-homoeopaths-to-practise-allopathy-after-one-year-certificate-course-563563), [Free Press Journal, the hold](https://www.freepressjournal.in/mumbai/bombay-hc-strikes-down-maharashtra-law-allowing-homeopaths-to-practise-allopathy-after-ccmp-judgment-stayed-until-january-31)

### 2. Who may do lasers, peels and PRP

- Status: Partly confirmed. The Health Ministry's minimum standards say a dermatologist or plastic surgeon runs a cosmetology clinic, and a trained assistant may run a laser only under their direct supervision. Press reports of August 2026 call them binding. I could not confirm that they bind clinics in Maharashtra.
- In the prototype: In the demo, only the dermatologist can be booked for lasers, HIFU, Hydrafacial and PRP. The booking screen does not offer anyone else.
- In the full build: Set each doctor's list from their real registration. Treatment staff log a session only under a named doctor.
- Confirm with: Medical council or lawyer
- Read: [Health Ministry, cosmetology minimum standards](https://clinicalestablishments.mohfw.gov.in/sites/default/files/2025-12/14.%20Cosmetology%20Minimum%20standards.pdf), [Arogya Compliance, 18-08-2026](https://www.arogyacompliance.com/news/government-tightens-standards-for-india-s-cosmetology-sector), [Medical Dialogues, NMC guidance on training](https://medicaldialogues.in/news/health/nmc-guidelines-on-aesthetic-surgery-hair-transplant-procedures-ensure-patient-safety-health-ministry-on-dedicated-framework-175993)

### 3. Consent before a treatment

- Status: The same ministry standards ask for recorded, informed consent before any procedure.
- In the prototype: Start stays closed until the doctor records a signed consent. Under 18, the guardian signs.
- In the full build: Consent texts with versions, a signature on the screen, and separate consents for photos and marketing.
- Confirm with: Lawyer, for the wording
- Read: [Health Ministry, cosmetology minimum standards](https://clinicalestablishments.mohfw.gov.in/sites/default/files/2025-12/14.%20Cosmetology%20Minimum%20standards.pdf)

### 4. Registration number, copies and keeping records

- Status: In force. Homeopathy ethics rules of 2022 and the medical ethics rules of 2002. The 2023 medical rules are on hold.
- In the prototype: A prescription carries the name, degree and registration number of the person who signed in. It locks when final.
- In the full build: Print the number on prescriptions, certificates and receipts. Export a patient's file within 72 hours of a request. Keep records at least three years; ask a lawyer about longer.
- Confirm with: Medical council
- Read: [Homeopathy commission, ethics rules 2022](https://nch.org.in/upload/professional_conduct_etiquette_and_code_of_ethics_compressed.pdf), [Guide to the 2002 rules, October 2026](https://www.vitels.in/blog/nmc-professional-conduct-regulations-clinic-guide)

### 5. Selling medicine at the desk

- Status: In force. Under Schedule K of the Drugs Rules, a doctor may supply medicine to their own patients without a sale licence, but may not keep an open shop or sell across the counter.
- In the prototype: A medicine can be sold only to a patient with a prescription for it from the last 90 days. The 90 days are my choice. Creams and sunscreen stay open.
- In the full build: Keep supplier bills with batch numbers for inspection.
- Confirm with: Drugs inspector (FDA) or lawyer
- Read: [Schedule K text](https://pashudhanpraharee.com/wp-content/uploads/2023/05/SCHEDULE-K.pdf)

### 6. Prepaid packages

- Status: Unclear for this clinic. A homeopathy commission circular of 29-01-2026 lists selling prepaid packages for long-term treatment as malpractice.
- In the prototype: Packages exist only for skin treatments, never for homeopathy.
- In the full build: Block homeopathy items in the package list. Decide on packages before that part is built.
- Confirm with: Homeopathy council
- Read: [Homeopathy commission circular, 29-01-2026](https://nch.org.in/upload/NCH(BERH)%20Circular%2029.01.2026.pdf)

### 7. Offers, referral rewards and before-and-after photos

- Status: In force since 06-10-2026 for modern-medicine doctors: no discounts, free procedures, referral benefits, testimonials or before-and-after pictures in promotion. The homeopathy circular also names testimonials and before-and-after photos.
- In the prototype: No offers or rewards are shown. Agreement to messages is a separate, optional tick that starts empty.
- In the full build: Record who referred a patient, without a reward, sample or offer claimed. Keep before-and-after photos for care only.
- Confirm with: Medical council
- Read: [Summary of the October 2026 advertising guidelines](https://treatoapp.com/for-doctors/nmc-social-media-rules), [Homeopathy commission circular, 29-01-2026](https://nch.org.in/upload/NCH(BERH)%20Circular%2029.01.2026.pdf)

### 8. Patient privacy (DPDP Act and Rules)

- Status: Rules notified in November 2025. The main duties start on 13-05-2027. Until then the 2011 rules already treat medical records as sensitive.
- In the prototype: Each person gets only what the job needs. New patients get a privacy notice. Opening a file is recorded by name.
- In the full build: Keep access logs for at least a year. Tell patients of a data leak without delay and send the Board full details within 72 hours. Let patients see, correct and erase data where the law allows.
- Confirm with: Lawyer
- Read: [Government summary, November 2025](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf), [Rule 7, data leaks](https://www.dpdpa.com/dpdparules/rule7.html), [Guide for clinics](https://dpdprules.org/blog/dpdp-act-for-hospitals-and-health-apps)

### 9. Maharashtra Clinical Establishments Bill 2026

- Status: Not in force. Both Houses passed it on 16 and 17-12-2026. It still needs the Governor's assent and a start date. Single-doctor clinics are covered.
- In the prototype: Nothing yet.
- In the full build: A rate list in Marathi, Hindi and English, itemised bills that follow it, and copies of records on request. The clinic must register within six months of the start.
- Confirm with: Lawyer
- Read: [Doctor Lawyer, clinics and the Bill](https://www.doctorlawyer.in/articles/maharashtra-clinical-establishments-bill-opd-clinic-registration), [GoClinicBox, status on 20-12-2026](https://goclinicbox.com/rules/maharashtra-clinical-establishments-act-2026)

### 10. Doctor QR code outside the clinic

- Status: Announced on 14-12-2026. I found no order yet, and no word on homeopaths.
- In the prototype: Nothing yet.
- In the full build: A place in settings for each doctor's QR code, for the door and for prescriptions.
- Confirm with: Maharashtra Medical Council
- Read: [Medical Dialogues, 14-12-2026](https://medicaldialogues.in/news/health/doctors/maharashtra-to-introduce-qr-based-doctor-verification-system-under-know-your-doctor-initiative-185302)

### 11. GST on skin treatments

- Status: Depends on the treatment. The healthcare exemption leaves out most cosmetic surgery. A Kerala ruling kept medical skin care exempt and set cosmetic work apart.
- In the prototype: Bills show no GST.
- In the full build: No default rate. Your CA sets one for each item before the first real bill.
- Confirm with: CA
- Read: [ClearTax](https://cleartax.in/s/gst-doctors-medical-fees), [Taxscan, January 2026](https://www.taxscan.in/top-stories/gst-not-applicable-on-clinical-treatments-for-psoriasis-and-other-dermatological-disorders-aar-1441727)

### 12. Medical waste

- Status: In force. Clinics without beds also need an authorisation from the pollution board, a daily register and a yearly report. The page I read was from the Odisha board, on the central rules of 2016.
- In the prototype: Nothing yet. PRP kits and razors are already counted as they are used.
- In the full build: A daily waste register beside stock, and the yearly totals.
- Confirm with: Maharashtra Pollution Control Board
- Read: [Duties under the 2016 rules](https://ospcboard.odisha.gov.in/wp-content/uploads/2017/01/Duties-of-the-occupier.pdf), [CPCB, the rules](https://cpcb.nic.in/rules-3/)

## How other systems do it

| System | What it does | Here |
|---|---|---|
| [OpenEMR](https://www.open-emr.org/wiki/index.php/Access_Controls_Listing) | Separates rights on my own visits from rights on any visit. | A doctor finishes only their own visits. |
| [OpenEMR](https://www.open-emr.org/wiki/index.php/Admin_Globals_4.2.0_E-Sign) | Locks a visit form once it is signed. | A finished visit and a final prescription do not open again. |
| [OpenEMR](https://www.open-emr.org/wiki/index.php/6._Emergency_Access_Procedure) | Has an emergency login. Everything done with it is recorded. | Planned for the full build. |
| [Bahmni](https://bahmni.atlassian.net/wiki/spaces/BAH/pages/2241462320) | Records who viewed, entered or changed patient data. Only an administrator sees that list. | Opening a file is recorded. Only the owner sees the list. |
| [Practo Ray](https://help.practo.com/practo-ray/settings/an-overview-of-access-control/) | Gives a doctor their own visits, and gives front desk staff no right to edit payments. | Reception takes payments but cannot cancel a bill. |
| [India's record standards of 2013](https://clinicalestablishments.mohfw.gov.in/sites/default/files/2021-12/107.pdf) | Saved records are never overwritten. A change makes a new version, and every view and change is logged. | Undo adds a line to the record and removes none. |
