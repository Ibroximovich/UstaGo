BEGIN;
CREATE TYPE "OrderType" AS ENUM ('BROADCAST','DIRECT');
CREATE TYPE "DirectResult" AS ENUM ('MASTER_DECLINED','CLIENT_DECLINED','WITHDRAWN');
ALTER TABLE orders
  ADD COLUMN type "OrderType" NOT NULL DEFAULT 'BROADCAST',
  ADD COLUMN target_master_id UUID REFERENCES master_profiles(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD COLUMN previous_master_id UUID,
  ADD COLUMN direct_result "DirectResult",
  ADD CONSTRAINT order_target CHECK (
    (type='DIRECT' AND target_master_id IS NOT NULL AND previous_master_id IS NULL AND max_offers=1)
    OR (type='BROADCAST' AND target_master_id IS NULL)
  );
CREATE INDEX orders_type_status_created_at_idx ON orders(type,status,created_at);
COMMIT;
