-- AlterTable
ALTER TABLE "Arzt" ADD COLUMN "passwortHash" TEXT;

-- CreateTable
CREATE TABLE "Notiz" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "terminId" INTEGER NOT NULL,
    "typ" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "erstelltAm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verfasserId" INTEGER,
    CONSTRAINT "Notiz_terminId_fkey" FOREIGN KEY ("terminId") REFERENCES "Termin" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Notiz_verfasserId_fkey" FOREIGN KEY ("verfasserId") REFERENCES "Arzt" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Notiz_terminId_idx" ON "Notiz"("terminId");
