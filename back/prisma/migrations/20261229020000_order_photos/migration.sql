BEGIN;
ALTER TABLE "orders" ADD COLUMN "request_id" UUID;
CREATE UNIQUE INDEX "orders_client_id_request_id_key" ON "orders"("client_id", "request_id");

CREATE TABLE "order_photos" (
  "id" UUID PRIMARY KEY,
  "order_id" UUID NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "data" BYTEA NOT NULL
);
CREATE INDEX "order_photos_order_id_idx" ON "order_photos"("order_id");
COMMIT;
