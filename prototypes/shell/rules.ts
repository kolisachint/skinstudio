// What each person sees, the rules behind the design, and the choices that belong to the owner.
// docs/RULES.md is built from this file.

export const ACCESS_NOTE = "A hidden part is left out of what the screen receives, not just covered.";
export const ACCESS: string[][] = [
  ["Diary", "All", "Clinic doctors", "Own only", "All"],
  ["Patients", "All", "Clinic patients", "Own only", "All, contact details only"],
  ["Notes, allergies, prescriptions", "Clinic patients", "Clinic patients", "Own only", "None"],
  ["Start and finish", "Any clinic visit", "Own visits", "Own visits", "No"],
  ["Prescribe", "Yes, homeopathy too", "Creams and products", "Creams and products", "No"],
  ["Bills and payments", "Yes", "No", "No", "Yes"],
  ["Cancel a bill", "Yes, with a reason", "No", "No", "No"],
  ["Stock", "All, and write off", "No", "No", "Sell only"],
  ["Who did what", "Yes", "No", "No", "No"],
];

export interface Rule { rule: string; status: string; here: string; full: string; ask: string; sources: [string, string][] }
export const RULES: Rule[] = [
  { rule: "Homeopaths and modern medicine", status: "Changing now. The Bombay High Court struck down the 2014 Maharashtra law on 21-12-2026. That judgment is on hold until 31-01-2027, so the State can go to the Supreme Court.",
    here: "Each doctor has a list of what they may do. A homeopath prescribes only homeopathic medicines, and other doctors cannot prescribe those.", full: "Keep that list in settings with dates, so the owner can change it when the law changes.", ask: "Medical council or lawyer",
    sources: [["LiveLaw, the judgment", "https://www.livelaw.in/high-court/bombay-high-court/bombay-high-court-strikes-down-maharashtra-law-allowing-homoeopaths-to-practise-allopathy-after-one-year-certificate-course-563563"], ["Free Press Journal, the hold", "https://www.freepressjournal.in/mumbai/bombay-hc-strikes-down-maharashtra-law-allowing-homeopaths-to-practise-allopathy-after-ccmp-judgment-stayed-until-january-31"]] },
  { rule: "Who may do lasers, peels and PRP", status: "Partly confirmed. The Health Ministry's minimum standards say a dermatologist or plastic surgeon runs a cosmetology clinic, and a trained assistant may run a laser only under their direct supervision. Press reports of August 2026 call them binding. I could not confirm that they bind clinics in Maharashtra.",
    here: "In the demo, only the dermatologist can be booked for lasers, HIFU, Hydrafacial and PRP. The booking screen does not offer anyone else.", full: "Set each doctor's list from their real registration. Treatment staff log a session only under a named doctor.", ask: "Medical council or lawyer",
    sources: [["Health Ministry, cosmetology minimum standards", "https://clinicalestablishments.mohfw.gov.in/sites/default/files/2025-12/14.%20Cosmetology%20Minimum%20standards.pdf"], ["Arogya Compliance, 18-08-2026", "https://www.arogyacompliance.com/news/government-tightens-standards-for-india-s-cosmetology-sector"], ["Medical Dialogues, NMC guidance on training", "https://medicaldialogues.in/news/health/nmc-guidelines-on-aesthetic-surgery-hair-transplant-procedures-ensure-patient-safety-health-ministry-on-dedicated-framework-175993"]] },
  { rule: "Consent before a treatment", status: "The same ministry standards ask for recorded, informed consent before any procedure.",
    here: "Start stays closed until the doctor records a signed consent. Under 18, the guardian signs.", full: "Consent texts with versions, a signature on the screen, and separate consents for photos and marketing.", ask: "Lawyer, for the wording",
    sources: [["Health Ministry, cosmetology minimum standards", "https://clinicalestablishments.mohfw.gov.in/sites/default/files/2025-12/14.%20Cosmetology%20Minimum%20standards.pdf"]] },
  { rule: "Registration number, copies and keeping records", status: "In force. Homeopathy ethics rules of 2022 and the medical ethics rules of 2002. The 2023 medical rules are on hold.",
    here: "A prescription carries the name, degree and registration number of the person who signed in. It locks when final.", full: "Print the number on prescriptions, certificates and receipts. Export a patient's file within 72 hours of a request. Keep records at least three years; ask a lawyer about longer.", ask: "Medical council",
    sources: [["Homeopathy commission, ethics rules 2022", "https://nch.org.in/upload/professional_conduct_etiquette_and_code_of_ethics_compressed.pdf"], ["Guide to the 2002 rules, October 2026", "https://www.vitels.in/blog/nmc-professional-conduct-regulations-clinic-guide"]] },
  { rule: "Selling medicine at the desk", status: "In force. Under Schedule K of the Drugs Rules, a doctor may supply medicine to their own patients without a sale licence, but may not keep an open shop or sell across the counter.",
    here: "A medicine can be sold only to a patient with a prescription for it from the last 90 days. The 90 days are my choice. Creams and sunscreen stay open.", full: "Keep supplier bills with batch numbers for inspection.", ask: "Drugs inspector (FDA) or lawyer",
    sources: [["Schedule K text", "https://pashudhanpraharee.com/wp-content/uploads/2023/05/SCHEDULE-K.pdf"]] },
  { rule: "Prepaid packages", status: "Unclear for this clinic. A homeopathy commission circular of 29-01-2026 lists selling prepaid packages for long-term treatment as malpractice.",
    here: "Packages exist only for skin treatments, never for homeopathy.", full: "Block homeopathy items in the package list. Decide on packages before that part is built.", ask: "Homeopathy council",
    sources: [["Homeopathy commission circular, 29-01-2026", "https://nch.org.in/upload/NCH(BERH)%20Circular%2029.01.2026.pdf"]] },
  { rule: "Offers, referral rewards and before-and-after photos", status: "In force since 06-10-2026 for modern-medicine doctors: no discounts, free procedures, referral benefits, testimonials or before-and-after pictures in promotion. The homeopathy circular also names testimonials and before-and-after photos.",
    here: "No offers or rewards are shown. Agreement to messages is a separate, optional tick that starts empty.", full: "Record who referred a patient, without a reward, sample or offer claimed. Keep before-and-after photos for care only.", ask: "Medical council",
    sources: [["Summary of the October 2026 advertising guidelines", "https://treatoapp.com/for-doctors/nmc-social-media-rules"], ["Homeopathy commission circular, 29-01-2026", "https://nch.org.in/upload/NCH(BERH)%20Circular%2029.01.2026.pdf"]] },
  { rule: "Patient privacy (DPDP Act and Rules)", status: "Rules notified in November 2025. The main duties start on 13-05-2027. Until then the 2011 rules already treat medical records as sensitive.",
    here: "Each person gets only what the job needs. New patients get a privacy notice. Opening a file is recorded by name.", full: "Keep access logs for at least a year. Tell patients of a data leak without delay and send the Board full details within 72 hours. Let patients see, correct and erase data where the law allows.", ask: "Lawyer",
    sources: [["Government summary, November 2025", "https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf"], ["Rule 7, data leaks", "https://www.dpdpa.com/dpdparules/rule7.html"], ["Guide for clinics", "https://dpdprules.org/blog/dpdp-act-for-hospitals-and-health-apps"]] },
  { rule: "Maharashtra Clinical Establishments Bill 2026", status: "Not in force. Both Houses passed it on 16 and 17-12-2026. It still needs the Governor's assent and a start date. Single-doctor clinics are covered.",
    here: "Nothing yet.", full: "A rate list in Marathi, Hindi and English, itemised bills that follow it, and copies of records on request. The clinic must register within six months of the start.", ask: "Lawyer",
    sources: [["Doctor Lawyer, clinics and the Bill", "https://www.doctorlawyer.in/articles/maharashtra-clinical-establishments-bill-opd-clinic-registration"], ["GoClinicBox, status on 20-12-2026", "https://goclinicbox.com/rules/maharashtra-clinical-establishments-act-2026"]] },
  { rule: "Doctor QR code outside the clinic", status: "Announced on 14-12-2026. I found no order yet, and no word on homeopaths.",
    here: "Nothing yet.", full: "A place in settings for each doctor's QR code, for the door and for prescriptions.", ask: "Maharashtra Medical Council",
    sources: [["Medical Dialogues, 14-12-2026", "https://medicaldialogues.in/news/health/doctors/maharashtra-to-introduce-qr-based-doctor-verification-system-under-know-your-doctor-initiative-185302"]] },
  { rule: "GST on skin treatments", status: "Depends on the treatment. The healthcare exemption leaves out most cosmetic surgery. A Kerala ruling kept medical skin care exempt and set cosmetic work apart.",
    here: "Bills show no GST.", full: "No default rate. Your CA sets one for each item before the first real bill.", ask: "CA",
    sources: [["ClearTax", "https://cleartax.in/s/gst-doctors-medical-fees"], ["Taxscan, January 2026", "https://www.taxscan.in/top-stories/gst-not-applicable-on-clinical-treatments-for-psoriasis-and-other-dermatological-disorders-aar-1441727"]] },
  { rule: "Medical waste", status: "In force. Clinics without beds also need an authorisation from the pollution board, a daily register and a yearly report. The page I read was from the Odisha board, on the central rules of 2016.",
    here: "Nothing yet. PRP kits and razors are already counted as they are used.", full: "A daily waste register beside stock, and the yearly totals.", ask: "Maharashtra Pollution Control Board",
    sources: [["Duties under the 2016 rules", "https://ospcboard.odisha.gov.in/wp-content/uploads/2017/01/Duties-of-the-occupier.pdf"], ["CPCB, the rules", "https://cpcb.nic.in/rules-3/"]] },
];

