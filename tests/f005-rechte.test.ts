import { beforeEach, describe, expect, it } from "vitest";
import { hashPasswort } from "@/lib/passwort";
import { legeNotizAn, pruefeArztZugang, sichtAufTermin, tagesliste, type Rolle } from "@/lib/rechte";
import { berlinZeitpunkt } from "@/lib/zeit";
import { db, testdatenAnlegen } from "./testdaten";

const MONTAG = "2026-11-23";
const um = (tag: string, uhrzeit: string) => berlinZeitpunkt(tag, uhrzeit);

describe("F-005: Rechte, Notizen und Vertretung", () => {
  let daten: Awaited<ReturnType<typeof testdatenAnlegen>>;
  let heute: number; // Anna (Hausärzt:in Demir) heute bei Demir
  let vertretung: number; // Paul (Hausärzt:in Schäfer) heute bei Demir
  let frueher: number; // Anna, früherer Termin
  let MFA: Rolle, DEMIR: Rolle, SCHAEFER: Rolle;

  beforeEach(async () => {
    daten = await testdatenAnlegen();
    MFA = { art: "mfa" };
    DEMIR = { art: "arzt", arztId: daten.demir.id };
    SCHAEFER = { art: "arzt", arztId: daten.schaefer.id };
    const mk = (patientId: number, arztId: number, beginn: Date) =>
      db.termin.create({ data: { patientId, arztId, terminartId: daten.arten.beratung.id, beginn } });
    heute = (await mk(daten.anna.id, daten.demir.id, um(MONTAG, "08:00"))).id;
    vertretung = (await mk(daten.privat.id, daten.demir.id, um(MONTAG, "08:15"))).id;
    frueher = (await mk(daten.anna.id, daten.demir.id, um("2026-10-05", "08:00"))).id;
    await db.notiz.createMany({
      data: [
        { terminId: heute, typ: "mfa", text: "Husten seit einer Woche" },
        { terminId: heute, typ: "arzt_intern", text: "Blutdruck kontrollieren", verfasserId: daten.demir.id },
        { terminId: frueher, typ: "arzt_intern", text: "Kontrolle in sechs Wochen", verfasserId: daten.demir.id },
        { terminId: vertretung, typ: "mfa", text: "Rezeptfrage" },
        { terminId: vertretung, typ: "arzt_intern", text: "Interne Notiz von Dr. Schäfer", verfasserId: daten.schaefer.id },
      ],
    });
  });

  const typen = (s: Awaited<ReturnType<typeof sichtAufTermin>>) => s?.notizen.map((n) => n.typ).sort();

  it("zeigt der MFA nie Arztnotizen", async () => {
    const s = await sichtAufTermin(db, MFA, heute);
    expect(s?.modus).toBe("mfa");
    expect(typen(s)).toEqual(["mfa"]);
    expect(s?.verlauf).toEqual([]);
  });

  it("zeigt der Hausärzt:in alle Notizen und den Verlauf", async () => {
    const s = await sichtAufTermin(db, DEMIR, heute);
    expect(s?.modus).toBe("hausarzt");
    expect(typen(s)).toEqual(["arzt_intern", "mfa"]);
    expect(s?.verlauf.map((t) => t.id)).toEqual([frueher]);
    expect(s?.verlauf[0].notizen.map((n) => n.text)).toEqual(["Kontrolle in sechs Wochen"]);
  });

  it("zeigt der Vertretung nur Basisakte, Terminart und MFA-Notiz dieses Termins", async () => {
    const s = await sichtAufTermin(db, DEMIR, vertretung);
    expect(s?.modus).toBe("vertretung");
    expect(s?.notizen.map((n) => n.text)).toEqual(["Rezeptfrage"]);
    expect(s?.verlauf).toEqual([]);
    expect(s?.hausarzt).toBeNull();
    expect(Object.keys(s!.basisakte).sort()).toEqual(["geburtsdatum", "id", "name"]);
  });

  it("verweigert Ärzt:innen den Zugriff auf fremde Termine ohne Bezug", async () => {
    expect(await sichtAufTermin(db, SCHAEFER, heute)).toBeNull();
    expect(await legeNotizAn(db, SCHAEFER, heute, "Darf ich nicht")).toEqual({ ok: false, grund: "kein_zugriff" });
  });

  it("gibt der Hausärzt:in auch Termine bei anderen Ärzt:innen frei", async () => {
    const s = await sichtAufTermin(db, SCHAEFER, vertretung);
    expect(s?.modus).toBe("hausarzt");
    expect(typen(s)).toEqual(["arzt_intern", "mfa"]);
  });

  it("legt den Notiztyp nach der Rolle fest, und die Hausärzt:in sieht die Vertretungsnotiz", async () => {
    expect(await legeNotizAn(db, DEMIR, vertretung, "Rezept ausgestellt, bitte nachsehen")).toEqual({ ok: true });
    expect(await legeNotizAn(db, MFA, vertretung, "Rückruf erbeten")).toEqual({ ok: true });
    const vonSchaefer = await sichtAufTermin(db, SCHAEFER, vertretung);
    expect(vonSchaefer?.notizen.find((n) => n.typ === "vertretung")?.text).toBe("Rezept ausgestellt, bitte nachsehen");
    const vonDemir = await sichtAufTermin(db, DEMIR, vertretung);
    expect(typen(vonDemir)).toEqual(["mfa", "mfa", "vertretung"]);
    expect(typen(await sichtAufTermin(db, MFA, vertretung))).toEqual(["mfa", "mfa"]);
  });

  it("lehnt leere Notizen ab", async () => {
    expect(await legeNotizAn(db, MFA, heute, " ")).toEqual({ ok: false, grund: "text" });
  });

  it("markiert Vertretungen in der Tagesliste", async () => {
    const liste = await tagesliste(db, daten.demir.id, MONTAG);
    expect(liste.map((t) => [t.patient, t.vertretung, t.mfaNotiz])).toEqual([
      ["Anna Testfrau", false, "Husten seit einer Woche"],
      ["Paul Privat", true, "Rezeptfrage"],
    ]);
  });

  it("prüft das Passwort der Ärzt:in", async () => {
    await db.arzt.update({ where: { id: daten.demir.id }, data: { passwortHash: hashPasswort("geheim-123") } });
    expect(await pruefeArztZugang(db, daten.demir.id, "geheim-123")).toBe(true);
    expect(await pruefeArztZugang(db, daten.demir.id, "falsch")).toBe(false);
    expect(await pruefeArztZugang(db, daten.schaefer.id, "geheim-123")).toBe(false);
  });
});
