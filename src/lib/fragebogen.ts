import { ladeOnlinePatient } from "./buchung";
import { ANTWORT_MAX, type Antwort, type Frage } from "./fragebogen-typen";
import type { Db } from "./prisma";

// Freiwilliger Fragebogen nach der Online-Buchung (F-010, Nachr. 16, 17).
// Wer die Antworten in der Praxis lesen darf, steht in rechte.ts.

export type { Antwort, Frage };

/**
 * Der Fragebogen zur Terminart eines Termins, mit den bisherigen Antworten. Null, wenn nichts auszufüllen ist:
 * fremder, telefonisch gebuchter, abgesagter oder schon begonnener Termin, keine Hausärzt:in (dann könnte
 * niemand die Antworten lesen) oder kein Fragebogen für die Terminart.
 */
export async function fragebogenFuerTermin(db: Db, patientId: number, terminId: number, jetzt: Date) {
  if (!Number.isInteger(terminId)) return null;
  const patient = await ladeOnlinePatient(db, patientId);
  if (!patient?.hausarztId) return null;
  const termin = await db.termin.findUnique({
    where: { id: terminId },
    include: { arzt: true, terminart: { include: { fragebogen: true } }, fragebogenantwort: true },
  });
  if (!termin || termin.patientId !== patientId) return null;
  if (termin.quelle !== "online" || termin.status !== "gebucht" || termin.beginn <= jetzt) return null;
  const bogen = termin.terminart.fragebogen;
  if (!bogen) return null;
  return {
    termin,
    hausarzt: patient.hausarzt!,
    bogen: { id: bogen.id, titel: bogen.titel, fragen: bogen.fragen as Frage[] },
    antworten: (termin.fragebogenantwort?.antworten ?? []) as Antwort[],
  };
}

export type Speicherergebnis = { ok: true; gespeichert: boolean } | { ok: false; grund: "nicht_moeglich" | "eingabe" };

/** Jede Frage darf leer bleiben. Ist alles leer, wird nichts gespeichert und eine frühere Abgabe entfernt. */
export async function speichereAntworten(
  db: Db,
  params: { patientId: number; terminId: number; eingaben: Record<string, string>; jetzt: Date },
): Promise<Speicherergebnis> {
  const { patientId, terminId, eingaben, jetzt } = params;
  const formular = await fragebogenFuerTermin(db, patientId, terminId, jetzt);
  if (!formular) return { ok: false, grund: "nicht_moeglich" };

  const antworten: Antwort[] = [];
  for (const frage of formular.bogen.fragen) {
    const antwort = (eingaben[frage.id] ?? "").trim();
    if (!antwort) continue;
    if (antwort.length > ANTWORT_MAX || (frage.optionen && !frage.optionen.includes(antwort))) return { ok: false, grund: "eingabe" };
    antworten.push({ id: frage.id, frage: frage.text, antwort });
  }

  if (antworten.length === 0) {
    await db.fragebogenantwort.deleteMany({ where: { terminId } });
    return { ok: true, gespeichert: false };
  }
  await db.fragebogenantwort.upsert({
    where: { terminId },
    create: { terminId, fragebogenId: formular.bogen.id, antworten, erstelltAm: jetzt },
    update: { fragebogenId: formular.bogen.id, antworten, geaendertAm: jetzt },
  });
  return { ok: true, gespeichert: true };
}
