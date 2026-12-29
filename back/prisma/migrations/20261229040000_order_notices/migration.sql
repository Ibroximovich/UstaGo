BEGIN;
ALTER TABLE orders ADD COLUMN share_contact BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE offers ADD COLUMN share_phone BOOLEAN NOT NULL DEFAULT false;
-- Reuse the existing durable outbox. Old profile events keep their keys and delivery state.
ALTER TABLE moderation_notices
  ALTER COLUMN profile_id DROP NOT NULL,
  ADD COLUMN order_id UUID REFERENCES orders(id) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD COLUMN recipient_id UUID REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD COLUMN chat_id VARCHAR(64),
  ADD COLUMN message_id INTEGER,
  ADD CONSTRAINT notice_target CHECK (
    (profile_id IS NOT NULL AND order_id IS NULL AND recipient_id IS NULL) OR
    (profile_id IS NULL AND order_id IS NOT NULL AND recipient_id IS NOT NULL)
  );
CREATE UNIQUE INDEX moderation_notices_order_id_recipient_id_kind_key
  ON moderation_notices(order_id, recipient_id, kind);
COMMIT;
