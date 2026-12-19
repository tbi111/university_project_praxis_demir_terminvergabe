-- CreateTable
CREATE TABLE "Fragebogen" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "terminartId" INTEGER NOT NULL,
    "titel" TEXT NOT NULL,
    "fragen" JSONB NOT NULL,
    CONSTRAINT "Fragebogen_terminartId_fkey" FOREIGN KEY ("terminartId") REFERENCES "Terminart" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Fragebogenantwort" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "terminId" INTEGER NOT NULL,
    "fragebogenId" INTEGER NOT NULL,
    "antworten" JSONB NOT NULL,
    "erstelltAm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" DATETIME,
    CONSTRAINT "Fragebogenantwort_terminId_fkey" FOREIGN KEY ("terminId") REFERENCES "Termin" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Fragebogenantwort_fragebogenId_fkey" FOREIGN KEY ("fragebogenId") REFERENCES "Fragebogen" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Fragebogen_terminartId_key" ON "Fragebogen"("terminartId");

-- CreateIndex
CREATE UNIQUE INDEX "Fragebogenantwort_terminId_key" ON "Fragebogenantwort"("terminId");
