-- CreateTable
CREATE TABLE IF NOT EXISTS "platform"."Bank" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "nameNormalized" TEXT NOT NULL,
    "logoUrl" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Bank_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Bank_nameNormalized_key" ON "platform"."Bank"("nameNormalized");
CREATE INDEX IF NOT EXISTS "Bank_active_idx" ON "platform"."Bank"("active");
CREATE INDEX IF NOT EXISTS "Bank_name_idx" ON "platform"."Bank"("name");

-- Seed Sri Lankan banks with logos
INSERT INTO "platform"."Bank" ("name", "nameNormalized", "logoUrl", "active")
VALUES
  ('Cargills Bank PLC', 'cargills bank plc', '/banks/cargills-bank-logo.webp', true),
  ('Bank of Ceylon', 'bank of ceylon', '/banks/bank-of-ceylon-logo.png', true),
  ('People''s Bank', 'people''s bank', '/banks/peoples-bank-logo.jpeg', true),
  ('Hatton National Bank PLC', 'hatton national bank plc', '/banks/hatton-national-bank-logo.png', true),
  ('Pan Asia Banking Corporation PLC', 'pan asia banking corporation plc', '/banks/pan-asia-bank-logo.jpeg', true),
  ('Sampath Bank PLC', 'sampath bank plc', '/banks/sampath-bank-logo.png', true),
  ('Seylan Bank PLC', 'seylan bank plc', '/banks/seylan-bank-logo.jpg', true),
  ('Nations Trust Bank PLC', 'nations trust bank plc', '/banks/nations-trust-bank-logo.jpg', true),
  ('HSBC', 'hsbc', '/banks/hsbc-bank-logo.jpg', true),
  ('National Development Bank PLC', 'national development bank plc', '/banks/national-development-bank-plc-logo.jpg', true),
  ('Union Bank of Colombo PLC', 'union bank of colombo plc', '/banks/union-bank-of-colombo-logo.jpg', true),
  ('Commercial Bank of Ceylon PLC', 'commercial bank of ceylon plc', '/banks/commercial-bank-logo.jpeg', true)
ON CONFLICT ("nameNormalized") DO UPDATE SET
  "name" = EXCLUDED."name",
  "logoUrl" = EXCLUDED."logoUrl",
  "active" = true,
  "updatedAt" = NOW();
