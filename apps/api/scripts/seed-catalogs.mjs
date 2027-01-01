/**
 * Seed global specialization and qualification catalogs.
 *   npm run catalogs:seed -w @hellodoc/api
 */
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL required');
  process.exit(1);
}

const specializations = [
  'General Practitioner',
  'Family Medicine',
  'Internal Medicine',
  'Pediatrics',
  'Obstetrics and Gynaecology',
  'Cardiology',
  'Dermatology',
  'Orthopaedics',
  'ENT',
  'Ophthalmology',
  'Psychiatry',
  'Radiology',
  'Anaesthesiology',
  'Emergency Medicine',
  'Dental Surgery',
  'Ayurvedic Medicine',
];

const qualifications = [
  'MBBS',
  'MD',
  'MS',
  'MRCP',
  'FRCS',
  'DCH',
  'DO',
  'MDS',
  'BDS',
  'Diploma in Family Medicine',
  'Board Certified Specialist',
  'Consultant Physician',
];

const medicalConditions = [
  // Respiratory
  { name: 'Acute Upper Respiratory Tract Infection (URTI)', icd10Code: 'J06.9', category: 'Respiratory' },
  { name: 'Acute Nasopharyngitis (Common Cold)', icd10Code: 'J00', category: 'Respiratory' },
  { name: 'Acute Pharyngitis', icd10Code: 'J02.9', category: 'Respiratory' },
  { name: 'Acute Tonsillitis', icd10Code: 'J03.90', category: 'Respiratory' },
  { name: 'Acute Sinusitis', icd10Code: 'J01.90', category: 'Respiratory' },
  { name: 'Acute Bronchitis', icd10Code: 'J20.9', category: 'Respiratory' },
  { name: 'Bronchial Asthma', icd10Code: 'J45.909', category: 'Respiratory' },
  { name: 'Acute Asthma Exacerbation', icd10Code: 'J45.901', category: 'Respiratory' },
  { name: 'Allergic Rhinitis', icd10Code: 'J30.9', category: 'Respiratory' },
  { name: 'Community-Acquired Pneumonia', icd10Code: 'J18.9', category: 'Respiratory' },
  { name: 'Chronic Obstructive Pulmonary Disease (COPD)', icd10Code: 'J44.9', category: 'Respiratory' },
  { name: 'Acute Laryngitis', icd10Code: 'J04.0', category: 'Respiratory' },
  { name: 'Influenza-like Illness', icd10Code: 'J11.1', category: 'Respiratory' },

  // Infectious & Fever
  { name: 'Viral Fever (Unspecified)', icd10Code: 'B34.9', category: 'Infectious' },
  { name: 'Dengue Fever', icd10Code: 'A90', category: 'Infectious' },
  { name: 'Typhoid Fever', icd10Code: 'A01.00', category: 'Infectious' },
  { name: 'Leptospirosis', icd10Code: 'A27.9', category: 'Infectious' },
  { name: 'Chikungunya Virus Disease', icd10Code: 'A92.0', category: 'Infectious' },
  { name: 'Chickenpox (Varicella)', icd10Code: 'B01.9', category: 'Infectious' },
  { name: 'Herpes Zoster (Shingles)', icd10Code: 'B02.9', category: 'Infectious' },
  { name: 'Hand, Foot, and Mouth Disease', icd10Code: 'B08.4', category: 'Infectious' },
  { name: 'Oral Candidiasis (Thrush)', icd10Code: 'B37.0', category: 'Infectious' },
  { name: 'COVID-19', icd10Code: 'U07.1', category: 'Infectious' },

  // Gastrointestinal
  { name: 'Acute Gastritis', icd10Code: 'K29.00', category: 'Gastrointestinal' },
  { name: 'Gastroesophageal Reflux Disease (GERD)', icd10Code: 'K21.9', category: 'Gastrointestinal' },
  { name: 'Peptic Ulcer Disease', icd10Code: 'K27.9', category: 'Gastrointestinal' },
  { name: 'Functional Dyspepsia', icd10Code: 'K30', category: 'Gastrointestinal' },
  { name: 'Acute Gastroenteritis', icd10Code: 'A09', category: 'Gastrointestinal' },
  { name: 'Irritable Bowel Syndrome (IBS)', icd10Code: 'K58.9', category: 'Gastrointestinal' },
  { name: 'Constipation', icd10Code: 'K59.00', category: 'Gastrointestinal' },
  { name: 'Hemorrhoids', icd10Code: 'K64.9', category: 'Gastrointestinal' },
  { name: 'Anal Fissure', icd10Code: 'K60.2', category: 'Gastrointestinal' },
  { name: 'Cholelithiasis (Gallstones)', icd10Code: 'K80.20', category: 'Gastrointestinal' },
  { name: 'Non-Alcoholic Fatty Liver Disease (NAFLD)', icd10Code: 'K76.0', category: 'Gastrointestinal' },
  { name: 'Helminthiasis (Worm Infestation)', icd10Code: 'B83.9', category: 'Gastrointestinal' },

  // Cardiovascular
  { name: 'Essential Hypertension', icd10Code: 'I10', category: 'Cardiovascular' },
  { name: 'Hyperlipidemia / Dyslipidemia', icd10Code: 'E78.5', category: 'Cardiovascular' },
  { name: 'Ischemic Heart Disease (Stable Angina)', icd10Code: 'I25.10', category: 'Cardiovascular' },
  { name: 'Heart Failure', icd10Code: 'I50.9', category: 'Cardiovascular' },
  { name: 'Atrial Fibrillation', icd10Code: 'I48.91', category: 'Cardiovascular' },
  { name: 'Palpitations', icd10Code: 'R00.2', category: 'Cardiovascular' },
  { name: 'Postural Hypotension', icd10Code: 'I95.1', category: 'Cardiovascular' },

  // Endocrine & Metabolic
  { name: 'Type 2 Diabetes Mellitus', icd10Code: 'E11.9', category: 'Endocrine' },
  { name: 'Type 1 Diabetes Mellitus', icd10Code: 'E10.9', category: 'Endocrine' },
  { name: 'Prediabetes (Impaired Fasting Glucose)', icd10Code: 'R73.03', category: 'Endocrine' },
  { name: 'Hypothyroidism', icd10Code: 'E03.9', category: 'Endocrine' },
  { name: 'Hyperthyroidism', icd10Code: 'E05.90', category: 'Endocrine' },
  { name: 'Gout (Hyperuricemia)', icd10Code: 'M10.9', category: 'Endocrine' },
  { name: 'Vitamin D Deficiency', icd10Code: 'E55.9', category: 'Endocrine' },
  { name: 'Iron Deficiency Anemia', icd10Code: 'D50.9', category: 'Hematology' },
  { name: 'Obesity', icd10Code: 'E66.9', category: 'Endocrine' },

  // Urinary & Renal
  { name: 'Urinary Tract Infection (UTI)', icd10Code: 'N39.0', category: 'Urinary' },
  { name: 'Acute Pyelonephritis', icd10Code: 'N10', category: 'Urinary' },
  { name: 'Nephrolithiasis (Renal Calculi / Kidney Stones)', icd10Code: 'N20.0', category: 'Urinary' },
  { name: 'Benign Prostatic Hyperplasia (BPH)', icd10Code: 'N40.0', category: 'Urinary' },
  { name: 'Chronic Kidney Disease (CKD)', icd10Code: 'N18.9', category: 'Urinary' },

  // Dermatology
  { name: 'Atopic Dermatitis (Eczema)', icd10Code: 'L20.9', category: 'Dermatology' },
  { name: 'Contact Dermatitis', icd10Code: 'L25.9', category: 'Dermatology' },
  { name: 'Urticaria (Hives)', icd10Code: 'L50.9', category: 'Dermatology' },
  { name: 'Tinea Corporis (Ringworm)', icd10Code: 'B35.4', category: 'Dermatology' },
  { name: 'Tinea Pedis (Athlete\'s Foot)', icd10Code: 'B35.3', category: 'Dermatology' },
  { name: 'Pityriasis Versicolor', icd10Code: 'B36.0', category: 'Dermatology' },
  { name: 'Scabies', icd10Code: 'B86', category: 'Dermatology' },
  { name: 'Acne Vulgaris', icd10Code: 'L70.0', category: 'Dermatology' },
  { name: 'Cellulitis', icd10Code: 'L03.90', category: 'Dermatology' },
  { name: 'Impetigo', icd10Code: 'L01.00', category: 'Dermatology' },
  { name: 'Cutaneous Abscess / Boil', icd10Code: 'L02.91', category: 'Dermatology' },
  { name: 'Psoriasis', icd10Code: 'L40.9', category: 'Dermatology' },
  { name: 'Seborrheic Dermatitis', icd10Code: 'L21.9', category: 'Dermatology' },

  // Musculoskeletal
  { name: 'Low Back Pain (Lumbago)', icd10Code: 'M54.50', category: 'Musculoskeletal' },
  { name: 'Sciatica', icd10Code: 'M54.30', category: 'Musculoskeletal' },
  { name: 'Neck Pain (Cervicalgia)', icd10Code: 'M54.2', category: 'Musculoskeletal' },
  { name: 'Osteoarthritis of Knee', icd10Code: 'M17.9', category: 'Musculoskeletal' },
  { name: 'Rheumatoid Arthritis', icd10Code: 'M06.9', category: 'Musculoskeletal' },
  { name: 'Muscle Strain / Sprain', icd10Code: 'T14.90', category: 'Musculoskeletal' },
  { name: 'Plantar Fasciitis', icd10Code: 'M72.2', category: 'Musculoskeletal' },
  { name: 'Frozen Shoulder (Adhesive Capsulitis)', icd10Code: 'M75.00', category: 'Musculoskeletal' },
  { name: 'Myalgia (Body Ache)', icd10Code: 'M79.10', category: 'Musculoskeletal' },

  // Neurology & Mental Health
  { name: 'Tension-Type Headache', icd10Code: 'G44.209', category: 'Neurology' },
  { name: 'Migraine', icd10Code: 'G43.909', category: 'Neurology' },
  { name: 'Benign Paroxysmal Positional Vertigo (BPPV)', icd10Code: 'H81.10', category: 'Neurology' },
  { name: 'Peripheral Neuropathy', icd10Code: 'G62.9', category: 'Neurology' },
  { name: 'Generalized Anxiety Disorder', icd10Code: 'F41.1', category: 'Mental Health' },
  { name: 'Depressive Episode', icd10Code: 'F32.9', category: 'Mental Health' },
  { name: 'Insomnia', icd10Code: 'G47.00', category: 'Neurology' },

  // ENT & Ophthalmology
  { name: 'Acute Otitis Media', icd10Code: 'H66.90', category: 'ENT' },
  { name: 'Otitis Externa', icd10Code: 'H60.90', category: 'ENT' },
  { name: 'Impacted Cerumen (Ear Wax)', icd10Code: 'H61.20', category: 'ENT' },
  { name: 'Acute Conjunctivitis', icd10Code: 'H10.30', category: 'Ophthalmology' },
  { name: 'Allergic Conjunctivitis', icd10Code: 'H10.45', category: 'Ophthalmology' },
  { name: 'Hordeolum (Stye)', icd10Code: 'H00.019', category: 'Ophthalmology' },
  { name: 'Dry Eye Syndrome', icd10Code: 'H04.129', category: 'Ophthalmology' },

  // Obstetrics, Gynaecology & Pediatrics
  { name: 'Dysmenorrhea', icd10Code: 'N94.6', category: 'Gynaecology' },
  { name: 'Abnormal Uterine Bleeding', icd10Code: 'N93.9', category: 'Gynaecology' },
  { name: 'Vaginal Candidiasis', icd10Code: 'B37.3', category: 'Gynaecology' },
  { name: 'Polycystic Ovary Syndrome (PCOS)', icd10Code: 'E28.2', category: 'Gynaecology' },
  { name: 'Antenatal Routine Checkup', icd10Code: 'Z34.90', category: 'Obstetrics' },
  { name: 'Pediatric Acute Diarrhea', icd10Code: 'A09', category: 'Pediatrics' },

  // General & Preventive
  { name: 'General Medical Examination / Health Checkup', icd10Code: 'Z00.00', category: 'General' },
  { name: 'Follow-up Examination', icd10Code: 'Z09', category: 'General' },
  { name: 'Minor Laceration / Superficial Wound', icd10Code: 'T14.8', category: 'General' },
  { name: 'Dehydration', icd10Code: 'E86.0', category: 'General' },
];

