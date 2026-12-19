import { beforeEach, describe, expect, it } from "vitest";
import { bucheReservierung, reserviere, sageOnlineAb } from "@/lib/buchung";
import { briefErledigt, erzeugeErinnerungen, offeneBriefe, postausgang } from "@/lib/nachrichten";
import { buchePraxis, sageTerminAb } from "@/lib/praxis";
import { berlinZeitpunkt } from "@/lib/zeit";
import { db, testdatenAnlegen } from "./testdaten";

const MONTAG = "2026-11-23";
const JETZT = berlinZeitpunkt("2026-11-18", "12:00");
const um = (tag: string, uhrzeit: string) => berlinZeitpunkt(tag, uhrzeit);

describe("F-007: Bestätigung, Erinnerung und Absage per SMS oder Brief (Nachr. 10)", () => {
  let daten: Awaited<ReturnType<typeof testdatenAnlegen>>;
  beforeEach(async () => {
    daten = await testdatenAnlegen();
    await db.patient.update({ where: { id: daten.anna.id }, data: { smsEinwilligung: true } });
  });

  const onlineBuchen = async (patientId: number, uhrzeit = "08:00") => {
    const r = await reserviere(db, { patientId, arztId: daten.demir.id, terminartId: daten.arten.beratung.id, beginn: um(MONTAG, uhrzeit), jetzt: JETZT });
    if (!r.ok) throw new Error("Reservierung fehlgeschlagen");
    const b = await bucheReservierung(db, { reservierungId: r.reservierungId, patientId, jetzt: JETZT });
    if (!b.ok) throw new Error("Buchung fehlgeschlagen");
    return b.terminId;
  };

  it("schickt mit Einwilligung die Bestätigung als SMS, ohne Einwilligung wird ein Brief vorgemerkt", async () => {
    await onlineBuchen(daten.anna.id, "08:00");
    await onlineBuchen(daten.privat.id, "08:30");
    const liste = await postausgang(db);
    const sms = liste.find((n) => n.patientId === daten.anna.id)!;
    const brief = liste.find((n) => n.patientId === daten.privat.id)!;
    expect(sms).toMatchObject({ art: "bestaetigung", kanal: "sms", status: "versendet" });
    expect(sms.text).toContain("08:00 Uhr");
    expect(sms.text).toContain("Dr. Demir");
    expect(brief).toMatchObject({ art: "bestaetigung", kanal: "brief", status: "bereit" });
    expect(brief.text).toContain("Guten Tag Paul Privat");
  });

  it("bestätigt auch Termine, die die MFA am Telefon bucht", async () => {
    const r = await buchePraxis(db, { patientId: daten.anna.id, arztId: daten.demir.id, terminartId: daten.arten.beratung.id, beginn: um(MONTAG, "08:15"), jetzt: JETZT });
    expect(r.ok).toBe(true);
    expect(await db.nachricht.count({ where: { art: "bestaetigung", kanal: "sms" } })).toBe(1);
  });

  it("erinnert nur mit Einwilligung, nur im Fenster von 24 Stunden und nur einmal", async () => {
    const mitSms = await onlineBuchen(daten.anna.id, "08:00");
    await onlineBuchen(daten.privat.id, "08:30");
    // 23 Stunden vorher: beide Termine liegen im Fenster, aber nur Anna hat eingewilligt
    const kurzVorher = berlinZeitpunkt("2026-11-22", "09:00");
    expect(await erzeugeErinnerungen(db, kurzVorher)).toBe(1);
    expect(await db.nachricht.count({ where: { terminId: mitSms, art: "erinnerung" } })).toBe(1);
    expect(await erzeugeErinnerungen(db, kurzVorher)).toBe(0); // nicht doppelt
    // Zu früh: noch kein Termin im Fenster
    await db.nachricht.deleteMany({ where: { art: "erinnerung" } });
    expect(await erzeugeErinnerungen(db, berlinZeitpunkt("2026-11-20", "12:00"))).toBe(0);
  });

  it("erinnert nicht an abgesagte oder schon vorbeigegangene Termine", async () => {
    const abgesagt = await onlineBuchen(daten.anna.id, "08:00");
    await sageTerminAb(db, abgesagt, JETZT);
    expect(await erzeugeErinnerungen(db, berlinZeitpunkt("2026-11-22", "09:00"))).toBe(0);
    await onlineBuchen(daten.anna.id, "08:15");
    expect(await erzeugeErinnerungen(db, berlinZeitpunkt("2026-11-23", "09:00"))).toBe(0);
  });

  it("meldet eine Absage der Praxis und eine Online-Absage der Patient:in", async () => {
    const t1 = await onlineBuchen(daten.anna.id, "08:00");
    const t2 = await onlineBuchen(daten.privat.id, "08:30");
    expect(await sageTerminAb(db, t1, JETZT)).toBe(true);
    expect(await sageOnlineAb(db, { terminId: t2, patientId: daten.privat.id, jetzt: JETZT })).toEqual({ ok: true });
    const absagen = await db.nachricht.findMany({ where: { art: "absage" }, orderBy: { terminId: "asc" } });
    expect(absagen.map((a) => [a.terminId, a.kanal])).toEqual([[t1, "sms"], [t2, "brief"]]);
  });

  it("legt bei einer fehlgeschlagenen Absage keine Nachricht an", async () => {
    const t = await onlineBuchen(daten.anna.id, "08:00");
    const spaet = berlinZeitpunkt("2026-11-22", "12:00"); // weniger als 24 Stunden vorher
    expect(await sageOnlineAb(db, { terminId: t, patientId: daten.anna.id, jetzt: spaet })).toEqual({ ok: false, grund: "zu_spaet" });
    expect(await db.nachricht.count({ where: { art: "absage" } })).toBe(0);
  });

  it("hakt einen Brief genau einmal ab", async () => {
    await onlineBuchen(daten.privat.id, "08:30");
    const [brief] = await offeneBriefe(db);
    expect(await briefErledigt(db, brief.id, JETZT)).toBe(true);
    expect(await briefErledigt(db, brief.id, JETZT)).toBe(false);
    expect(await offeneBriefe(db)).toHaveLength(0);
    expect((await db.nachricht.findUniqueOrThrow({ where: { id: brief.id } })).status).toBe("versendet");
  });
});
