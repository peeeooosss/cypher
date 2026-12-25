ALTER TABLE "DancerScore" ADD COLUMN "criteria" JSONB;

ALTER TABLE "User" ADD COLUMN "credentialsVersion" INTEGER NOT NULL DEFAULT 0;

UPDATE "User" SET "phone" = '+91' || "phone" WHERE "phone" ~ '^[0-9]{10}$';
UPDATE "User" SET "whatsappNumber" = '+91' || "whatsappNumber" WHERE "whatsappNumber" ~ '^[0-9]{10}$';
