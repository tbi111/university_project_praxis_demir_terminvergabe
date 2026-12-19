import { beforeEach, describe, expect, it } from "vitest";
import { bucheReservierung, freieSlots, reserviere, sageOnlineAb } from "@/lib/buchung";
import { buchePraxis } from "@/lib/praxis";
import { setzePvsVerbindung } from "@/lib/pvs";
import { berlinZeitpunkt } from "@/lib/zeit";
import { db, testdatenAnlegen } from "./testdaten";

const MONTAG = "2026-11-23";
const JETZT = berlinZeitpunkt("2026-11-18", "12:00");
const ACHT_UHR = berlinZeitpunkt(MONTAG, "08:00");

describe("F-008: Ausfall der Praxissoftware (BR5, Nachr. 15)", () => {
  let daten: Awaited<ReturnType<typeof testdatenAnlegen>>;
  beforeEach(async () => {
    daten = await testdatenAnlegen();
  });

  const wunsch = () => ({
    patientId: daten.anna.id,
    arztId: daten.demir.id,
    terminartId: daten.arten.beratung.id,
    beginn: ACHT_UHR,
    jetzt: JETZT,
  });
  const zeiten = () => freieSlots(db, { arztId: daten.demir.id, terminartId: daten.arten.beratung.id, abTag: MONTAG, tage: 1, jetzt: JETZT });

  it("zeigt bei Ausfall online keine Zeiten und legt keine Reservierung an", async () => {
    await setzePvsVerbindung(db, false, JETZT);
    expect(await zeiten()).toBeNull();
    expect(await reserviere(db, wunsch())).toEqual({ ok: false, grund: "ausfall" });
    expect(await db.reservierung.count()).toBe(0);
  });

  it("bricht eine vorher begonnene Buchung ab und trägt später nichts nach", async () => {
    const r = await reserviere(db, wunsch());
    if (!r.ok) throw new Error("Reservierung fehlgeschlagen");
    await setzePvsVerbindung(db, false, JETZT);
    const buchung = { reservierungId: r.reservierungId, patientId: daten.anna.id, jetzt: JETZT };
    expect(await bucheReservierung(db, buchung)).toEqual({ ok: false, grund: "ausfall" });

    await setzePvsVerbindung(db, true, JETZT);
    expect(await bucheReservierung(db, buchung)).toEqual({ ok: false, grund: "nicht_gefunden" });
    expect(await db.termin.count()).toBe(0);
    expect(await db.nachricht.count()).toBe(0);
    expect((await zeiten())![0].slots).toContainEqual(ACHT_UHR);
  });

  it("lässt die MFA am Telefon weiter buchen und Online-Absagen zu", async () => {
    await setzePvsVerbindung(db, false, JETZT);
    const b = await buchePraxis(db, wunsch());
    if (!b.ok) throw new Error("Telefonbuchung fehlgeschlagen");
    expect(await sageOnlineAb(db, { terminId: b.terminId, patientId: daten.anna.id, jetzt: JETZT })).toEqual({ ok: true });
  });
});