export const SYSTEMS: { name: string; does: string; here: string; source: string }[] = [
  { name: "OpenEMR", does: "Separates rights on my own visits from rights on any visit.", here: "A doctor finishes only their own visits.", source: "https://www.open-emr.org/wiki/index.php/Access_Controls_Listing" },
  { name: "OpenEMR", does: "Locks a visit form once it is signed.", here: "A finished visit and a final prescription do not open again.", source: "https://www.open-emr.org/wiki/index.php/Admin_Globals_4.2.0_E-Sign" },
  { name: "OpenEMR", does: "Has an emergency login. Everything done with it is recorded.", here: "Planned for the full build.", source: "https://www.open-emr.org/wiki/index.php/6._Emergency_Access_Procedure" },
  { name: "Bahmni", does: "Records who viewed, entered or changed patient data. Only an administrator sees that list.", here: "Opening a file is recorded. Only the owner sees the list.", source: "https://bahmni.atlassian.net/wiki/spaces/BAH/pages/2241462320" },
  { name: "Practo Ray", does: "Gives a doctor their own visits, and gives front desk staff no right to edit payments.", here: "Reception takes payments but cannot cancel a bill.", source: "https://help.practo.com/practo-ray/settings/an-overview-of-access-control/" },
  { name: "India's record standards of 2013", does: "Saved records are never overwritten. A change makes a new version, and every view and change is logged.", here: "Undo adds a line to the record and removes none.", source: "https://clinicalestablishments.mohfw.gov.in/sites/default/files/2021-12/107.pdf" },
];

export const CHOICES: { q: string; now: string; why: string }[] = [
  { q: "May a clinic doctor finish another clinic doctor's visit?", now: "Now: No, read only. The owner can, in their own name.", why: "The record then shows who treated the patient." },
  { q: "May the owner read the tenant doctor's notes?", now: "Now: No. The owner sees the time and the name.", why: "The tenant runs a separate practice, and the patients trusted that doctor." },
  { q: "May reception see allergies?", now: "Now: No. Reception is told to ask the doctor.", why: "Your spec says reception gets no clinical notes. The sale is still stopped." },
  { q: "Which treatments may each doctor do?", now: "Now: A made-up list. Send me the real degrees and registrations.", why: "This list decides who can be booked, and who can prescribe what." },
  { q: "Keep prepaid packages?", now: "Now: Only for skin treatments.", why: "The homeopathy commission named prepaid packages in January 2026." },
  { q: "Keep tenant referral offers and samples?", now: "Now: Left out.", why: "The advertising rules of October 2026 bar offers and referral benefits." },
];
