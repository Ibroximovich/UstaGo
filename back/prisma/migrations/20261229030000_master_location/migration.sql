ALTER TABLE "master_profiles"
  ADD COLUMN "location_lat" DOUBLE PRECISION,
  ADD COLUMN "location_lng" DOUBLE PRECISION,
  ADD CONSTRAINT "master_location_pair" CHECK (
    ("location_lat" IS NULL AND "location_lng" IS NULL) OR
    ("location_lat" IS NOT NULL AND "location_lng" IS NOT NULL
      AND "location_lat" BETWEEN -90 AND 90 AND "location_lng" BETWEEN -180 AND 180)
  );
