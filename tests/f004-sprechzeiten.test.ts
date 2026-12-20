import { beforeEach, describe, expect, it } from "vitest";
import { bucheReservierung, freieSlots, reserviere } from "@/lib/buchung";
import { akutAbweichungen, legeSprechzeitAn, loescheSprechzeit, termineAusserhalb } from "@/lib/sprechzeit";
import { berlinZeitpunkt, formatUhrzeit } from "@/lib/zeit";
import { db, testdatenAnlegen } from "./testdaten";

const MONTAG = "2026-11-23";
const DIENSTAG = "2026-11-24";
const JETZT = berlinZeitpunkt("2026-11-16", "12:00");
const um = (uhrzeit: string) => berlinZeitpunkt(MONTAG, uhrzeit);

describe("F-004: Sprechzeiten", () => {
  let daten: Awaited<ReturnType<typeof testdatenAnlegen>>;
  beforeEach(async () => {
    daten = await testdatenAnlegen();
  });

  const lege = (extra: Partial<Parameters<typeof legeSprechzeitAn>[1]> = {}) =>
    legeSprechzeitAn(db, { arztId: daten.demir.id, wochentag: 2, beginn: "08:00", ende: "09:00", akut: false, ...extra });
  const zeiten = async (tag: string) =>
    ((await freieSlots(db, { arztId: daten.demir.id, terminartId: daten.arten.vorsorge.id, abTag: tag, tage: 1, jetzt: JETZT })) ?? [])[0].slots.map(formatUhrzeit);
  const montagsBlock = () => db.sprechzeit.findFirstOrThrow({ where: { arztId: daten.demir.id, wochentag: 1, akut: false } });
  const termin = (uhrzeit: string) =>
    db.termin.create({ data: { patientId: daten.anna.id, arztId: daten.demir.id, terminartId: daten.arten.beratung.id, beginn: um(uhrzeit) } });

  it("macht eine neue Sprechzeit sofort buchbar", async () => {
    expect(await zeiten(DIENSTAG)).toEqual([]);
    expect((await lege()).ok).toBe(true);
    expect(await zeiten(DIENSTAG)).toEqual(["08:00", "08:30"]);
  });

  it("hält Akutblöcke aus der Online-Buchung heraus (BR2)", async () => {
    await lege({ akut: true });
    expect(await zeiten(DIENSTAG)).toEqual([]);
  });

  it("lehnt ein Ende vor dem Beginn und Überschneidungen ab, nicht aber direkten Anschluss", async () => {
    expect((await lege({ beginn: "10:00", ende: "09:00" })).ok).toBe(false);
    expect((await lege({ wochentag: 1, beginn: "08:30", ende: "09:30" })).ok).toBe(false);
    expect((await lege({ wochentag: 1, beginn: "09:40", ende: "11:00" })).ok).toBe(true);
    expect((await lege({ wochentag: 6 })).ok).toBe(false);
  });

  it("lässt gebuchte Termine nach dem Löschen bestehen und listet sie auf", async () => {
    await termin("08:00");
    expect(await termineAusserhalb(db, JETZT)).toHaveLength(0);
    expect(await loescheSprechzeit(db, (await montagsBlock()).id)).toBe(true);
    expect(await zeiten(MONTAG)).toEqual([]);
    expect(await termineAusserhalb(db, JETZT)).toHaveLength(1);
    expect(await db.termin.count({ where: { status: "gebucht" } })).toBe(1);
  });

  it("zählt zwei direkt anschließende Blöcke als einen", async () => {
    await loescheSprechzeit(db, (await montagsBlock()).id);
    await lege({ wochentag: 1, beginn: "08:00", ende: "08:10" });
    await lege({ wochentag: 1, beginn: "08:10", ende: "09:00" });
    await termin("08:00");
    expect(await termineAusserhalb(db, JETZT)).toHaveLength(0);
  });

  it("verwirft eine laufende Reservierung, wenn die Sprechzeit gelöscht wird", async () => {
    const r = await reserviere(db, { patientId: daten.anna.id, arztId: daten.demir.id, terminartId: daten.arten.beratung.id, beginn: um("08:00"), jetzt: JETZT });
    if (!r.ok) throw new Error(r.grund);
    await loescheSprechzeit(db, (await montagsBlock()).id);
    expect(await bucheReservierung(db, { reservierungId: r.reservierungId, patientId: daten.anna.id, jetzt: JETZT })).toEqual({ ok: false, grund: "nicht_gefunden" });
  });

  it("meldet Tage ohne je vier Akutslots vormittags und nachmittags", () => {
    const akut = (beginn: string, ende: string) => ({ wochentag: 1, beginn, ende, akut: true });
    const montag = akutAbweichungen([akut("11:00", "11:40"), akut("16:00", "16:40")]).find((t) => t.name === "Montag");
    expect(montag).toBeUndefined();
    expect(akutAbweichungen([akut("11:00", "11:40")])[0]).toEqual({ name: "Montag", vormittags: 4, nachmittags: 0 });
  });
});
