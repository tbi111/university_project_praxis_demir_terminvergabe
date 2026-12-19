-- CreateTable
CREATE TABLE "Nachricht" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "patientId" INTEGER NOT NULL,
    "terminId" INTEGER,
    "art" TEXT NOT NULL,
    "kanal" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'bereit',
    "erstelltAm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "versendetAm" DATETIME,
    CONSTRAINT "Nachricht_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Nachricht_terminId_fkey" FOREIGN KEY ("terminId") REFERENCES "Termin" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Nachricht_status_kanal_idx" ON "Nachricht"("status", "kanal");

-- CreateIndex
CREATE INDEX "Nachricht_terminId_art_idx" ON "Nachricht"("terminId", "art");