const chiefComplaints = [
  // General & Fever
  { name: 'Fever', category: 'General' },
  { name: 'Body Ache / Generalized Malaise', category: 'General' },
  { name: 'Fatigue / Weakness', category: 'General' },
  { name: 'Loss of Appetite', category: 'General' },
  { name: 'BP / Diabetes Follow-up', category: 'Follow-up' },
  { name: 'Medication Refill / Routine Checkup', category: 'Follow-up' },

  // Respiratory & ENT
  { name: 'Cough & Cold', category: 'Respiratory' },
  { name: 'Dry Cough', category: 'Respiratory' },
  { name: 'Productive Cough', category: 'Respiratory' },
  { name: 'Sore Throat', category: 'ENT' },
  { name: 'Runny / Blocked Nose', category: 'ENT' },
  { name: 'Shortness of Breath / Wheezing', category: 'Respiratory' },
  { name: 'Ear Pain / Discharge', category: 'ENT' },
  { name: 'Reduced Hearing / Ear Block', category: 'ENT' },

  // Gastrointestinal
  { name: 'Gastritis / Epigastric Burning', category: 'Gastrointestinal' },
  { name: 'Abdominal Pain / Cramps', category: 'Gastrointestinal' },
  { name: 'Nausea / Vomiting', category: 'Gastrointestinal' },
  { name: 'Loose Stools / Diarrhea', category: 'Gastrointestinal' },
  { name: 'Constipation', category: 'Gastrointestinal' },
  { name: 'Heartburn / Acid Reflux', category: 'Gastrointestinal' },

  // Neurology & Eye
  { name: 'Headache', category: 'Neurology' },
  { name: 'Dizziness / Vertigo', category: 'Neurology' },
  { name: 'Numbness / Tingling in Limbs', category: 'Neurology' },
  { name: 'Insomnia / Poor Sleep', category: 'Neurology' },
  { name: 'Red / Itchy Eyes', category: 'Ophthalmology' },
  { name: 'Blurred Vision', category: 'Ophthalmology' },

  // Cardiovascular & Urinary
  { name: 'Chest Pain / Discomfort', category: 'Cardiovascular' },
  { name: 'Palpitations', category: 'Cardiovascular' },
  { name: 'Leg Swelling (Edema)', category: 'Cardiovascular' },
  { name: 'Burning Micturition / Dysuria', category: 'Urinary' },
  { name: 'Increased Urinary Frequency', category: 'Urinary' },

  // Dermatology & Musculoskeletal
  { name: 'Skin Rash / Hives', category: 'Dermatology' },
  { name: 'Itching / Pruritus', category: 'Dermatology' },
  { name: 'Wound / Cut / Dressing', category: 'Dermatology' },
  { name: 'Low Back Pain', category: 'Musculoskeletal' },
  { name: 'Joint Pain / Knee Pain', category: 'Musculoskeletal' },
  { name: 'Neck / Shoulder Pain', category: 'Musculoskeletal' },
];

