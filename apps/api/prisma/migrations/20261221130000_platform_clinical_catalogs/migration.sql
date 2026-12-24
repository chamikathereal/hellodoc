-- CreateTable
CREATE TABLE IF NOT EXISTS "platform"."ChiefComplaint" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "nameNormalized" TEXT NOT NULL,
    "category" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChiefComplaint_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ChiefComplaint_nameNormalized_key" ON "platform"."ChiefComplaint"("nameNormalized");
CREATE INDEX IF NOT EXISTS "ChiefComplaint_active_idx" ON "platform"."ChiefComplaint"("active");
CREATE INDEX IF NOT EXISTS "ChiefComplaint_name_idx" ON "platform"."ChiefComplaint"("name");

-- CreateTable
CREATE TABLE IF NOT EXISTS "platform"."ExaminationFinding" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "nameNormalized" TEXT NOT NULL,
    "category" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExaminationFinding_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ExaminationFinding_nameNormalized_key" ON "platform"."ExaminationFinding"("nameNormalized");
CREATE INDEX IF NOT EXISTS "ExaminationFinding_active_idx" ON "platform"."ExaminationFinding"("active");
CREATE INDEX IF NOT EXISTS "ExaminationFinding_name_idx" ON "platform"."ExaminationFinding"("name");
