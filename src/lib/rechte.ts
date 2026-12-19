import type { Antwort } from "./fragebogen";
import type { Db } from "./prisma";
import { pruefePasswort } from "./passwort";
import { berlinZeitpunkt, tagPlus } from "./zeit";

// Wer was sehen darf (SPEC, Weitere Anforderungen; Nachr. 5, 9, 13).
// Alle Seiten holen Termine und Notizen nur über diese Datei.

export type Rolle = { art: "mfa" } | { art: "arzt"; arztId: number };
export type Sichtmodus = "mfa" | "hausarzt" | "vertretung";
export type Notiztyp = "mfa" | "arzt_intern" | "vertretung";

export const NOTIZTYP_TEXT: Record<Notiztyp, string> = { mfa: "MFA", arzt_intern: "Arzt intern", vertretung: "Vertretung" };

type TerminMitPatient = { arztId: number; patient: { hausarztId: number | null } };

/**
 * Die Hausärzt:in sieht ihre Patient:innen vollständig. Behandelt eine andere Ärzt:in,
 * ist das eine Vertretung mit eingeschränkter Sicht. Ohne Hausärzt:in gilt die
 * strengere Vertretungssicht. Termine anderer Ärzt:innen ohne Bezug: kein Zugriff.
 */
export function sichtmodus(rolle: Rolle, termin: TerminMitPatient): Sichtmodus | null {
  if (rolle.art === "mfa") return "mfa";
  if (termin.patient.hausarztId === rolle.arztId) return "hausarzt";
  if (termin.arztId === rolle.arztId) return "vertretung";
  return null;
}

function erlaubteNotiz(modus: Sichtmodus, rolle: Rolle, notiz: { typ: string; verfasserId: number | null }) {
  if (modus === "hausarzt") return true;
  if (notiz.typ === "mfa") return true;
  // Die Vertretung sieht zusätzlich nur die eigene Vertretungsnotiz zu diesem Termin
  return modus === "vertretung" && rolle.art === "arzt" && notiz.typ === "vertretung" && notiz.verfasserId === rolle.arztId;
}

/**
 * Fragebogen-Antworten liest nur die Hausärzt:in. Ob MFAs sie sehen dürfen, ist offen (Nachr. 17), bis dahin
 * gilt die vorsichtige Annahme. Die Vertretung bekommt laut SPEC nur Termingrund, MFA-Notiz und Basisakte.
 */
function antwortenFuer(modus: Sichtmodus, abgabe: { antworten: unknown } | null): Antwort[] | null {
  return modus === "hausarzt" && abgabe ? (abgabe.antworten as Antwort[]) : null;
}

const notizAuswahl = { include: { verfasser: true }, orderBy: { erstelltAm: "asc" as const } };

/** Alles, was eine Rolle zu einem Termin sehen darf, oder null ohne Zugriff. */
export async function sichtAufTermin(db: Db, rolle: Rolle, terminId: number) {
  const termin = await db.termin.findUnique({
    where: { id: terminId },
    include: { patient: { include: { hausarzt: true } }, arzt: true, terminart: true, notizen: notizAuswahl, rezept: true, fragebogenantwort: true },
  });
  if (!termin) return null;
  const modus = sichtmodus(rolle, termin);
  if (!modus) return null;

  const basisakte = { id: termin.patient.id, name: termin.patient.name, geburtsdatum: termin.patient.geburtsdatum };
  const notizen = termin.notizen.filter((n) => erlaubteNotiz(modus, rolle, n));

  // Den Verlauf mit allen früheren und späteren Terminen sieht nur die Hausärzt:in
  const verlauf =
    modus === "hausarzt"
      ? await db.termin.findMany({
          where: { patientId: termin.patientId, id: { not: termin.id } },
          include: { arzt: true, terminart: true, notizen: notizAuswahl, fragebogenantwort: true },
          orderBy: { beginn: "desc" },
          take: 20,
        })
      : [];

  return {
    modus,
    termin: { id: termin.id, beginn: termin.beginn, status: termin.status, quelle: termin.quelle, terminart: termin.terminart, arzt: termin.arzt },
    basisakte,
    hausarzt: modus === "vertretung" ? null : termin.patient.hausarzt,
    smsEinwilligung: modus === "mfa" ? termin.patient.smsEinwilligung : undefined,
    notizen,
    antworten: antwortenFuer(modus, termin.fragebogenantwort),
    // Die Vertretung sieht nur den Termingrund, nicht das Medikament
    rezept: modus === "vertretung" || !termin.rezept ? null : { medikament: termin.rezept.medikament, status: termin.rezept.status },
    verlauf: verlauf.map(({ fragebogenantwort, ...v }) => ({ ...v, antworten: antwortenFuer(modus, fragebogenantwort) })),
  };
}

