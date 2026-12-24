# Dedicated Pharmacy & Lab POS — සම්පූර්ණ සැලැස්ම (Implementation Plan)

> HelloDoc Clinic SaaS පද්ධතියේ **Reception / Services Invoice** කොටසින් **Pharmacy & Lab POS** කොටස සම්පූර්ණයෙන්ම වෙන් කර, සැබෑ clinic POS පද්ධතියක් ලෙස වේගවත් හා සරල කිරීමේ පියවරෙන් පියවර සැලැස්ම.

---

## ප්‍රධාන අරමුණු (Key Goals)
1. **Reception vs POS වෙන් කිරීම**:
   - දැනට ඇති **Invoice / Services (`PosRegister`)** කොටස එලෙසම තබා (පසුව Reception flow එකට අනුව වෙනස් කිරීමට), **POS** සඳහා වෙනම section එකක් / page එකක් සෑදීම.
   - POS එකේ **Doctor → Session → Queue** dropdowns සහ **Doctor Fee / Clinic Fee** auto-seed කිරීම සම්පූර්ණයෙන්ම ඉවත් කිරීම.
2. **Patient-First + 1-Click Pending Prescriptions**:
   - Cashier ට **Patient** කෙලින්ම search කර select කිරීමට (Name / Patient Number / Phone) හෝ උඩින් ඇති **"Pending Prescriptions"** list/chips වලින් **1-click** එකෙන් patient select කිරීමට හැකි වීම.
3. **Auto-Fill + Extra Items එකම Cart එකේ**:
   - Doctor sign කළ **Inventory Medicines (`STOCK`)** සහ **Ordered Lab Tests (`LAB`)** පමණක් cart එකට auto-fill වීම.
   - Prescription එකෙන් එන කෙනෙක්ටත් ඒ cart එකටම **තව අමතර Medicines / OTC items (`STOCK`)** සහ **අමතර Lab Tests (`LAB`)** catalog එකෙන් add කිරීමට, quantity වෙනස් කිරීමට, හෝ අනවශ්‍ය item remove කිරීමට හැකි වීම.
4. **Outside Medicines පැහැදිලිව පෙන්වීම**:
   - Clinic stock එකේ නැති **Outside Medicines** `$0` bill item එකක් නොකර, cart එක යටින් **"Outside Rx (Not in clinic stock)"** note එකක් ලෙස පෙන්වීම.
5. **Multi-Invoice Support (`invoice_type`)**:
   - එකම `appointment_id` එකට Reception එකෙන් **Doctor/Clinic Fee (`RECEPTION`)** bill කර තිබුණත්, POS එකෙන් **Medicines + Lab (`PRESCRIPTION`)** වෙනම bill කිරීමට ඉඩ දීම.

---

## UI & Workflow සැකැස්ම (Target POS Layout)

```
┌───────────────────────────────────────────────────────┬──────────────────────────────────────┐
│ LEFT PANEL: Patient & POS Catalog                     │ RIGHT PANEL: POS Order Slip & Pay    │
├───────────────────────────────────────────────────────┤──────────────────────────────────────┤
│ 1. Pending Prescriptions Strip (1-Click Chips)        │ Patient: Kamal Perera (P-0012)       │
│    [Kamal Perera · 10:15 · 3 Meds, 1 Lab]             │ Type: PRESCRIPTION (or WALK-IN)      │
│    [Nimali Silva · 10:22 · 2 Meds]                    │                                      │
│                                                       │ Cart Items (Qty edit / Remove):      │
│ 2. Patient Search (Name / ID / Phone)                 │  • Amoxicillin 500mg  x15   Rs. 450  │
│    (If 2+ pending Rx → "Which prescription?" picker)  │  • Paracetamol 500mg  x10   Rs. 100  │
│                                                       │  • CBC Lab Test       x1    Rs. 850  │
│ 3. POS Catalog (Tabs: Medicines (Stock) | Lab Tests)  │  • + Extra OTC Item   x1    Rs. 250  │
│    Search box + Table with live Sellable Stock & +Add │                                      │
│    (No Clinic Services / No Doctor Fee here)          │ Outside Rx (Not in clinic stock):    │
│                                                       │  - Vitamin D3 1000IU (1 daily x 30d) │
│                                                       │                                      │
│                                                       │ Payment: Cash / Card / Bank + Print  │
└───────────────────────────────────────────────────────┴──────────────────────────────────────┘
```

---

