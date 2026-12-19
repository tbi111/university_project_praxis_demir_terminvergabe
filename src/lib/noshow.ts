import type { Db } from "./prisma";

// BR4 / W1: Zählen und Markieren laufen automatisch, die Sperre setzt nur die MFA von Hand.
export const NOSHOW_GRENZE = 3;

/** Beginn des Zwölf-Monats-Fensters, das am angegebenen Zeitpunkt endet. */
export function fensterBeginn(bis: Date): Date {
  const von = new Date(bis);
  von.setUTCFullYear(von.getUTCFullYear() - 1);
  return von;
}

/** No-Shows einer Person in den zwölf Monaten bis einschließlich `bis`. */
export function noShowsImFenster(db: Db, patientId: number, bis: Date) {
  return db.termin.findMany({
    where: { patientId, status: "no_show", beginn: { gt: fensterBeginn(bis), lte: bis } },
    include: { terminart: true, arzt: true },
    orderBy: { beginn: "asc" },
  });
}

export type MarkierErgebnis =
  | { ok: true; anzahl: number; pruefungAngelegt: boolean }
  | { ok: false; grund: "nicht_gefunden" | "noch_nicht_vorbei" | "falscher_status" };

/** Die MFA markiert einen vergangenen, gebuchten Termin als nicht erschienen. */
export async function markiereNoShow(db: Db, terminId: number, jetzt: Date): Promise<MarkierErgebnis> {
  return db.$transaction(async (tx) => {
    const termin = await tx.termin.findUnique({ where: { id: terminId }, include: { patient: true } });
    if (!termin) return { ok: false, grund: "nicht_gefunden" } as const;
    if (termin.status !== "gebucht") return { ok: false, grund: "falscher_status" } as const;
    if (termin.beginn > jetzt) return { ok: false, grund: "noch_nicht_vorbei" } as const;

    await tx.termin.update({ where: { id: terminId }, data: { status: "no_show" } });
    const anzahl = (await noShowsImFenster(tx as Db, termin.patientId, termin.beginn)).length;

    // Schon gesperrte Personen und Fälle, die noch offen sind, bekommen keinen zweiten Fall.
    let pruefungAngelegt = false;
    if (anzahl >= NOSHOW_GRENZE && !termin.patient.onlineGesperrt) {
      const offen = await tx.sperrpruefung.findFirst({ where: { patientId: termin.patientId, status: "offen" } });
      if (!offen) {
        await tx.sperrpruefung.create({ data: { patientId: termin.patientId, anzahl, ausgeloestAm: jetzt } });
        pruefungAngelegt = true;
      }
    }
    return { ok: true, anzahl, pruefungAngelegt } as const;
  });
}

/** Eine Markierung zurücknehmen (Versehen). Ein offener Fall, der danach nicht mehr stimmt, verschwindet. */
export async function nimmNoShowZurueck(db: Db, terminId: number): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const termin = await tx.termin.findUnique({ where: { id: terminId } });
    if (!termin || termin.status !== "no_show") return false;
    // Wurde für das Rezept schon neu gebucht, gäbe es sonst zwei Abholtermine (F-009)
    if (termin.rezeptId !== null && (await tx.termin.count({ where: { rezeptId: termin.rezeptId, status: { in: ["gebucht", "wahrgenommen"] } } })) > 0) return false;
    await tx.termin.update({ where: { id: terminId }, data: { status: "gebucht" } });

    const letzter = await tx.termin.findFirst({ where: { patientId: termin.patientId, status: "no_show" }, orderBy: { beginn: "desc" } });
    const anzahl = letzter ? (await noShowsImFenster(tx as Db, termin.patientId, letzter.beginn)).length : 0;
    if (anzahl < NOSHOW_GRENZE) await tx.sperrpruefung.deleteMany({ where: { patientId: termin.patientId, status: "offen" } });
    return true;
  });
}

/** Die MFA setzt den Termin auf "wahrgenommen" oder nimmt das wieder zurück. */
export async function markiereWahrgenommen(db: Db, terminId: number, jetzt: Date): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const { count } = await tx.termin.updateMany({ where: { id: terminId, status: "gebucht", beginn: { lte: jetzt } }, data: { status: "wahrgenommen" } });
    if (count !== 1) return false;
    // Wer zur Rezept-Abholung da war, hat das Rezept abgeholt (F-009)
    const { rezeptId } = await tx.termin.findUniqueOrThrow({ where: { id: terminId } });
    if (rezeptId !== null) await tx.wiederholungsrezept.updateMany({ where: { id: rezeptId, status: "freigegeben" }, data: { status: "abgeholt" } });
    return true;
  });
}

/** Entscheidung der MFA zu einem offenen Fall: sperren oder verwerfen. */
export async function entscheideSperre(db: Db, pruefungId: number, sperren: boolean, jetzt: Date): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const { count } = await tx.sperrpruefung.updateMany({
      where: { id: pruefungId, status: "offen" },
      data: { status: sperren ? "gesperrt" : "verworfen", entschiedenAm: jetzt },
    });
    if (count !== 1) return false;
    if (sperren) {
      const fall = await tx.sperrpruefung.findUniqueOrThrow({ where: { id: pruefungId } });
      await tx.patient.update({ where: { id: fall.patientId }, data: { onlineGesperrt: true } });
    }
    return true;
  });
}

/** Offene Fälle mit den No-Shows, auf denen sie beruhen. */
export async function offenePruefungen(db: Db) {
  const faelle = await db.sperrpruefung.findMany({ where: { status: "offen" }, include: { patient: true }, orderBy: { ausgeloestAm: "asc" } });
  return Promise.all(
    faelle.map(async (f) => {
      const letzter = await db.termin.findFirst({ where: { patientId: f.patientId, status: "no_show" }, orderBy: { beginn: "desc" } });
      return { ...f, noShows: letzter ? await noShowsImFenster(db, f.patientId, letzter.beginn) : [] };
    }),
  );
}

export function anzahlOffenePruefungen(db: Db) {
  return db.sperrpruefung.count({ where: { status: "offen" } });
}

/** Bereits entschiedene Fälle, neueste zuerst (Nachvollziehbarkeit). */
export function entschiedenePruefungen(db: Db, anzahl = 10) {
  return db.sperrpruefung.findMany({ where: { status: { not: "offen" } }, include: { patient: true }, orderBy: { entschiedenAm: "desc" }, take: anzahl });
}
