import { beforeEach, describe, expect, it } from "vitest";
import { bucheReservierung, reserviere, sageOnlineAb } from "@/lib/buchung";
import { fragebogenFuerTermin, speichereAntworten } from "@/lib/fragebogen";
import { buchePraxis } from "@/lib/praxis";
import { sichtAufTermin } from "@/lib/rechte";
import { berlinZeitpunkt } from "@/lib/zeit";
import { db, testdatenAnlegen } from "./testdaten";

// Montag, 23.11.2026; "jetzt" liegt in der Vorwoche
const JETZT = berlinZeitpunkt("2026-11-16", "12:00");
const um = (zeit: string) => berlinZeitpunkt("2026-11-23", zeit);

describe("F-010: Fragebogen nach der Online-Buchung", () => {
  let daten: Awaited<ReturnType<typeof testdatenAnlegen>>;
  let terminId: number;

  async function bucheOnline(terminartId: number, zeit: string) {
    const r = await reserviere(db, { patientId: daten.anna.id, arztId: daten.demir.id, terminartId, beginn: um(zeit), jetzt: JETZT });
    if (!r.ok) throw new Error(r.grund);
    const b = await bucheReservierung(db, { reservierungId: r.reservierungId, patientId: daten.anna.id, jetzt: JETZT });
    if (!b.ok) throw new Error(b.grund);
    return b.terminId;
  }
  const abgeben = (eingaben: Record<string, string>, id = terminId, patientId = daten.anna.id, jetzt = JETZT) =>
    speichereAntworten(db, { patientId, terminId: id, eingaben, jetzt });

  beforeEach(async () => {
    daten = await testdatenAnlegen();
    await db.fragebogen.create({
      data: { terminartId: daten.arten.beratung.id, titel: "Beratung", fragen: [{ id: "anlass", text: "Worum geht es?" }, { id: "neu", text: "Zum ersten Mal?", optionen: ["Ja", "Nein"] }] },
    });
    await db.fragebogen.create({ data: { terminartId: daten.arten.impfung.id, titel: "Impfung", fragen: [{ id: "welche", text: "Welche Impfung?" }] } });
    terminId = await bucheOnline(daten.arten.beratung.id, "08:00");
  });

  it("passt zur Terminart (Nachr. 16)", async () => {
    expect((await fragebogenFuerTermin(db, daten.anna.id, terminId, JETZT))?.bogen.titel).toBe("Beratung");
    const impfung = await bucheOnline(daten.arten.impfung.id, "08:20");
    expect((await fragebogenFuerTermin(db, daten.anna.id, impfung, JETZT))?.bogen.titel).toBe("Impfung");
    // Ohne Fragebogen zur Terminart wird nichts angeboten
    const vorsorge = await bucheOnline(daten.arten.vorsorge.id, "08:30");
    expect(await fragebogenFuerTermin(db, daten.anna.id, vorsorge, JETZT)).toBeNull();
  });

  it("ist freiwillig: Der Termin gilt ohne Antworten, eine leere Abgabe speichert nichts (Nachr. 17)", async () => {
    expect((await db.termin.findUniqueOrThrow({ where: { id: terminId } })).status).toBe("gebucht");
    expect(await abgeben({ anlass: "  ", neu: "" })).toEqual({ ok: true, gespeichert: false });
    expect(await db.fragebogenantwort.count()).toBe(0);
    // Auch nur eine Frage zu beantworten reicht
    expect(await abgeben({ anlass: "Husten" })).toEqual({ ok: true, gespeichert: true });
  });

  it("hängt die Antworten am Termin, höchstens eine Abgabe je Termin (Nachr. 17)", async () => {
    await abgeben({ anlass: "Husten", neu: "Ja" });
    await abgeben({ anlass: "Schnupfen" });
    const alle = await db.fragebogenantwort.findMany();
    expect(alle).toHaveLength(1);
    expect(alle[0].terminId).toBe(terminId);
    expect(alle[0].antworten).toEqual([{ id: "anlass", frage: "Worum geht es?", antwort: "Schnupfen" }]);
    await abgeben({});
    expect(await db.fragebogenantwort.count()).toBe(0);
  });

  it("nimmt nur gültige Antworten an", async () => {
    expect(await abgeben({ neu: "Vielleicht" })).toEqual({ ok: false, grund: "eingabe" });
    expect(await abgeben({ anlass: "x".repeat(501) })).toEqual({ ok: false, grund: "eingabe" });
    expect(await db.fragebogenantwort.count()).toBe(0);
  });

  it("geht nur für eigene, online gebuchte, noch bevorstehende Termine (Nachr. 5, 16)", async () => {
    const nein = { ok: false, grund: "nicht_moeglich" };
    expect(await abgeben({ anlass: "Husten" }, terminId, daten.privat.id)).toEqual(nein);
    expect(await abgeben({ anlass: "Husten" }, terminId, daten.anna.id, um("08:00"))).toEqual(nein);
    const telefon = await buchePraxis(db, { patientId: daten.anna.id, arztId: daten.demir.id, terminartId: daten.arten.beratung.id, beginn: um("08:30"), jetzt: JETZT });
    if (!telefon.ok) throw new Error(telefon.grund);
    expect(await abgeben({ anlass: "Husten" }, telefon.terminId)).toEqual(nein);
    await sageOnlineAb(db, { terminId, patientId: daten.anna.id, jetzt: JETZT });
    expect(await abgeben({ anlass: "Husten" })).toEqual(nein);
  });

  it("wird ohne Hausärzt:in nicht angeboten, weil niemand die Antworten lesen dürfte", async () => {
    await db.patient.update({ where: { id: daten.anna.id }, data: { hausarztId: null } });
    expect(await fragebogenFuerTermin(db, daten.anna.id, terminId, JETZT)).toBeNull();
  });

  it("zeigt die Antworten nur der Hausärzt:in, weder MFA noch Vertretung", async () => {
    await abgeben({ anlass: "Husten" });
    const sicht = (arztId: number, id = terminId) => sichtAufTermin(db, { art: "arzt", arztId }, id);
    expect((await sicht(daten.demir.id))?.antworten?.[0].antwort).toBe("Husten");
    const mfa = await sichtAufTermin(db, { art: "mfa" }, terminId);
    expect(mfa?.antworten).toBeNull();
    expect(JSON.stringify(mfa)).not.toContain("Husten");
    await db.termin.update({ where: { id: terminId }, data: { arztId: daten.schaefer.id } });
    const vertretung = await sicht(daten.schaefer.id);
    expect(vertretung?.antworten).toBeNull();
    expect(JSON.stringify(vertretung)).not.toContain("Husten");
  });

  it("nimmt die Antworten beim Umbuchen mit zum neuen Termin", async () => {
    await abgeben({ anlass: "Husten" });
    const neu = await buchePraxis(db, { patientId: daten.anna.id, arztId: daten.demir.id, terminartId: daten.arten.beratung.id, beginn: um("08:30"), jetzt: JETZT, ersetztTerminId: terminId });
    if (!neu.ok) throw new Error(neu.grund);
    expect((await db.fragebogenantwort.findFirstOrThrow()).terminId).toBe(neu.terminId);
  });
});
