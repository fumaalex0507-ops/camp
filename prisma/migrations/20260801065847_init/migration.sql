-- CreateTable
CREATE TABLE "Settings" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "homeName" TEXT NOT NULL DEFAULT 'マイホーム',
    "homeAddress" TEXT NOT NULL DEFAULT '',
    "homeLat" REAL NOT NULL,
    "homeLng" REAL NOT NULL,
    "fuelEfficiency" REAL NOT NULL DEFAULT 15,
    "fuelPrice" REAL NOT NULL DEFAULT 170,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "CampSite" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "prefecture" TEXT,
    "address" TEXT,
    "lat" REAL NOT NULL,
    "lng" REAL NOT NULL,
    "pricePerNight" REAL,
    "website" TEXT,
    "phone" TEXT,
    "description" TEXT,
    "tags" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "VisitLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "campSiteId" TEXT NOT NULL,
    "visitDate" DATETIME NOT NULL,
    "nights" INTEGER NOT NULL DEFAULT 1,
    "totalCost" REAL,
    "tollCost" REAL,
    "fuelCost" REAL,
    "weatherNote" TEXT,
    "rating" INTEGER,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VisitLog_campSiteId_fkey" FOREIGN KEY ("campSiteId") REFERENCES "CampSite" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Checklist" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "campSiteId" TEXT,
    "name" TEXT NOT NULL DEFAULT '持ち物チェックリスト',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Checklist_campSiteId_fkey" FOREIGN KEY ("campSiteId") REFERENCES "CampSite" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ChecklistItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "checklistId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "checked" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "ChecklistItem_checklistId_fkey" FOREIGN KEY ("checklistId") REFERENCES "Checklist" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Memo" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "campSiteId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Memo_campSiteId_fkey" FOREIGN KEY ("campSiteId") REFERENCES "CampSite" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "IcMaster" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "routeName" TEXT NOT NULL,
    "lat" REAL NOT NULL,
    "lng" REAL NOT NULL
);

-- CreateTable
CREATE TABLE "TollFare" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fromIcId" TEXT NOT NULL,
    "toIcId" TEXT NOT NULL,
    "normalFare" INTEGER NOT NULL,
    "holidayFare" INTEGER,
    "distanceKm" REAL,
    "source" TEXT NOT NULL DEFAULT 'NEXCO公式PDF',
    CONSTRAINT "TollFare_fromIcId_fkey" FOREIGN KEY ("fromIcId") REFERENCES "IcMaster" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TollFare_toIcId_fkey" FOREIGN KEY ("toIcId") REFERENCES "IcMaster" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "TollFare_fromIcId_toIcId_key" ON "TollFare"("fromIcId", "toIcId");
