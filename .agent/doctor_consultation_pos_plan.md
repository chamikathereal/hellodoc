# Doctor Consultation & POS Auto-Fill — වැඩිදියුණු කිරීමේ සැලැස්ම (Implementation Plan)

> HelloDoc Clinic SaaS පද්ධතියේ **Doctor Portal (`ConsultationPage`)** සහ **POS (`PosRegister`)** අතර සම්බන්ධතාවය real OPD clinic system එකක් මෙන් වේගවත්, පහසු, සහ ආරක්ෂිත (error-free) කිරීමේ සම්පූර්ණ සැලැස්ම.

---

## ප්‍රධාන අරමුණු (Key Goals)
1. **Doctor ගේ කාලය ඉතිරි කිරීම**: අනවශ්‍ය typing අඩු කර click presets / dropdowns / quick-insert chips හරහා ඉක්මනින් consultation සහ prescription සම්පූර්ණ කිරීම.
2. **Patient-Specific Clinical Safety**: ලෙඩාට අදාළ clinical notes හංගන්නේ නැතුව පැහැදිලිව තබා ගැනීම, සහ **No Known Allergies (NKDA)** සඳහා confirmation dialog එකක් දැමීම.
3. **Inventory-Linked Prescription**: Clinic inventory එකේ තියෙන `MEDICINE` items (live stock සමඟ) select කිරීමට හැකි වීම සහ clinic එකේ නැති ඖෂධ **Outside Medicine** ලෙස type කිරීමට ඉඩ දීම.
4. **Appointment-Scoped POS Auto-Fill**: Doctor prescribe කළ **Inventory Medicines**, **Lab Tests**, සහ **Visit Fee** අදාළ Patient ගේ **අදාළ Appointment එක** (`appointmentId`) අනුව POS cart එකට ඉබේම pre-fill වීම.

---

## 1. Clinical Note & Platform Disease Catalog (සායනික සටහන්) ✅ Done
ලෙඩාට අදාළ medical findings 100% automate කළ නොහැකි නිසා, කිසිම field එකක් සඟවන්නේ නැතුව **fields 6ම පැහැදිලිව** compact grid එකක පෙන්වයි:
- **Fields**: `Chief Complaint`, `History of Present Illness (HPI)`, `Examination Findings`, `Assessment`, `Treatment Plan`, `Follow-up`.
- **Platform Disease / Condition Catalog (~100 Common OPD Diseases + ICD-10)**:
  - **Source**: **Hybrid** — Local `MedicalCondition` catalog (102 common OPD diseases + ICD-10-CM codes seeded via `npm run catalogs:seed`) + **Live NLM Clinical Table Search Service** (`clinicaltables.nlm.nih.gov/api/conditions/v3/search`) fallback when local matches are fewer than 10.
  - **Database & Seed**: `platform` schema එකේ `MedicalCondition` catalog table එකක් සාදා `apps/api/scripts/seed-catalogs.mjs` මඟින් seed කිරීම (`npm run catalogs:seed`).
  - **Platform Admin UI**: `apps/web/src/pages/platform-catalog-page.tsx` හරහා Platform Admin ට diseases add, search, activate/deactivate කිරීමට හැකි වීම.
  - **Doctor Consultation Assessment**: Searchable dropdown එකකින් catalog එකේ diseases select කළ හැකි අතර (select කළ විට Assessment එකට add/append වේ), catalog එකේ නැති ඕනෑම diagnosis එකක් doctor ට **කෙලින්ම type කිරීමටත්** option එක තිබීම.
- **Optional Quick-Insert Helper Chips** (බලෙන් නොව, උදව්වක් ලෙස):
  - **Chief Complaint**: `Fever`, `Cough & Cold`, `Sore Throat`, `Headache`, `Body Ache`, `Gastritis`, `Diarrhea / Vomiting`, `UTI Symptoms`, `Skin Rash`, `BP / DM Follow-up`. (Click කළ විට text එකට append වේ; පසුව doctor ට අවශ්‍ය පරිදි edit/type කළ හැක.)
  - **Examination Findings**: `Alert & oriented`, `Afebrile`, `Febrile`, `Chest clear`, `CVS S1S2 normal`, `Abdomen soft & non-tender`, `Throat congested`.
  - **Follow-up**: Quick pills — `3 days`, `5 days`, `1 week`, `2 weeks`, `1 month`, `SOS (If needed)`.

---

## 2. Allergies (ආරක්ෂිත සහ වේගවත්) ✅ Done
- **Prominent NKDA Button with Confirmation**:
  - Allergy status එක `NOT ASSESSED` තියෙද්දී උඩින්ම prominent **"No Known Allergies (NKDA)"** button එක පෙන්වයි.
  - හදිසියේ වැරදිලා click වීම වැළැක්වීමට **Confirmation Dialog** එකක් (*"Confirm patient has no known allergies?"*) පෙන්වයි.
