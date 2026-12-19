-- CreateTable
CREATE TABLE "Wiederholungsrezept" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "patientId" INTEGER NOT NULL,
    "medikament" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'beantragt',
    "beantragtAm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "freigegebenAm" DATETIME,
    "freigegebenVonId" INTEGER,
    CONSTRAINT "Wiederholungsrezept_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Wiederholungsrezept_freigegebenVonId_fkey" FOREIGN KEY ("freigegebenVonId") REFERENCES "Arzt" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Reservierung" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "patientId" INTEGER NOT NULL,
    "arztId" INTEGER NOT NULL,
    "terminartId" INTEGER NOT NULL,
    "beginn" DATETIME NOT NULL,
    "ende" DATETIME NOT NULL,
    "ablaufAm" DATETIME NOT NULL,
    "rezeptId" INTEGER,
    CONSTRAINT "Reservierung_rezeptId_fkey" FOREIGN KEY ("rezeptId") REFERENCES "Wiederholungsrezept" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Reservierung_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Reservierung_arztId_fkey" FOREIGN KEY ("arztId") REFERENCES "Arzt" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Reservierung_terminartId_fkey" FOREIGN KEY ("terminartId") REFERENCES "Terminart" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Reservierung" ("ablaufAm", "arztId", "beginn", "ende", "id", "patientId", "terminartId") SELECT "ablaufAm", "arztId", "beginn", "ende", "id", "patientId", "terminartId" FROM "Reservierung";
DROP TABLE "Reservierung";
ALTER TABLE "new_Reservierung" RENAME TO "Reservierung";
CREATE INDEX "Reservierung_arztId_beginn_idx" ON "Reservierung"("arztId", "beginn");
CREATE TABLE "new_Termin" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "patientId" INTEGER NOT NULL,
    "arztId" INTEGER NOT NULL,
    "terminartId" INTEGER NOT NULL,
    "beginn" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'gebucht',
    "quelle" TEXT NOT NULL DEFAULT 'online',
    "erstelltAm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "abgesagtAm" DATETIME,
    "abgesagtUeber" TEXT,
    "rezeptId" INTEGER,
    CONSTRAINT "Termin_rezeptId_fkey" FOREIGN KEY ("rezeptId") REFERENCES "Wiederholungsrezept" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Termin_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Termin_arztId_fkey" FOREIGN KEY ("arztId") REFERENCES "Arzt" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Termin_terminartId_fkey" FOREIGN KEY ("terminartId") REFERENCES "Terminart" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Termin" ("abgesagtAm", "abgesagtUeber", "arztId", "beginn", "erstelltAm", "id", "patientId", "quelle", "status", "terminartId") SELECT "abgesagtAm", "abgesagtUeber", "arztId", "beginn", "erstelltAm", "id", "patientId", "quelle", "status", "terminartId" FROM "Termin";
DROP TABLE "Termin";
ALTER TABLE "new_Termin" RENAME TO "Termin";
CREATE INDEX "Termin_arztId_beginn_idx" ON "Termin"("arztId", "beginn");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "Wiederholungsrezept_patientId_idx" ON "Wiederholungsrezept"("patientId");

-- CreateIndex
CREATE INDEX "Wiederholungsrezept_status_idx" ON "Wiederholungsrezept"("status");
