-- AlterTable
ALTER TABLE "CampSite" ADD COLUMN "feeNotes" TEXT;
ALTER TABLE "CampSite" ADD COLUMN "feeScrapedAt" DATETIME;
ALTER TABLE "CampSite" ADD COLUMN "sitePriceAutoYen" REAL;
ALTER TABLE "CampSite" ADD COLUMN "sitePriceFreeYen" REAL;