export type NotizErgebnis = { ok: true } | { ok: false; grund: "kein_zugriff" | "text" };

/** Der Notiztyp ergibt sich aus der Rolle: MFA, Hausärzt:in (intern) oder Vertretung. */
export async function legeNotizAn(db: Db, rolle: Rolle, terminId: number, text: string, jetzt = new Date()): Promise<NotizErgebnis> {
  const inhalt = text.trim();
  if (inhalt.length < 2 || inhalt.length > 1000) return { ok: false, grund: "text" };
  const termin = await db.termin.findUnique({ where: { id: terminId }, include: { patient: true } });
  const modus = termin ? sichtmodus(rolle, termin) : null;
  if (!termin || !modus) return { ok: false, grund: "kein_zugriff" };
  const typ: Notiztyp = modus === "mfa" ? "mfa" : modus === "hausarzt" ? "arzt_intern" : "vertretung";
  await db.notiz.create({ data: { terminId, typ, text: inhalt, erstelltAm: jetzt, verfasserId: rolle.art === "arzt" ? rolle.arztId : null } });
  return { ok: true };
}

/** Tagesliste einer Ärzt:in mit Vertretungs-Kennzeichen und MFA-Notizen als Vorschau. */
export async function tagesliste(db: Db, arztId: number, tag: string) {
  const termine = await db.termin.findMany({
    where: { arztId, status: { not: "abgesagt" }, beginn: { gte: berlinZeitpunkt(tag, "00:00"), lt: berlinZeitpunkt(tagPlus(tag, 1), "00:00") } },
    include: { patient: true, terminart: true, notizen: { where: { typ: "mfa" }, orderBy: { erstelltAm: "asc" } } },
    orderBy: { beginn: "asc" },
  });
  return termine.map((t) => ({
    id: t.id,
    beginn: t.beginn,
    status: t.status,
    patient: t.patient.name,
    terminart: t.terminart.bezeichnung,
    dauerMinuten: t.terminart.dauerMinuten,
    vertretung: t.patient.hausarztId !== arztId,
    mfaNotiz: t.notizen.map((n) => n.text).join(" · ") || null,
  }));
}

export async function pruefeArztZugang(db: Db, arztId: number, passwort: string): Promise<boolean> {
  const arzt = await db.arzt.findUnique({ where: { id: arztId } });
  return Boolean(arzt?.aktiv) && pruefePasswort(passwort, arzt?.passwortHash);
}

// ---------- F-009: Wiederholungsrezepte ----------

/** Offene Anträge: eine Ärzt:in sieht nur die der eigenen Patient:innen. */
export function offeneRezepte(db: Db, arztId: number) {
  return db.wiederholungsrezept.findMany({
    where: { status: "beantragt", patient: { hausarztId: arztId } },
    include: { patient: true },
    orderBy: [{ beantragtAm: "asc" }, { id: "asc" }],
  });
}

export function anzahlOffeneRezepte(db: Db, arztId: number) {
  return db.wiederholungsrezept.count({ where: { status: "beantragt", patient: { hausarztId: arztId } } });
}

/** Freigeben darf nur die Hausärzt:in. MFAs und Vertretungen können es nicht. */
export async function gibRezeptFrei(db: Db, rolle: Rolle, rezeptId: number, jetzt: Date): Promise<boolean> {
  if (rolle.art !== "arzt") return false;
  const { count } = await db.wiederholungsrezept.updateMany({
    where: { id: rezeptId, status: "beantragt", patient: { hausarztId: rolle.arztId } },
    data: { status: "freigegeben", freigegebenAm: jetzt, freigegebenVonId: rolle.arztId },
  });
  return count === 1;
}
