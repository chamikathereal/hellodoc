-- CreateTable
CREATE TABLE IF NOT EXISTS "platform"."MedicalCondition" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "nameNormalized" TEXT NOT NULL,
    "icd10Code" TEXT,
    "category" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MedicalCondition_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "MedicalCondition_nameNormalized_key" ON "platform"."MedicalCondition"("nameNormalized");
CREATE INDEX IF NOT EXISTS "MedicalCondition_active_idx" ON "platform"."MedicalCondition"("active");
CREATE INDEX IF NOT EXISTS "MedicalCondition_name_idx" ON "platform"."MedicalCondition"("name");
CREATE INDEX IF NOT EXISTS "MedicalCondition_icd10Code_idx" ON "platform"."MedicalCondition"("icd10Code");
