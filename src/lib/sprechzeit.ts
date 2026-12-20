import type { Db } from "./prisma";
import { AKUTSPRECHSTUNDE } from "./buchung";
import { berlinTag, berlinZeitpunkt, plusMinuten, wochentag } from "./zeit";

// Wochenpläne der Ärzt:innen (Nachr. 18). Aus ihnen entstehen die freien Zeiten, online und am Telefon.

export const WOCHENTAGE = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag"] as const;
/** BR2: acht Akutslots pro Tag, vier vormittags und vier nachmittags. */
export const AKUTSLOTS_JE_HALBTAG = 4;
const AKUT_MINUTEN = 10;

const UHRZEIT = /^([01]\d|2[0-3]):[0-5]\d$/;

export type SprechzeitEingabe = { arztId: number; wochentag: number; beginn: string; ende: string; akut: boolean };
type Feld = "arzt" | "wochentag" | "beginn" | "ende" | "zeitraum";
export type SprechzeitErgebnis = { ok: true; id: number } | { ok: false; fehler: Partial<Record<Feld, string>> };

export async function legeSprechzeitAn(db: Db, e: SprechzeitEingabe): Promise<SprechzeitErgebnis> {
  const fehler: Partial<Record<Feld, string>> = {};
  if (!Number.isInteger(e.wochentag) || e.wochentag < 1 || e.wochentag > WOCHENTAGE.length) fehler.wochentag = "Bitte einen Wochentag wählen.";
  if (!UHRZEIT.test(e.beginn)) fehler.beginn = "Bitte eine Uhrzeit eingeben.";
  if (!UHRZEIT.test(e.ende)) fehler.ende = "Bitte eine Uhrzeit eingeben.";
  const arzt = Number.isInteger(e.arztId) ? await db.arzt.findUnique({ where: { id: e.arztId } }) : null;
  if (!arzt?.aktiv) fehler.arzt = "Diese Ärzt:in gibt es nicht.";
  if (Object.keys(fehler).length > 0) return { ok: false, fehler };
  if (e.ende <= e.beginn) return { ok: false, fehler: { zeitraum: "Das Ende muss nach dem Beginn liegen." } };

  return db.$transaction(async (tx) => {
    const doppelt = await tx.sprechzeit.findFirst({
      where: { arztId: e.arztId, wochentag: e.wochentag, beginn: { lt: e.ende }, ende: { gt: e.beginn } },
    });
    if (doppelt) {
      return { ok: false as const, fehler: { zeitraum: `Überschneidet sich mit der Sprechzeit ${doppelt.beginn}–${doppelt.ende} Uhr.` } };
    }
    const s = await tx.sprechzeit.create({
      data: { arztId: e.arztId, wochentag: e.wochentag, beginn: e.beginn, ende: e.ende, akut: e.akut },
    });
    return { ok: true as const, id: s.id };
  });
}

/**
 * Löscht einen Block. Gebuchte Termine bleiben bestehen und erscheinen in `termineAusserhalb`.
 * Laufende Reservierungen dieser Ärzt:in fallen weg, damit niemand in eine gelöschte Zeit bucht.
 */
export async function loescheSprechzeit(db: Db, id: number): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const s = await tx.sprechzeit.findUnique({ where: { id } });
    if (!s) return false;
    await tx.reservierung.deleteMany({ where: { arztId: s.arztId } });
    await tx.sprechzeit.delete({ where: { id } });
    return true;
  });
}

/** Kommende gebuchte Termine, die in keine passende Sprechzeit mehr fallen. */
export async function termineAusserhalb(db: Db, jetzt: Date) {
  const [termine, bloecke] = await Promise.all([
    db.termin.findMany({
      where: { status: "gebucht", beginn: { gt: jetzt } },
      include: { patient: true, arzt: true, terminart: true },
      orderBy: { beginn: "asc" },
    }),
    db.sprechzeit.findMany({ orderBy: { beginn: "asc" } }),
  ]);
  return termine.filter((t) => {
    const tag = berlinTag(t.beginn);
    const akut = t.terminart.bezeichnung === AKUTSPRECHSTUNDE;
    // Direkt aneinander anschließende Blöcke zählen als ein Block
    const zusammen: { beginn: string; ende: string }[] = [];
    for (const b of bloecke) {
      if (b.arztId !== t.arztId || b.wochentag !== wochentag(tag) || b.akut !== akut) continue;
      const letzter = zusammen.at(-1);
      if (letzter && letzter.ende === b.beginn) letzter.ende = b.ende;
      else zusammen.push({ beginn: b.beginn, ende: b.ende });
    }
    const ende = plusMinuten(t.beginn, t.terminart.dauerMinuten);
    return !zusammen.some((b) => berlinZeitpunkt(tag, b.beginn) <= t.beginn && ende <= berlinZeitpunkt(tag, b.ende));
  });
}

const minuten = (uhrzeit: string) => Number(uhrzeit.slice(0, 2)) * 60 + Number(uhrzeit.slice(3));

/** Tage, an denen die Praxis nicht genau vier Akutslots vormittags und vier nachmittags hat. Nur ein Hinweis. */
export function akutAbweichungen(bloecke: { wochentag: number; beginn: string; ende: string; akut: boolean }[]) {
  return WOCHENTAGE.map((name, i) => {
    let vormittags = 0;
    let nachmittags = 0;
    for (const b of bloecke) {
      if (!b.akut || b.wochentag !== i + 1) continue;
      for (let start = minuten(b.beginn); start + AKUT_MINUTEN <= minuten(b.ende); start += AKUT_MINUTEN) {
        if (start < 12 * 60) vormittags++;
        else nachmittags++;
      }
    }
    return { name, vormittags, nachmittags };
  }).filter((t) => t.vormittags !== AKUTSLOTS_JE_HALBTAG || t.nachmittags !== AKUTSLOTS_JE_HALBTAG);
}
