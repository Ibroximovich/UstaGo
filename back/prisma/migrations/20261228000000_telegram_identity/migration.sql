BEGIN;
CREATE TYPE "AccountMode" AS ENUM ('CLIENT', 'MASTER');
CREATE TYPE "PhoneVerificationMethod" AS ENUM ('TELEGRAM_CONTACT');

-- Legacy accounts keep their role and credentials. A phone match alone is not proof.
ALTER TABLE "users"
  ADD COLUMN "preferred_mode" "AccountMode",
  ADD COLUMN "phone_verified_at" TIMESTAMP(3),
  ADD COLUMN "phone_verification_method" "PhoneVerificationMethod",
  ADD CONSTRAINT "phone_verification_complete" CHECK (
    ("phone_verified_at" IS NULL AND "phone_verification_method" IS NULL) OR
    ("phone_verified_at" IS NOT NULL AND "phone_verification_method" IS NOT NULL
      AND "telegram_id" IS NOT NULL AND "role" <> 'ADMIN')
  );

CREATE TABLE "telegram_links" (
  "telegram_id" VARCHAR(64) PRIMARY KEY,
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "phone" VARCHAR(20) NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "telegram_links_expires_at_idx" ON "telegram_links"("expires_at");

CREATE TABLE "telegram_updates" (
  "update_id" BIGINT PRIMARY KEY,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
COMMIT;