## ක්‍රියාත්මක කිරීමේ පියවර (Implementation Phases)

| Phase | කොටස | විස්තරය | ප්‍රධාන Files |
|---|---|---|---|
| **Phase 1** | Unit-Wise Stock (`pack_unit` + `units_per_pack`) | `stock_items` හා `grn_items` වල Base Unit (`Tablet`) + Pack Unit (`Card` = 10) conversion, GRN pack-to-base auto-conversion, හා POS unit toggle (`Tablet` ↔ `Card`) | `024_unit_wise_stock.sql`, `inventory.service.ts`, `stock-master-page.tsx`, `create-grn-dialog.tsx` |
| **Phase 2** | Invoice Type Migration (`025_invoice_type.sql`) | `invoices` table එකට `invoice_type` column එක (`RECEPTION`, `PRESCRIPTION`, `WALK_IN`) එකතු කිරීම | `apps/api/tenant-migrations/025_invoice_type.sql` |
| **Phase 3** | Backend API (`clinic-billing`) | `invoiceType` save කිරීම, `PRESCRIPTION` invoice නැති signed prescriptions/labs query, සහ unit multiplier (`conversionFactor`) අනුව FEFO stock deduction | `apps/api/src/clinic-billing/billing.service.ts`, `billing.controller.ts`, `dto/*` |
| **Phase 4** | POS Component & Catalog (`STOCK` + `LAB`) | වෙනම POS component එකක් සාදා Patient search, Pending Prescriptions 1-click chips, සහ searchable **Stock + Lab Catalog** tabs එකතු කිරීම | `apps/web/src/features/billing/components/PharmacyLabPos.tsx` (new) |
| **Phase 5** | Auto-Fill, Multi-Rx Picker & Outside Rx | Patient select කළ විට unbilled `STOCK` + `LAB` auto-fill, Rx 2+ ඇත්නම් picker, qty edit/unit toggle/remove, සහ **Outside Rx** note box එක සෑදීම | `apps/web/src/features/billing/components/PharmacyLabPos.tsx` |
| **Phase 6** | Dedicated POS Route & Navigation | POS සඳහා වෙනම page/route (`/pos`) සහ sidebar link එකක් දමා existing Invoice/Services section එකෙන් වෙන් කිරීම | `apps/web/src/pages/pos-page.tsx`, `apps/web/src/App.tsx`, Sidebar nav |
| **Phase 7** | Verification & Edge Cases | Pack GRN → Tablet Rx → POS deduct, Walk-in, Prescription + Extra OTC, Outside Rx, සහ thermal print test කිරීම | End-to-end manual & build checks |

---

## Phase Breakdown (පියවරෙන් පියවර විස්තර)

### Phase 1 — Unit-Wise Stock Conversion (`024_unit_wise_stock.sql` + Inventory & GRN)
- **මූලික නීතිය (Real Pharmacy Standard)**:
  - `stock_items.current_stock`, `stock_batches.remaining_qty`, `stock_ledger` (`credit_qty` / `debit_qty` / `balance_after`), සහ `selling_price` **සියල්ලම හැමවිටම Base / Dispense Unit** (`Tablet`, `Capsule`, `Bottle`, `Tube`) එකෙන්ම store වේ (`stock_batches` හා `stock_ledger` schema වෙනස් කිරීමට අවශ්‍ය නැත).
  - Pack size (`10`, `12`, `3`, `100` ආදිය) **කොතැනකවත් hardcode නොකර**, **Item එකෙන් Item එකට වෙනම** Stock Master එකේ set කරයි (උදා: Panadol `Card = 12`, Azithromycin `Card = 3`, Amoxicillin `Card = 10`, Syrup `Bottle = 1`).
- **Database (`stock_items` & `grn_items`)**:
  - `stock_items`: `pack_unit TEXT NULL` (උදා: `Card`, `Strip`, `Box`) සහ `units_per_pack NUMERIC(14,2) NOT NULL DEFAULT 1` column දෙක එකතු කිරීම.
  - `grn_items`: `entered_unit TEXT NULL`, `entered_quantity NUMERIC(14,2) NULL`, `conversion_factor NUMERIC(14,2) NOT NULL DEFAULT 1` save කිරීම (supplier invoice audit සඳහා).
- **Inventory & Stock Master UI (`stock-master-page.tsx`)**:
  - Base/Dispense Unit (`measurement_type`, උදා: `Tablet`) + Optional Pack Unit (`pack_unit`, උදා: `Card`) + `Units per Pack` (item එකට අදාළ ගණන; pack නැති items වලට `1`) enter කිරීමට ඉඩ දීම.
