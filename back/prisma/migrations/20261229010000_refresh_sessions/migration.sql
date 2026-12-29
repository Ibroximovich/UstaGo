BEGIN;
ALTER TABLE refresh_tokens ADD COLUMN session_id UUID;
-- Each previously issued refresh token remains independent.
UPDATE refresh_tokens SET session_id = id;
ALTER TABLE refresh_tokens ALTER COLUMN session_id SET NOT NULL;
CREATE INDEX refresh_tokens_session_id_idx ON refresh_tokens(session_id);
CREATE UNIQUE INDEX refresh_tokens_one_live_per_session ON refresh_tokens(session_id) WHERE revoked_at IS NULL;
COMMIT;
