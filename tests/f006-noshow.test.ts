import { beforeEach, describe, expect, it } from "vitest";
import { bucheReservierung, identifiziere, reserviere } from "@/lib/buchung";
import { entscheideSperre, markiereNoShow, nimmNoShowZurueck, offenePruefungen } from "@/lib/noshow";
import { berlinZeitpunkt } from "@/lib/zeit";
import { db, testdatenAnlegen } from "./testdaten";

const JETZT = berlinZeitpunkt("2026-12-08", "12:00");
const tag = (t: string) => berlinZeitpunkt(t, "09:00");

describe("BR4 / W1: Drittes No-Show in zwölf Monaten markiert den Fall, gesperrt wird nur von Hand", () => {
  let daten: Awaited<ReturnType<typeof testdatenAnlegen>>;
  beforeEach(async () => {
    daten = await testdatenAnlegen();
  });

  const termin = async (beginn: Date, status = "gebucht", patientId = daten.anna.id) =>
    (await db.termin.create({ data: { patientId, arztId: daten.demir.id, terminartId: daten.arten.beratung.id, beginn, status } })).id;

  it("löst bei zwei No-Shows noch keinen Fall aus", async () => {
    const a = await termin(tag("2026-09-01"));
    const b = await termin(tag("2026-10-01"));
    expect(await markiereNoShow(db, a, JETZT)).toEqual({ ok: true, anzahl: 1, pruefungAngelegt: false });
    expect(await markiereNoShow(db, b, JETZT)).toEqual({ ok: true, anzahl: 2, pruefungAngelegt: false });
    expect(await offenePruefungen(db)).toHaveLength(0);
  });

  it("legt beim dritten No-Show innerhalb von zwölf Monaten einen offenen Fall an, ohne zu sperren", async () => {
    for (const t of ["2026-03-02", "2026-07-06"]) await termin(tag(t), "no_show");
    const dritter = await termin(tag("2026-11-30"));
    expect(await markiereNoShow(db, dritter, JETZT)).toEqual({ ok: true, anzahl: 3, pruefungAngelegt: true });
    const faelle = await offenePruefungen(db);
    expect(faelle).toHaveLength(1);
    expect(faelle[0]).toMatchObject({ patientId: daten.anna.id, anzahl: 3, status: "offen" });
    expect(faelle[0].noShows).toHaveLength(3);
    expect((await db.patient.findUniqueOrThrow({ where: { id: daten.anna.id } })).onlineGesperrt).toBe(false);
    expect(await identifiziere(db, { geburtsdatum: "1980-04-12", nummer: "T000000001" })).toEqual({ ok: true, patientId: daten.anna.id });
  });

  it("zählt No-Shows nicht mit, die mehr als zwölf Monate zurückliegen", async () => {
    await termin(tag("2025-10-20"), "no_show"); // 13 Monate vor dem dritten
    await termin(tag("2026-08-03"), "no_show");
    const dritter = await termin(tag("2026-11-23"));
    expect(await markiereNoShow(db, dritter, JETZT)).toEqual({ ok: true, anzahl: 2, pruefungAngelegt: false });
    expect(await offenePruefungen(db)).toHaveLength(0);
  });

  it("markiert nur vergangene, noch gebuchte Termine", async () => {
    const zukunft = await termin(tag("2026-12-15"));
    const abgesagt = await termin(tag("2026-11-02"), "abgesagt");
    expect(await markiereNoShow(db, zukunft, JETZT)).toEqual({ ok: false, grund: "noch_nicht_vorbei" });
    expect(await markiereNoShow(db, abgesagt, JETZT)).toEqual({ ok: false, grund: "falscher_status" });
    expect(await markiereNoShow(db, 999999, JETZT)).toEqual({ ok: false, grund: "nicht_gefunden" });
  });

  it("sperrt erst nach der Bestätigung der MFA, danach ist online nichts mehr möglich", async () => {
    for (const t of ["2026-03-02", "2026-07-06"]) await termin(tag(t), "no_show");
    await markiereNoShow(db, await termin(tag("2026-11-30")), JETZT);
    const [fall] = await offenePruefungen(db);

    expect(await entscheideSperre(db, fall.id, true, JETZT)).toBe(true);
    expect((await db.patient.findUniqueOrThrow({ where: { id: daten.anna.id } })).onlineGesperrt).toBe(true);
    expect(await identifiziere(db, { geburtsdatum: "1980-04-12", nummer: "T000000001" })).toEqual({ ok: false, grund: "gesperrt" });
    expect(await offenePruefungen(db)).toHaveLength(0);
    expect(await entscheideSperre(db, fall.id, false, JETZT)).toBe(false); // schon entschieden
  });

  it("lässt bei \"Keine Sperre\" alles offen und legt beim nächsten No-Show einen neuen Fall an", async () => {
    for (const t of ["2026-03-02", "2026-07-06"]) await termin(tag(t), "no_show");
    await markiereNoShow(db, await termin(tag("2026-11-30")), JETZT);
    const [fall] = await offenePruefungen(db);
    expect(await entscheideSperre(db, fall.id, false, JETZT)).toBe(true);
    expect((await db.patient.findUniqueOrThrow({ where: { id: daten.anna.id } })).onlineGesperrt).toBe(false);
    expect((await db.sperrpruefung.findUniqueOrThrow({ where: { id: fall.id } })).status).toBe("verworfen");

    const vierter = await termin(tag("2026-12-04"));
    expect(await markiereNoShow(db, vierter, JETZT)).toEqual({ ok: true, anzahl: 4, pruefungAngelegt: true });
    expect(await offenePruefungen(db)).toHaveLength(1);
  });

  it("legt keinen zweiten offenen Fall an, solange einer wartet", async () => {
    for (const t of ["2026-03-02", "2026-07-06"]) await termin(tag(t), "no_show");
    await markiereNoShow(db, await termin(tag("2026-11-30")), JETZT);
    expect(await markiereNoShow(db, await termin(tag("2026-12-04")), JETZT)).toEqual({ ok: true, anzahl: 4, pruefungAngelegt: false });
    expect(await offenePruefungen(db)).toHaveLength(1);
  });

  it("nimmt eine Markierung zurück und zählt neu, ein offener Fall verschwindet", async () => {
    for (const t of ["2026-03-02", "2026-07-06"]) await termin(tag(t), "no_show");
    const dritter = await termin(tag("2026-11-30"));
    await markiereNoShow(db, dritter, JETZT);
    expect(await offenePruefungen(db)).toHaveLength(1);

    expect(await nimmNoShowZurueck(db, dritter)).toBe(true);
    expect((await db.termin.findUniqueOrThrow({ where: { id: dritter } })).status).toBe("gebucht");
    expect(await offenePruefungen(db)).toHaveLength(0);
    expect(await nimmNoShowZurueck(db, dritter)).toBe(false); // nichts mehr zurückzunehmen
  });
});

describe("BR4: Eine Sperre gilt auch für eine schon begonnene Buchung", () => {
  it("bucht nicht mehr, wenn die MFA während der Reservierung gesperrt hat", async () => {
    const daten = await testdatenAnlegen();
    const patientId = daten.anna.id;
    const r = await reserviere(db, { patientId, arztId: daten.demir.id, terminartId: daten.arten.beratung.id, beginn: berlinZeitpunkt("2026-12-14", "08:00"), jetzt: JETZT });
    if (!r.ok) throw new Error(r.grund);
    await db.patient.update({ where: { id: patientId }, data: { onlineGesperrt: true } });

    expect(await bucheReservierung(db, { reservierungId: r.reservierungId, patientId, jetzt: JETZT })).toEqual({ ok: false, grund: "gesperrt" });
    expect(await db.termin.count()).toBe(0);
    expect(await db.reservierung.count()).toBe(0);
  });
});