- **GRN Entry (`create-grn-dialog.tsx` & `inventory.service.ts`)**:
  - GRN එකේදී Base Unit (`Tablet`) හෝ Pack Unit (`Card`) තේරීමට dropdown එකක් දීම.
  - Pack Unit තේරුවොත් Stock Master එකේ `units_per_pack` auto-fill වන අතර, supplier වෙනස් pack size එකක් එව්වොත් **GRN row එකේදීම `Units / Pack` (`conversion_factor`) override/edit කිරීමට** ඉඩ දීම.
  - Save වෙද්දී `entered_quantity × conversion_factor` ලෙස Base Units (`Tablets`) ගණන `stock_batches`, `stock_items.current_stock`, සහ `stock_ledger` (`GRN` row) වලට add වේ (unit buying price = `packBuyingPrice / conversion_factor`).

### Phase 2 — Database Migration (`025_invoice_type.sql`)
- `invoices` table එකට `invoice_type TEXT NOT NULL DEFAULT 'WALK_IN'` (`'RECEPTION' | 'PRESCRIPTION' | 'WALK_IN'`) column එක add කිරීම.
- Index (`idx_invoices_appt_type`) සෑදීම:
  ```sql
  ALTER TABLE invoices
    ADD COLUMN IF NOT EXISTS invoice_type TEXT NOT NULL DEFAULT 'WALK_IN';

  CREATE INDEX IF NOT EXISTS idx_invoices_appt_type
    ON invoices (appointment_id, invoice_type)
    WHERE status <> 'VOIDED';
  ```

### Phase 3 — Backend API (`apps/api/src/clinic-billing/`)
1. **`CreateInvoiceDto` & `createInvoice()`**:
   - Optional `invoiceType?: 'RECEPTION' | 'PRESCRIPTION' | 'WALK_IN'` field එක accept කර `invoices.invoice_type` ලෙස save කිරීම.
   - `STOCK` invoice item එකේ optional `unitQuantity` / `conversionFactor` (default `1` = Base Unit) support කර `deductQty = quantity * conversionFactor` ලෙස **FEFO (`stock_batches`)** වලින් deduct කිරීම.
2. **Pending Prescriptions Endpoint (`GET /clinic/billing/pending-prescriptions` හෝ `billable-appointments?stage=PRESCRIPTION&patientId=...`)**:
   - `NOT EXISTS (... WHERE inv.appointment_id = a.id AND inv.invoice_type = 'PRESCRIPTION' AND inv.status <> 'VOIDED')` ලෙස check කිරීම — එවිට Reception එකෙන් `RECEPTION` invoice එකක් දාලා තිබුණත් POS එකට prescription/lab order එක පෙනේ.
   - Signed prescription එකක් **හෝ** doctor-ordered lab request එකක් තියෙන appointments දෙකම return කිරීම.

### Phase 4 — Dedicated POS Component (`PharmacyLabPos.tsx`)
1. **Doctor / Session / Queue Selector නැත**:
   - `visitDoctorId`, `visitSessionId`, `visitQueue` කිසිවක් නැත.
   - `standardVisitCart` (Doctor Fee / Clinic Fee) auto-seed නැත; cart එක empty ලෙස ආරම්භ වේ.
2. **Top Strip — Pending Prescriptions (1-Click Chips)**:
   - Waiting list එකේ **Patient Name + Signed Time + Meds/Lab Count** (උදා: `Kamal Perera · 10:15 AM · 3 Meds, 1 Lab`) chip/card ලෙස පෙන්වයි.
   - Chip එකක් click කළ සැණින් අදාළ patient සහ prescription/lab order එක select වේ.
3. **Patient Search Picker**:
   - Name, Patient Number, හෝ Phone එකෙන් search කර select කළ හැක.
   - Walk-in patient කෙනෙක් select කළොත් (pending prescription නැති) cart එක clean ව තබා manual billing කිරීමට ඉඩ දේ.
4. **POS Catalog (`Medicines (Stock)` + `Lab Tests` පමණි)**:
   - Tabs / Filter Pills: `All` | `Medicines (Stock)` | `Lab Tests` (Clinic Services table එක මෙහි නැත).
   - **Stock Tab**: Active `MEDICINE` / stock items — Brand, Unit, **Live Sellable Stock badge**, Selling Price, සහ `+ Add` button (stock `0` නම් disabled/warning).
   - **Lab Tab**: Active `LabService` items — Service Code, Name, Price, සහ `+ Add` button.