const examinationFindings = [
  // General & Vitals
  { name: 'Alert, oriented & cooperative', category: 'General' },
  { name: 'Afebrile', category: 'General' },
  { name: 'Febrile', category: 'General' },
  { name: 'Well hydrated', category: 'General' },
  { name: 'Mild dehydration', category: 'General' },
  { name: 'No pallor / icterus / cyanosis', category: 'General' },
  { name: 'Mild pallor present', category: 'General' },
  { name: 'No pedal edema', category: 'General' },
  { name: 'Bilateral pitting pedal edema present', category: 'General' },

  // ENT & Eye
  { name: 'Throat congested / erythematous', category: 'ENT' },
  { name: 'Tonsils enlarged with exudates', category: 'ENT' },
  { name: 'Nasal mucosa congested', category: 'ENT' },
  { name: 'Tympanic membrane intact & normal', category: 'ENT' },
  { name: 'Tympanic membrane hyperemic / bulging', category: 'ENT' },
  { name: 'Conjunctiva injected / hyperemic', category: 'Ophthalmology' },

  // Respiratory
  { name: 'Chest clear, bilateral equal air entry', category: 'Respiratory' },
  { name: 'Bilateral rhonchi / wheeze', category: 'Respiratory' },
  { name: 'Basal crepitations present', category: 'Respiratory' },
  { name: 'No respiratory distress', category: 'Respiratory' },

  // Cardiovascular
  { name: 'CVS: S1 S2 normal, no murmurs', category: 'Cardiovascular' },
  { name: 'Tachycardia present', category: 'Cardiovascular' },

  // Abdomen
  { name: 'Abdomen soft & non-tender', category: 'Gastrointestinal' },
  { name: 'Epigastric tenderness present', category: 'Gastrointestinal' },
  { name: 'Right iliac fossa tenderness', category: 'Gastrointestinal' },
  { name: 'Bowel sounds normal', category: 'Gastrointestinal' },

  // Skin, MSK & Neuro
  { name: 'Maculopapular / erythematous rash', category: 'Dermatology' },
  { name: 'Local tenderness & swelling present', category: 'Musculoskeletal' },
  { name: 'Range of motion restricted', category: 'Musculoskeletal' },
  { name: 'CNS: No focal neurological deficit', category: 'Neurology' },
  { name: 'Neck supple, no meningeal signs', category: 'Neurology' },
];