- **Collapsible "+ Add Allergy" Form**:
  - Allergy එකක් ඇති විට පමණක් `+ Add Allergy` click කර form එක open කළ හැක.
  - **Common Allergens Chips**: `Penicillin`, `Amoxicillin`, `NSAIDs / Aspirin`, `Sulfa`, `Paracetamol`, `Cephalosporins`, `Latex`, `Seafood` (+ custom typing).
  - **Common Reactions Chips**: `Rash / Hives`, `Itching`, `Swelling`, `Breathing difficulty`, `GI upset`.
  - **Severity Toggle Buttons**: Dropdown එක වෙනුවට `Mild` | `Moderate` | `Severe` pills.
- **Active Allergy Highlight**: Patient ට active allergy එකක් ඇති විට Allergies card එක red alert style එකකින් පෙන්වයි.

---

## 3. Prescription (Review & Sign කළ පසුව) ✅ Done
- **Workflow Rule**: Consultation එක **Review & Sign** (`SIGNED`) කළාට පසුවම Prescription section එක active වේ.
- **Inventory-Linked Medicine Search + Outside Rx**:
  - Clinic inventory එකේ active `MEDICINE` items search කර select කළ හැක (Brand, Unit, සහ **live Sellable Stock** badge එක පෙන්වයි).
  - Clinic stock එකේ නැති ඖෂධ **Outside Medicine** ලෙස type කර add කළ හැක.
- **Dropdowns & Presets (Typing අවම කිරීමට)**:
  - **Dose / Frequency / Duration**: Clean **Dropdowns (`Select`)** (+ custom `"Other (type)..."` option).
  - **Auto-Calculated Quantity**: `Dose × Frequency × Duration` අනුව quantity එක auto-calculate වේ (අවශ්‍ය නම් edit කළ හැක).
  - **Instructions**: Input + Quick-pick chips (`After meals`, `Before meals`, `With meals`, `At bedtime`, `External use`).

---

## 4. Lab Test Orders (1-Click Ordering) ✅ Done
- **Quick-Pick Chips**: Clinic එකේ active lab tests වලින් නිතර දෙන tests (top 6) උඩින් chips ලෙස පෙන්වා 1-click එකෙන් add කිරීමට ඉඩ දෙයි.
- **Instant Add Dropdown**: Dropdown එකෙන් test එක select කළ සැණින් list එකට auto-add වේ.

---

## 5. Doctor → POS Auto-Fill (Patient + Specific Appointment අනුව) ✅ Done
Patient කෙනෙක්ට visits කිහිපයක් තිබිය හැකි බැවින්, **අදාළ Patient ගේ අදාළ Appointment (`appointmentId`) එකට අනුව** POS එක auto-fill වේ:
- POS (`PosRegister.tsx`) හි **"Ready for Billing" Appointment** එක select කළ සැණින් (හෝ Patient select කළ විට එම patient ට 1 pending billable appointment එකක් ඇත්නම් auto-select වී; visits කිහිපයක් ඇත්නම් අදාළ appointment එක තේරීමට පෙන්වා):
  1. Doctor prescribe කළ **Inventory Medicines** (`stockItemId` + prescribed `quantity` + selling price)
  2. Doctor order කළ **Lab Tests**
  3. Standard **Visit / Consultation Fee**
  **ඉබේම POS Cart එකට pre-fill වේ.**
- **Duplicate Prevention**: Invoice එක issue කළ පසු එම appointment එක billable list එකෙන් ඉවත් වන බැවින් නැවත duplicate නොවේ.

---

## 6. ක්‍රියාත්මක කිරීමේ පියවර (Technical Phases)

| Phase | කොටස | Status | ප්‍රධාන Files |
|---|---|---|---|
| **Phase 1** | Database Migration (`023_prescription_stock_link.sql`) — `prescription_items.stock_item_id` | ✅ Done | `apps/api/tenant-migrations/023_prescription_stock_link.sql` |
| **Phase 2** | Backend API — `clinic_doctor` inventory read access, `stockItemId` save/return | ✅ Done | `apps/api/src/clinic-inventory/inventory.controller.ts`, `apps/api/src/clinic-clinical/*` |
| **Phase 3** | Frontend Consultation — Prescription (Inventory + Dropdowns) & Lab 1-click ordering | ✅ Done | `apps/web/src/pages/consultation-page.tsx` |
| **Phase 4** | Frontend POS Auto-Fill — Appointment-scoped auto-fill (`STOCK` + `LAB`) | ✅ Done | `apps/web/src/features/billing/components/PosRegister.tsx` |
| **Phase 5** | Allergies Section — NKDA Confirmation Dialog + Quick-Pick Chips + Alert Highlight | ✅ Done | `apps/web/src/pages/consultation-page.tsx` |
| **Phase 6** | Platform Disease Catalog (102 OPD Diseases + Live NLM Hybrid Fallback) + Platform Admin UI + Clinical Note Chips & Assessment Dropdown | ✅ Done | `apps/api/prisma/schema.prisma`, `apps/api/scripts/seed-catalogs.mjs`, `apps/api/src/platform-catalogs/*`, `apps/web/src/pages/platform-catalog-page.tsx`, `apps/web/src/pages/consultation-page.tsx` |
