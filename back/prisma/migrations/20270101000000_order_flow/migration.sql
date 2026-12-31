BEGIN;
ALTER TABLE orders
  ADD COLUMN share_location boolean NOT NULL DEFAULT false,
  ADD COLUMN landmark varchar(240),
  ADD COLUMN requested_at timestamp(3),
  ADD COLUMN scheduled_at timestamp(3),
  ADD COLUMN work_revision integer NOT NULL DEFAULT 0,
  ADD COLUMN prompt_at timestamp(3),
  ADD COLUMN follow_ups integer NOT NULL DEFAULT 0,
  ADD COLUMN attention text,
  ADD COLUMN reminded_at timestamp(3);
ALTER TABLE offers ADD COLUMN scheduled_at timestamp(3);
ALTER TABLE moderation_notices ADD COLUMN event_key text NOT NULL DEFAULT '',
  ADD COLUMN challenge text, ADD COLUMN challenge_until timestamp(3);
CREATE UNIQUE INDEX notice_event_key ON moderation_notices(order_id, recipient_id, kind, event_key);
DROP INDEX moderation_notices_order_id_recipient_id_kind_key;
-- Preserve past bids but close any that can no longer be accepted.
UPDATE offers f SET status='REJECTED' FROM orders o
 WHERE f.order_id=o.id AND f.status='PENDING' AND o.status IN ('EXPIRED','CANCELLED');
COMMIT;
