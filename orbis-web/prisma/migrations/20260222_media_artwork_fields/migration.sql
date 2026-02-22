-- Milestone 5 artwork metadata fields for media assets
ALTER TABLE "Media"
  ADD COLUMN IF NOT EXISTS "assetType" TEXT NOT NULL DEFAULT 'image',
  ADD COLUMN IF NOT EXISTS "tags" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "relatedProductKey" TEXT,
  ADD COLUMN IF NOT EXISTS "relatedCategory" TEXT,
  ADD COLUMN IF NOT EXISTS "focalX" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
  ADD COLUMN IF NOT EXISTS "focalY" DOUBLE PRECISION NOT NULL DEFAULT 0.5;

CREATE INDEX IF NOT EXISTS "Media_assetType_idx" ON "Media" ("assetType");
CREATE INDEX IF NOT EXISTS "Media_relatedCategory_idx" ON "Media" ("relatedCategory");
CREATE INDEX IF NOT EXISTS "Media_relatedProductKey_idx" ON "Media" ("relatedProductKey");
