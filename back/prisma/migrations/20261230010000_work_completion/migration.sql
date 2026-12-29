BEGIN;
CREATE TYPE "CompletionMode" AS ENUM ('CLIENT','AUTO');
CREATE TYPE "WorkStop" AS ENUM ('NO_SHOW','UNABLE');
CREATE TYPE "ComplaintStatus" AS ENUM ('OPEN','RESOLVED');
CREATE TYPE "ComplaintReason" AS ENUM ('NO_SHOW','QUALITY','PRICE','CLIENT_ISSUE','CONDUCT','OTHER');
ALTER TABLE orders
  ADD COLUMN finish_requested_at TIMESTAMP(3),
  ADD COLUMN objected_at TIMESTAMP(3),
  ADD COLUMN continued_at TIMESTAMP(3),
  ADD COLUMN work_stop "WorkStop",
  ADD COLUMN completed_at TIMESTAMP(3),
  ADD COLUMN completion_mode "CompletionMode",
  ADD COLUMN restarted_from_id UUID REFERENCES orders(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD COLUMN excluded_master_ids UUID[] NOT NULL DEFAULT ARRAY[]::uuid[];
CREATE UNIQUE INDEX orders_restarted_from_id_key ON orders(restarted_from_id);
CREATE INDEX orders_status_finish_requested_at_idx ON orders(status,finish_requested_at);
CREATE TABLE complaints (
  id UUID PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  reason "ComplaintReason" NOT NULL,
  comment VARCHAR(500),
  status "ComplaintStatus" NOT NULL DEFAULT 'OPEN',
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at TIMESTAMP(3),
  resolved_by_id UUID REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  admin_note VARCHAR(500)
);
CREATE INDEX complaints_order_id_status_idx ON complaints(order_id,status);
CREATE INDEX complaints_created_at_idx ON complaints(created_at);
CREATE UNIQUE INDEX complaints_one_open_per_reporter ON complaints(order_id,reporter_id) WHERE status='OPEN';
COMMIT;