const banks = [
  { name: 'Cargills Bank PLC', logoUrl: '/banks/cargills-bank-logo.webp' },
  { name: 'Bank of Ceylon', logoUrl: '/banks/bank-of-ceylon-logo.png' },
  { name: "People's Bank", logoUrl: '/banks/peoples-bank-logo.jpeg' },
  { name: 'Hatton National Bank PLC', logoUrl: '/banks/hatton-national-bank-logo.png' },
  { name: 'Pan Asia Banking Corporation PLC', logoUrl: '/banks/pan-asia-bank-logo.jpeg' },
  { name: 'Sampath Bank PLC', logoUrl: '/banks/sampath-bank-logo.png' },
  { name: 'Seylan Bank PLC', logoUrl: '/banks/seylan-bank-logo.jpg' },
  { name: 'Nations Trust Bank PLC', logoUrl: '/banks/nations-trust-bank-logo.jpg' },
  { name: 'HSBC', logoUrl: '/banks/hsbc-bank-logo.jpg' },
  { name: 'National Development Bank PLC', logoUrl: '/banks/national-development-bank-plc-logo.jpg' },
  { name: 'Union Bank of Colombo PLC', logoUrl: '/banks/union-bank-of-colombo-logo.jpg' },
  { name: 'Commercial Bank of Ceylon PLC', logoUrl: '/banks/commercial-bank-logo.jpeg' },
];