### Phase 5 — Auto-Fill, Multi-Rx Picker, Edit/Add & Outside Rx
1. **Single Pending Prescription (Auto-Fill)**:
   - Patient select කළ විට pending prescription 1ක් ඇත්නම්:
     - `prescription_items` (where `stock_item_id IS NOT NULL`) → `STOCK` cart items ලෙස add වේ (prescribed `quantity` in Base Unit + `sellingPrice` + `availableStock`).
     - `lab_requests` → `LAB` cart items ලෙස add වේ.
2. **Multiple Pending Prescriptions (2+)**:
   - Patient ට එකම දවසේ pending prescriptions 2ක් හෝ වැඩි ගණනක් ඇත්නම්, auto-fill නොකර **"Select Prescription (2 pending)"** යනුවෙන් පොඩි card/pills පෙන්වා cashier ට අවශ්‍ය එක click කර තේරීමට ඉඩ දේ.
3. **Cart Flexibility (Prescribed + Extra Items + Unit Toggle)**:
   - Auto-fill වූ cart එකටම cashier ට left catalog එකෙන් **තව අමතර Medicines (`STOCK`)** හෝ **අමතර Lab Tests (`LAB`)** `+ Add` කළ හැක.
   - ඕනෑම item එකක quantity (`+`/`-` හෝ number input) වෙනස් කිරීමට හෝ `Remove` (trash icon) කිරීමට හැක.
   - `pack_unit` ඇති stock items සඳහා POS cart එකේ `Base Unit` ↔ `Pack Unit` (උදා: `Tablet` ↔ `Card`) toggle කිරීමට option එක ලබා දීම.
4. **Outside Medicines Box**:
   - `prescription_items` අතර `stock_item_id IS NULL` items ඇත්නම් (Outside Medicines), ඒවා bill total එකට එකතු නොකර, cart එක යටින් **"Outside Rx (Not in clinic stock)"** box එකක medicine name, dose, frequency, duration සමඟ පෙන්වයි.

### Phase 6 — Separate Route & Navigation
- `apps/web/src/pages/pos-page.tsx` ලෙස වෙනම page එකක් සාදා `PharmacyLabPos` render කිරීම.
- `apps/web/src/App.tsx` හි `/pos` (හෝ `/clinic/pos`) route එක add කිරීම.
- Sidebar navigation එකේ **POS** වෙනම menu item එකක් ලෙස පෙන්වීම.
- Existing **Invoices (`invoices-page.tsx`)** section එක එලෙසම තබා ගැනීම (පසුව Reception / Doctor Fee flow එක වෙනම update කිරීමට පහසු වන පරිදි).

### Phase 7 — Verification Checklist
- [ ] **Unit-Wise Stock**: GRN එකෙන් `10 Cards` (1 Card = 10 Tablets) ගත්තම `100 Tablets` stock එකට add වී, POS එකෙන් `2 Tablets` bill කළාම `98 Tablets` ඉතිරි වීම.
- [ ] **Walk-in Pharmacy / Lab**: Patient select (හෝ Walk-in) → Stock + Lab catalog වලින් items add කර bill කිරීම (`invoice_type = 'WALK_IN'`), stock deduct වීම.
- [ ] **Prescription Patient**: Pending chip click (හෝ patient search) → Prescribed `STOCK` + `LAB` auto-fill → Doctor/Clinic fee නොමැති වීම.
- [ ] **Prescription + Extra Items**: Auto-filled cart එකටම තව OTC medicine එකක් සහ extra lab test එකක් add කර bill කිරීම (`invoice_type = 'PRESCRIPTION'`).
- [ ] **Partial / Removed Items**: Prescribed medicine එකක් remove කිරීම හෝ qty අඩු කර bill කිරීම.
- [ ] **Outside Medicines**: Outside Rx items `$0` bill item නොවී, "Outside Rx" note box එකේ පමණක් පෙන්වීම.
- [ ] **Reception Coexistence**: එකම appointment එකට `RECEPTION` invoice එකක් දැනටමත් තිබුණත්, POS එකේ pending prescription එක පෙනී `PRESCRIPTION` invoice එක සාර්ථකව issue වීම.
- [ ] **Thermal Print**: POS checkout පසුව receipt print dialog එක නිවැරදිව open වීම.
