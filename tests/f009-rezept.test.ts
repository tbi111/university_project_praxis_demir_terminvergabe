import { beforeEach, describe, expect, it } from "vitest";
import { bucheReservierung, onlineTerminarten, reserviere, sageOnlineAb } from "@/lib/buchung";
import { markiereNoShow, markiereWahrgenommen, nimmNoShowZurueck } from "@/lib/noshow";
import { buchePraxis, sageTerminAb } from "@/lib/praxis";
import { setzePvsVerbindung } from "@/lib/pvs";
import { gibRezeptFrei, offeneRezepte, sichtAufTermin, type Rolle } from "@/lib/rechte";
import { beantrageRezept, eigeneRezepte } from "@/lib/rezept";
import { berlinZeitpunkt } from "@/lib/zeit";
import { db, testdatenAnlegen } from "./testdaten";

// Montag, 23.11.2026; "jetzt" liegt in der Vorwoche
const MONTAG = "2026-11-23";
const JETZT = berlinZeitpunkt("2026-11-16", "12:00");
const um = (zeit: string) => berlinZeitpunkt(MONTAG, zeit);

describe("F-009: Wiederholungsrezept", () => {
  let daten: Awaited<ReturnType<typeof testdatenAnlegen>>;
  let demir: Rolle;
  let rezeptId: number;

  beforeEach(async () => {
    daten = await testdatenAnlegen();
    demir = { art: "arzt", arztId: daten.demir.id };
    const antrag = await beantrageRezept(db, daten.anna.id, "Beispielpräparat 50 mg", JETZT);
    if (!antrag.ok) throw new Error(antrag.grund);
    rezeptId = antrag.rezeptId;
  });

  const reserviereAbholung = (zeit = "08:00", arztId = daten.demir.id) =>
    reserviere(db, { patientId: daten.anna.id, arztId, terminartId: daten.arten.rezept.id, beginn: um(zeit), jetzt: JETZT, rezeptId });
  const amTelefon = (zeit = "08:00", ersetztTerminId?: number) =>
    buchePraxis(db, { patientId: daten.anna.id, arztId: daten.demir.id, terminartId: daten.arten.rezept.id, beginn: um(zeit), jetzt: JETZT, ersetztTerminId });
  async function bucheAbholung(zeit = "08:00") {
    const r = await reserviereAbholung(zeit);
    if (!r.ok) throw new Error(r.grund);
    const b = await bucheReservierung(db, { reservierungId: r.reservierungId, patientId: daten.anna.id, jetzt: JETZT });
    if (!b.ok) throw new Error(b.grund);
    return b.terminId;
  }
  const status = async () => (await db.wiederholungsrezept.findUniqueOrThrow({ where: { id: rezeptId } })).status;

  it("Ohne Freigabe keine Abholung, weder online noch am Telefon", async () => {
    expect(await status()).toBe("beantragt");
    expect(await reserviereAbholung()).toEqual({ ok: false, grund: "ohne_freigabe" });
    expect(await amTelefon()).toEqual({ ok: false, grund: "ohne_freigabe" });
    expect(await db.termin.count()).toBe(0);
  });

  it("Nach der Freigabe wird die Abholung gebucht und beim Wahrnehmen auf abgeholt gesetzt", async () => {
    expect(await gibRezeptFrei(db, demir, rezeptId, JETZT)).toBe(true);
    const terminId = await bucheAbholung();
    expect((await db.termin.findUniqueOrThrow({ where: { id: terminId } })).rezeptId).toBe(rezeptId);
    expect(await status()).toBe("freigegeben");
    expect(await markiereWahrgenommen(db, terminId, um("09:00"))).toBe(true);
    expect(await status()).toBe("abgeholt");
    expect(await reserviereAbholung("08:30")).toEqual({ ok: false, grund: "ohne_freigabe" });
  });

  it("Pro Rezept gibt es nur einen laufenden Abholtermin", async () => {
    await gibRezeptFrei(db, demir, rezeptId, JETZT);
    await bucheAbholung();
    expect(await reserviereAbholung("08:30")).toEqual({ ok: false, grund: "ohne_freigabe" });
    expect(await amTelefon("08:30")).toEqual({ ok: false, grund: "ohne_freigabe" });
  });

  it("Nur die Hausärzt:in gibt frei", async () => {
    expect(await gibRezeptFrei(db, { art: "mfa" }, rezeptId, JETZT)).toBe(false);
    expect(await gibRezeptFrei(db, { art: "arzt", arztId: daten.schaefer.id }, rezeptId, JETZT)).toBe(false);
    expect(await offeneRezepte(db, daten.schaefer.id)).toEqual([]);
    expect((await offeneRezepte(db, daten.demir.id)).map((r) => r.id)).toEqual([rezeptId]);
    expect(await status()).toBe("beantragt");
  });

  it("BR1: gesperrte Personen und solche ohne Hausärzt:in können nicht online beantragen", async () => {
    expect(await beantrageRezept(db, daten.gesperrt.id, "Beispielpräparat", JETZT)).toEqual({ ok: false, grund: "nicht_berechtigt" });
    await db.patient.update({ where: { id: daten.privat.id }, data: { hausarztId: null } });
    expect(await beantrageRezept(db, daten.privat.id, "Beispielpräparat", JETZT)).toEqual({ ok: false, grund: "ohne_hausarzt" });
  });

  it("BR2: die normale Online-Buchung bleibt bei drei Terminarten, Akutslots bleiben gesperrt", async () => {
    await gibRezeptFrei(db, demir, rezeptId, JETZT);
    expect((await onlineTerminarten(db)).map((a) => a.bezeichnung)).toEqual(["Beratung", "Impfung", "Vorsorge"]);
    const ohneRezept = await reserviere(db, { patientId: daten.anna.id, arztId: daten.demir.id, terminartId: daten.arten.rezept.id, beginn: um("08:00"), jetzt: JETZT });
    expect(ohneRezept).toEqual({ ok: false, grund: "nicht_buchbar" });
    expect(await reserviereAbholung("09:00")).toEqual({ ok: false, grund: "belegt" });
  });

  it("BR3: nach einer Absage kann die Abholung neu gebucht werden", async () => {
    await gibRezeptFrei(db, demir, rezeptId, JETZT);
    const terminId = await bucheAbholung();
    expect(await sageOnlineAb(db, { terminId, patientId: daten.anna.id, jetzt: JETZT })).toEqual({ ok: true });
    expect((await eigeneRezepte(db, daten.anna.id))[0].abholtermin).toBeNull();
    expect((await reserviereAbholung("08:30")).ok).toBe(true);
  });

  it("BR5: bei einem Ausfall der Praxissoftware wird keine Abholung online gebucht", async () => {
    await gibRezeptFrei(db, demir, rezeptId, JETZT);
    await setzePvsVerbindung(db, false, JETZT);
    expect(await reserviereAbholung()).toEqual({ ok: false, grund: "ausfall" });
  });

  it("Beim Umbuchen am Telefon zieht das Rezept mit", async () => {
    await gibRezeptFrei(db, demir, rezeptId, JETZT);
    const alt = await bucheAbholung();
    const neu = await amTelefon("08:30", alt);
    if (!neu.ok) throw new Error(neu.grund);
    expect((await db.termin.findUniqueOrThrow({ where: { id: neu.terminId } })).rezeptId).toBe(rezeptId);
    await sageTerminAb(db, neu.terminId, JETZT);
    expect((await amTelefon("08:45")).ok).toBe(true);
  });

  it("Nach Nichterscheinen und Neubuchung bleibt es bei einem Abholtermin", async () => {
    await gibRezeptFrei(db, demir, rezeptId, JETZT);
    const alt = await bucheAbholung();
    await markiereNoShow(db, alt, um("09:00"));
    expect((await amTelefon("08:30")).ok).toBe(true);
    expect(await nimmNoShowZurueck(db, alt)).toBe(false);
  });

  it("MFA sieht das Medikament am Termin, die Vertretung nicht", async () => {
    await gibRezeptFrei(db, demir, rezeptId, JETZT);
    const terminId = await bucheAbholung();
    expect((await sichtAufTermin(db, { art: "mfa" }, terminId))?.rezept?.medikament).toBe("Beispielpräparat 50 mg");
    await db.termin.update({ where: { id: terminId }, data: { arztId: daten.schaefer.id } });
    expect((await sichtAufTermin(db, { art: "arzt", arztId: daten.schaefer.id }, terminId))?.rezept).toBeNull();
  });
});
