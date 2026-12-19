import type { Db } from "./prisma";
import { formatTag, formatUhrzeit, plusMinuten } from "./zeit";

// Nachr. 10: Bestätigungen gehen per Brief oder, mit Einwilligung, per SMS raus. E-Mail wird nicht genutzt.
export const ERINNERUNG_STUNDEN = 24; // gleiche Frist wie die Online-Absage (BR3)

export type Art = "bestaetigung" | "erinnerung" | "absage";

type TerminMitDetails = {
  beginn: Date;
  terminart: { bezeichnung: string };
  arzt: { titel: string; name: string };
};

function terminText(t: TerminMitDetails) {
  return `${t.terminart.bezeichnung} am ${formatTag(t.beginn)} um ${formatUhrzeit(t.beginn)} Uhr bei ${t.arzt.titel} ${t.arzt.name}`;
}

/** Kurzer Text pro Art. Der Brief bekommt zusätzlich die Anrede. */
export function nachrichtenText(art: Art, termin: TerminMitDetails, kanal: "sms" | "brief", patientName: string): string {
  const kern = {
    bestaetigung: `Ihr Termin (${terminText(termin)}) ist bestätigt. Online absagen können Sie bis ${ERINNERUNG_STUNDEN} Stunden vorher, danach bitte telefonisch.`,
    erinnerung: `Erinnerung an Ihren Termin morgen: ${terminText(termin)}. Absagen online bis ${ERINNERUNG_STUNDEN} Stunden vorher oder telefonisch.`,
    absage: `Ihr Termin (${terminText(termin)}) wurde abgesagt. Bei Fragen rufen Sie uns bitte an.`,
  }[art];
  return kanal === "sms" ? `Praxis Demir & Kollegen: ${kern}` : `Praxis Demir & Kollegen\n\nGuten Tag ${patientName},\n\n${kern}`;
}

/**
 * Legt die Nachricht an. Mit Einwilligung geht sie als SMS raus, sonst wird ein Brief vorgemerkt.
 * Erinnerungen gibt es nur per SMS, Briefe bekommen nur die Bestätigung und die Absage.
 * Einen SMS-Anbieter gibt es noch nicht: Die SMS steht deshalb direkt als versendet im Postausgang.
 * Wird später ein Anbieter angebunden, ist `sendeSms` die eine Stelle, die dafür angepasst wird.
 */
export async function legeNachrichtAn(db: Db, terminId: number, art: Art, jetzt: Date) {
  const termin = await db.termin.findUnique({ where: { id: terminId }, include: { patient: true, terminart: true, arzt: true } });
  if (!termin) return null;
  const kanal = termin.patient.smsEinwilligung ? "sms" : "brief";
  if (art === "erinnerung" && kanal === "brief") return null;

  const text = nachrichtenText(art, termin, kanal, termin.patient.name);
  if (kanal === "sms") await sendeSms();
  return db.nachricht.create({
    data: {
      patientId: termin.patientId,
      terminId,
      art,
      kanal,
      text,
      status: kanal === "sms" ? "versendet" : "bereit",
      erstelltAm: jetzt,
      versendetAm: kanal === "sms" ? jetzt : null,
    },
  });
}

/** Platzhalter für den SMS-Anbieter (siehe docs/decisions.md). */
async function sendeSms(): Promise<void> {}

/** Erinnerungen für alle gebuchten Termine, die in den nächsten 24 Stunden beginnen. Pro Termin nur einmal. */
export async function erzeugeErinnerungen(db: Db, jetzt: Date): Promise<number> {
  const termine = await db.termin.findMany({
    where: {
      status: "gebucht",
      beginn: { gt: jetzt, lte: plusMinuten(jetzt, ERINNERUNG_STUNDEN * 60) },
      patient: { smsEinwilligung: true },
      nachrichten: { none: { art: "erinnerung" } },
    },
    select: { id: true },
  });
  let anzahl = 0;
  for (const t of termine) if (await legeNachrichtAn(db, t.id, "erinnerung", jetzt)) anzahl++;
  return anzahl;
}

export function offeneBriefe(db: Db) {
  return db.nachricht.findMany({ where: { kanal: "brief", status: "bereit" }, include: { patient: true }, orderBy: { erstelltAm: "asc" } });
}

export function anzahlOffeneBriefe(db: Db) {
  return db.nachricht.count({ where: { kanal: "brief", status: "bereit" } });
}

/** Die MFA hat den Brief geschrieben und abgeschickt. */
export async function briefErledigt(db: Db, nachrichtId: number, jetzt: Date): Promise<boolean> {
  const { count } = await db.nachricht.updateMany({
    where: { id: nachrichtId, kanal: "brief", status: "bereit" },
    data: { status: "versendet", versendetAm: jetzt },
  });
  return count === 1;
}

export function postausgang(db: Db, anzahl = 30) {
  return db.nachricht.findMany({ include: { patient: true }, orderBy: [{ erstelltAm: "desc" }, { id: "desc" }], take: anzahl });
}
