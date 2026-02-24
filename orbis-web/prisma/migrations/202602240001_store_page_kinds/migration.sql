-- CreateEnum
CREATE TYPE "PageKind" AS ENUM ('STORE_HOME', 'STORE_CATEGORY', 'STORE_PACKAGE', 'POLICY', 'SUPPORT');

-- AlterTable
ALTER TABLE "Page" ADD COLUMN "kind" "PageKind" NOT NULL DEFAULT 'STORE_HOME';

-- CreateIndex
CREATE INDEX "Page_kind_idx" ON "Page"("kind");
