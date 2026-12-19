import type { Db } from "./prisma";

/**
 * Verbindung zur Praxissoftware, dem führenden System (BR5, Nachr. 15).
 * Ohne echte Schnittstelle steht der Zustand in der Datenbank und lässt sich im Praxisbereich umschalten.
 */
export async function pvsVerbunden(db: Db): Promise<boolean> {
  const status = await db.praxissoftware.findUnique({ where: { id: 1 } });
  return status?.verbunden ?? true;
}

/** Fällt die Verbindung aus, werden offene Reservierungen verworfen. Nichts wird gemerkt und später nachgetragen. */
export async function setzePvsVerbindung(db: Db, verbunden: boolean, jetzt: Date): Promise<void> {
  await db.$transaction(async (tx) => {
    await tx.praxissoftware.upsert({
      where: { id: 1 },
      create: { id: 1, verbunden, geaendertAm: jetzt },
      update: { verbunden, geaendertAm: jetzt },
    });
    if (!verbunden) await tx.reservierung.deleteMany();
  });
}
