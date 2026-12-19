-- CreateTable
CREATE TABLE "Sperrpruefung" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "patientId" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'offen',
    "anzahl" INTEGER NOT NULL,
    "ausgeloestAm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "entschiedenAm" DATETIME,
    CONSTRAINT "Sperrpruefung_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Sperrpruefung_status_idx" ON "Sperrpruefung"("status");

-- CreateIndex
CREATE INDEX "Sperrpruefung_patientId_idx" ON "Sperrpruefung"("patientId");
