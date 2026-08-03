-- AlterTable
ALTER TABLE "CampSite" ADD COLUMN "verifiedAt" DATETIME;
ALTER TABLE "CampSite" ADD COLUMN "verifiedDistanceKm" REAL;
ALTER TABLE "CampSite" ADD COLUMN "verifiedDurationMinutes" REAL;
ALTER TABLE "CampSite" ADD COLUMN "verifiedFromIcName" TEXT;
ALTER TABLE "CampSite" ADD COLUMN "verifiedRouteLabel" TEXT;
ALTER TABLE "CampSite" ADD COLUMN "verifiedToIcName" TEXT;
ALTER TABLE "CampSite" ADD COLUMN "verifiedTollYen" REAL;