function norm(name) {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

const pool = new pg.Pool({ connectionString: databaseUrl, max: 1 });
const client = await pool.connect();
try {
  for (const name of specializations) {
    await client.query(
      `INSERT INTO platform."Specialization"
        (id, name, "nameNormalized", active, "createdAt", "updatedAt")
       VALUES ($1,$2,$3,true,NOW(),NOW())
       ON CONFLICT ("nameNormalized") DO UPDATE SET name = EXCLUDED.name, active = true, "updatedAt" = NOW()`,
      [randomUUID(), name, norm(name)],
    );
  }
  for (const name of qualifications) {
    await client.query(
      `INSERT INTO platform."Qualification"
        (id, name, "nameNormalized", active, "createdAt", "updatedAt")
       VALUES ($1,$2,$3,true,NOW(),NOW())
       ON CONFLICT ("nameNormalized") DO UPDATE SET name = EXCLUDED.name, active = true, "updatedAt" = NOW()`,
      [randomUUID(), name, norm(name)],
    );
  }
  for (const cond of medicalConditions) {
    await client.query(
      `INSERT INTO platform."MedicalCondition"
        (id, name, "nameNormalized", "icd10Code", category, active, "createdAt", "updatedAt")
       VALUES ($1,$2,$3,$4,$5,true,NOW(),NOW())
       ON CONFLICT ("nameNormalized") DO UPDATE SET
         name = EXCLUDED.name,
         "icd10Code" = EXCLUDED."icd10Code",
         category = EXCLUDED.category,
         active = true,
         "updatedAt" = NOW()`,
      [randomUUID(), cond.name, norm(cond.name), cond.icd10Code ?? null, cond.category ?? null],
    );
  }
  for (const item of chiefComplaints) {
    await client.query(
      `INSERT INTO platform."ChiefComplaint"
        (id, name, "nameNormalized", category, active, "createdAt", "updatedAt")
       VALUES ($1,$2,$3,$4,true,NOW(),NOW())
       ON CONFLICT ("nameNormalized") DO UPDATE SET
         name = EXCLUDED.name,
         category = EXCLUDED.category,
         active = true,
         "updatedAt" = NOW()`,
      [randomUUID(), item.name, norm(item.name), item.category ?? null],
    );
  }
  for (const item of examinationFindings) {
    await client.query(
      `INSERT INTO platform."ExaminationFinding"
        (id, name, "nameNormalized", category, active, "createdAt", "updatedAt")
       VALUES ($1,$2,$3,$4,true,NOW(),NOW())
       ON CONFLICT ("nameNormalized") DO UPDATE SET
         name = EXCLUDED.name,
         category = EXCLUDED.category,
         active = true,
         "updatedAt" = NOW()`,
      [randomUUID(), item.name, norm(item.name), item.category ?? null],
    );
  }
  for (const bank of banks) {
    await client.query(
      `INSERT INTO platform."Bank"
        (id, name, "nameNormalized", "logoUrl", active, "createdAt", "updatedAt")
       VALUES ($1,$2,$3,$4,true,NOW(),NOW())
       ON CONFLICT ("nameNormalized") DO UPDATE SET
         name = EXCLUDED.name,
         "logoUrl" = EXCLUDED."logoUrl",
         active = true,
         "updatedAt" = NOW()`,
      [randomUUID(), bank.name, norm(bank.name), bank.logoUrl],
    );
  }
  console.log(
    `Seeded ${specializations.length} specializations, ${qualifications.length} qualifications, ${medicalConditions.length} medical conditions, ${chiefComplaints.length} chief complaints, ${examinationFindings.length} examination findings, and ${banks.length} banks`,
  );
} finally {
  client.release();
  await pool.end();
}
