-- PostgreSQL must commit the enum extension before DRAFT can be used.
BEGIN;
ALTER TYPE "VerificationStatus" ADD VALUE IF NOT EXISTS 'DRAFT' BEFORE 'PENDING';
COMMIT;

BEGIN;
ALTER TABLE master_profiles
  ALTER COLUMN verification_status SET DEFAULT 'DRAFT',
  ALTER COLUMN is_available SET DEFAULT false,
  ADD COLUMN submitted_at TIMESTAMP(3),
  ADD COLUMN experience_provided BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN moderation_reason VARCHAR(500),
  ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;

-- Stage 2B.1 created PENDING on first mode switch, without a submission.
UPDATE master_profiles SET experience_provided = true
WHERE experience_years > 0 OR verification_status = 'APPROVED';
UPDATE master_profiles SET verification_status = 'DRAFT', is_available = false
WHERE verification_status = 'PENDING';
UPDATE master_profiles SET is_available = false WHERE verification_status IN ('BLOCKED','REJECTED');
CREATE INDEX master_profiles_verification_status_submitted_at_idx ON master_profiles(verification_status, submitted_at);

CREATE TABLE moderation_decisions (
  id UUID PRIMARY KEY,
  profile_id UUID NOT NULL REFERENCES master_profiles(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  admin_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  previous_status "VerificationStatus" NOT NULL,
  new_status "VerificationStatus" NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('APPROVED','REJECTED','BLOCKED','UNBLOCKED')),
  reason VARCHAR(500),
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revision INTEGER NOT NULL,
  CHECK (action NOT IN ('REJECTED','BLOCKED') OR (reason IS NOT NULL AND length(trim(reason)) > 0))
);
CREATE UNIQUE INDEX moderation_decisions_profile_id_revision_key ON moderation_decisions(profile_id, revision);

CREATE TABLE moderation_notices (
  id UUID PRIMARY KEY,
  profile_id UUID NOT NULL REFERENCES master_profiles(id) ON DELETE CASCADE ON UPDATE CASCADE,
  revision INTEGER NOT NULL,
  kind TEXT NOT NULL,
  message TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_at TIMESTAMP(3),
  cancelled_at TIMESTAMP(3),
  last_error TEXT
);
CREATE UNIQUE INDEX moderation_notices_profile_id_revision_kind_key ON moderation_notices(profile_id, revision, kind);
CREATE INDEX moderation_notices_sent_at_cancelled_at_next_attempt_at_idx ON moderation_notices(sent_at, cancelled_at, next_attempt_at);
COMMIT;
