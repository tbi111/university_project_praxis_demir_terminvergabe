// Testdaten für die Praxis Demir & Kollegen. Alle Personen und Nummern sind erfunden.
// Start: npx prisma db seed
import "dotenv/config";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client";
import { erzeugeErinnerungen, legeNachrichtAn } from "../src/lib/nachrichten";
import { hashPasswort } from "../src/lib/passwort";
import { berlinTag, berlinZeitpunkt, plusMinuten, tagPlus, wochentag } from "../src/lib/zeit";

const db = new PrismaClient({
  adapter: new PrismaBetterSqlite3({ url: process.env.DATABASE_URL ?? "file:./prisma/dev.db" }),
});

async function main() {
  await db.praxissoftware.deleteMany();
  await db.nachricht.deleteMany();
  await db.sperrpruefung.deleteMany();
  await db.notiz.deleteMany();
  await db.abwesenheit.deleteMany();
  await db.reservierung.deleteMany();
  await db.fragebogenantwort.deleteMany();
  await db.fragebogen.deleteMany();
  await db.termin.deleteMany();
  await db.wiederholungsrezept.deleteMany();
  await db.sprechzeit.deleteMany();
  await db.arztTerminart.deleteMany();
  await db.patient.deleteMany();
  await db.arzt.deleteMany();
  await db.terminart.deleteMany();

  // Terminarten laut Kundin (Nachr. 3, 4). Vorsorge mit 30 Minuten (Annahme, Nachr. 3 offen).
  const arten = [
    { bezeichnung: "Beratung", dauerMinuten: 15, onlineBuchbar: true },
    { bezeichnung: "Vorsorge", dauerMinuten: 30, onlineBuchbar: true },
    { bezeichnung: "Impfung", dauerMinuten: 10, onlineBuchbar: true },
    { bezeichnung: "Blutabnahme", dauerMinuten: 10, onlineBuchbar: false },
    { bezeichnung: "Rezept-Abholung", dauerMinuten: 5, onlineBuchbar: false },
    { bezeichnung: "Akutsprechstunde", dauerMinuten: 10, onlineBuchbar: false },
    { bezeichnung: "Erstgespräch", dauerMinuten: 30, onlineBuchbar: false },
  ];
  const terminart: Record<string, number> = {};
  for (const a of arten) terminart[a.bezeichnung] = (await db.terminart.create({ data: a })).id;

  // Fragebögen je Terminart (F-010). Die Fragen sind erfunden, die SPEC nennt keine.
  const jaNein = ["Ja", "Nein"];
  const boegen = [
    { art: "Beratung", fragen: [{ id: "anlass", text: "Worum geht es bei Ihrem Termin?" }, { id: "dauer", text: "Seit wann besteht das Anliegen?", optionen: ["Seit wenigen Tagen", "Seit einigen Wochen", "Schon länger"] }] },
    { art: "Vorsorge", fragen: [{ id: "beschwerden", text: "Haben Sie zurzeit Beschwerden? Wenn ja, welche?" }, { id: "medikamente", text: "Nehmen Sie regelmäßig Medikamente?", optionen: jaNein }] },
    { art: "Impfung", fragen: [{ id: "welche", text: "Welche Impfung wünschen Sie?" }, { id: "impfpass", text: "Können Sie Ihren Impfpass mitbringen?", optionen: jaNein }] },
  ];
  for (const { art, fragen } of boegen) await db.fragebogen.create({ data: { terminartId: terminart[art], titel: `Vor Ihrem Termin: ${art}`, fragen } });

  // Demo-Passwörter für den Bereich der Ärzt:innen, gespeichert nur als Hash (siehe README)
  const demir = await db.arzt.create({ data: { name: "Demir", titel: "Dr.", passwortHash: hashPasswort("demir-2026") } });
  const schaefer = await db.arzt.create({ data: { name: "Schäfer", titel: "Dr.", passwortHash: hashPasswort("schaefer-2026") } });
  const yilmaz = await db.arzt.create({ data: { name: "Yilmaz", titel: "Dr.", passwortHash: hashPasswort("yilmaz-2026") } });

  // Impfungen macht nur Dr. Demir (Nachr. 3)
  for (const [bezeichnung, id] of Object.entries(terminart)) {
    await db.arztTerminart.create({ data: { arztId: demir.id, terminartId: id } });
    if (bezeichnung !== "Impfung") {
      await db.arztTerminart.create({ data: { arztId: schaefer.id, terminartId: id } });
      await db.arztTerminart.create({ data: { arztId: yilmaz.id, terminartId: id } });
    }
  }

  // Wochenpläne: Dr. Demir nach Nachr. 18, Dr. Schäfer und Dr. Yilmaz erfunden (Nachr. 18 offen).
  // Pro Tag acht Akutslots für die Praxis: vier vormittags, vier nachmittags (BR2).
  type Block = [arztId: number, wochentag: number, beginn: string, ende: string, akut?: boolean];
  const bloecke: Block[] = [];
  for (const tag of [1, 2, 3, 4, 5]) {
    bloecke.push([demir.id, tag, "08:00", "11:00"], [demir.id, tag, "11:00", "11:40", true]);
    if (tag !== 3) bloecke.push([demir.id, tag, "14:00", "16:00"]);
  }
  for (const tag of [1, 2, 4, 5]) {
    bloecke.push([schaefer.id, tag, "09:00", "12:00"], [schaefer.id, tag, "15:00", "18:00"]);
  }
  bloecke.push([schaefer.id, 3, "09:00", "12:00"]);
  for (const tag of [1, 3, 5]) bloecke.push([yilmaz.id, tag, "08:00", "12:00"]);
  for (const tag of [2, 4]) bloecke.push([yilmaz.id, tag, "13:00", "18:00"]);
  for (const tag of [1, 2, 3, 4, 5]) bloecke.push([yilmaz.id, tag, "16:00", "16:40", true]);
  for (const [arztId, wochentag, beginn, ende, akut] of bloecke) {
    await db.sprechzeit.create({ data: { arztId, wochentag, beginn, ende, akut: akut ?? false } });
  }

  const patienten = [
    { id: 1001, name: "Anna Beispiel", geburtsdatum: "1980-04-12", versichertennummer: "T000000001", hausarztId: demir.id },
    { id: 1002, name: "Paul Muster", geburtsdatum: "1975-09-30", versichertennummer: null, hausarztId: schaefer.id },
    { id: 1003, name: "Gerd Probe", geburtsdatum: "1990-01-01", versichertennummer: "T000000003", hausarztId: demir.id, onlineGesperrt: true },
    { id: 1004, name: "Lena Fiktiv", geburtsdatum: "1992-07-08", versichertennummer: "T000000004", hausarztId: yilmaz.id },
    { id: 1005, name: "Mehmet Erfunden", geburtsdatum: "1968-11-02", versichertennummer: "T000000005", hausarztId: demir.id },
    { id: 1006, name: "Sophie Platzhalter", geburtsdatum: "2001-03-15", versichertennummer: "T000000006", hausarztId: schaefer.id },
    { id: 1007, name: "Jonas Testmann", geburtsdatum: "1985-12-24", versichertennummer: null, hausarztId: yilmaz.id },
    { id: 1008, name: "Emine Demo", geburtsdatum: "1959-05-20", versichertennummer: "T000000008", hausarztId: demir.id },
    { id: 1009, name: "Karl Ausgedacht", geburtsdatum: "1949-02-11", versichertennummer: "T000000009", hausarztId: schaefer.id },
    { id: 1010, name: "Mia Vorlage", geburtsdatum: "2010-09-01", versichertennummer: "T000000010", hausarztId: yilmaz.id },
  ];
  for (const p of patienten) await db.patient.create({ data: { ...p, smsEinwilligung: p.id % 2 === 1 } });

  // Beispieltermine für die nächsten fünf Werktage, damit der Kalender nicht leer ist.
  // Ein Teil ist "heute" gebucht, damit die Kennzahlen online/telefonisch etwas zeigen.
  const jetzt = new Date();
  const plan: [arztId: number, uhrzeit: string, art: string][] = [
    [demir.id, "08:00", "Vorsorge"], [demir.id, "08:30", "Beratung"], [demir.id, "09:10", "Impfung"], [demir.id, "10:00", "Blutabnahme"],
    [schaefer.id, "09:00", "Beratung"], [schaefer.id, "09:30", "Vorsorge"], [schaefer.id, "15:00", "Erstgespräch"],
    [yilmaz.id, "08:15", "Beratung"], [yilmaz.id, "09:00", "Vorsorge"], [yilmaz.id, "13:30", "Beratung"],
  ];
  let tag = berlinTag(jetzt);
  let werktage = 0;
  let nr = 0;
  while (werktage < 5) {
    tag = tagPlus(tag, 1);
    if (wochentag(tag) > 5) continue;
    werktage++;
    for (const [arztId, uhrzeit, art] of plan) {
      const passt = bloecke.some(([a, w, b, e, akut]) => a === arztId && w === wochentag(tag) && !akut && b <= uhrzeit && uhrzeit < e);
      if (!passt || (nr + werktage) % 3 === 0) {
        nr++;
        continue;
      }
      await db.termin.create({
        data: {
          patientId: patienten[nr % patienten.length].id,
          arztId,
          terminartId: terminart[art],
          beginn: berlinZeitpunkt(tag, uhrzeit),
          quelle: nr % 3 === 1 ? "telefon" : "online",
          erstelltAm: werktage === 1 ? jetzt : plusMinuten(jetzt, -60 * 24 * (nr % 4 + 1)),
        },
      });
      nr++;
    }
    // Anna Beispiel bekommt an den ersten beiden Werktagen je einen Termin, damit "Meine Termine" etwas zeigt.
    // Liegt der erste davon weniger als 24 Stunden in der Zukunft, sieht man dort den Hinweis zur telefonischen Absage.
    if (werktage <= 2) {
      await db.termin.create({
        data: { patientId: 1001, arztId: demir.id, terminartId: terminart["Beratung"], beginn: berlinZeitpunkt(tag, "10:30"), quelle: "online", erstelltAm: plusMinuten(jetzt, -60 * 24 * 3) },
      });
    }
    // Dr. Schäfer ist am zweiten Werktag auf Fortbildung. Die Termine an dem Tag stehen dann in der Liste "betroffene Termine".
    if (werktage === 2) {
      await db.abwesenheit.create({ data: { arztId: schaefer.id, von: berlinZeitpunkt(tag, "00:00"), bis: berlinZeitpunkt(tagPlus(tag, 1), "00:00"), grund: "Fortbildung" } });
    }
    // Ein heute online abgesagter Termin für die Kennzahl im Praxiskalender
    if (werktage === 3) {
      await db.termin.create({
        data: {
          patientId: 1004, arztId: yilmaz.id, terminartId: terminart["Beratung"], beginn: berlinZeitpunkt(tag, "13:45"),
          quelle: "online", erstelltAm: plusMinuten(jetzt, -60 * 24 * 5), status: "abgesagt", abgesagtAm: jetzt, abgesagtUeber: "online",
        },
      });
    }
  }

  // No-Shows (F-006): Paul Muster hat dreimal gefehlt, der Fall wartet auf die MFA. Mehmet Erfunden hat zweimal gefehlt und einen
  // vergangenen Termin, den man selbst als "nicht erschienen" markieren kann. Gerd Probe war schon geprüft und ist gesperrt.
  const heuteTag = berlinTag(jetzt);
  const vergangen = (patientId: number, tageZurueck: number, status: string, uhrzeit = "09:00") =>
    db.termin.create({
      data: {
        patientId, arztId: demir.id, terminartId: terminart["Beratung"], beginn: berlinZeitpunkt(tagPlus(heuteTag, -tageZurueck), uhrzeit),
        status, quelle: "online", erstelltAm: plusMinuten(jetzt, -60 * 24 * (tageZurueck + 7)),
      },
    });
  for (const t of [150, 90, 20]) await vergangen(1002, t, "no_show");
  await db.sperrpruefung.create({ data: { patientId: 1002, anzahl: 3, ausgeloestAm: plusMinuten(jetzt, -60 * 24 * 20) } });
  for (const t of [200, 60]) await vergangen(1005, t, "no_show");
  await vergangen(1005, 2, "gebucht", "10:15");
  for (const t of [300, 240, 180]) await vergangen(1003, t, "no_show");
  await db.sperrpruefung.create({ data: { patientId: 1003, anzahl: 3, status: "gesperrt", ausgeloestAm: plusMinuten(jetzt, -60 * 24 * 175), entschiedenAm: plusMinuten(jetzt, -60 * 24 * 170) } });

  // Notizen: MFA-Notizen zum Termingrund und eine interne Notiz der Hausärzt:in (alles erfunden)
  const gruende = ["Husten seit einer Woche", "Möchte Impfstatus prüfen lassen", "Rückfrage zu Laborwerten", "Wiederkehrende Kopfschmerzen", "Check-up, letzter vor zwei Jahren"];
  const alle = await db.termin.findMany({ where: { status: "gebucht" }, orderBy: { beginn: "asc" } });
  for (const [i, t] of alle.entries()) {
    if (i % 2 === 0) await db.notiz.create({ data: { terminId: t.id, typ: "mfa", text: gruende[i % gruende.length] } });
  }
  const frueher = await db.termin.create({
    data: { patientId: 1001, arztId: demir.id, terminartId: terminart["Vorsorge"], beginn: berlinZeitpunkt(tagPlus(berlinTag(jetzt), -21), "08:00"), status: "wahrgenommen", quelle: "telefon", erstelltAm: plusMinuten(jetzt, -60 * 24 * 30) },
  });
  await db.notiz.create({ data: { terminId: frueher.id, typ: "arzt_intern", text: "Blutdruck leicht erhöht, in drei Wochen kontrollieren", verfasserId: demir.id } });

  // Nachrichten (F-007): zu jedem kommenden Termin gibt es die Bestätigung, so wie sie bei der Buchung entstanden wäre.
  // Patient:innen mit Einwilligung bekommen eine SMS, die anderen einen Brief. Dazu die Erinnerungen für die nächsten 24 Stunden.
  const kommende = await db.termin.findMany({ where: { status: "gebucht", beginn: { gt: jetzt } }, orderBy: { id: "asc" } });
  for (const t of kommende) await legeNachrichtAn(db, t.id, "bestaetigung", t.erstelltAm);
  const abgesagt = await db.termin.findMany({ where: { status: "abgesagt" } });
  for (const t of abgesagt) await legeNachrichtAn(db, t.id, "absage", t.abgesagtAm ?? jetzt);
  await erzeugeErinnerungen(db, jetzt);
  // Ein Teil der Briefe ist schon raus, der Rest bleibt für die Liste der MFA offen
  const briefe = await db.nachricht.findMany({ where: { kanal: "brief" }, orderBy: { id: "asc" } });
  for (const [i, b] of briefe.entries()) if (i % 2 === 0) await db.nachricht.update({ where: { id: b.id }, data: { status: "versendet", versendetAm: plusMinuten(b.erstelltAm, 60 * 5) } });

  // Wiederholungsrezepte (F-009): Anna Beispiel hat je eines in jedem Status, Emine Demo wartet auf Dr. Demir
  const vorTagen = (n: number) => plusMinuten(jetzt, -60 * 24 * n);
  const abgeholt = await db.wiederholungsrezept.create({
    data: { patientId: 1001, medikament: "Beispielpräparat C 10 mg", status: "abgeholt", beantragtAm: vorTagen(40), freigegebenAm: vorTagen(39), freigegebenVonId: demir.id },
  });
  await db.termin.create({
    data: {
      patientId: 1001, arztId: demir.id, terminartId: terminart["Rezept-Abholung"], beginn: berlinZeitpunkt(tagPlus(heuteTag, -35), "08:45"),
      status: "wahrgenommen", quelle: "online", erstelltAm: vorTagen(38), rezeptId: abgeholt.id,
    },
  });
  await db.wiederholungsrezept.create({
    data: { patientId: 1001, medikament: "Beispielpräparat A 50 mg", status: "freigegeben", beantragtAm: vorTagen(3), freigegebenAm: vorTagen(2), freigegebenVonId: demir.id },
  });
  await db.wiederholungsrezept.create({ data: { patientId: 1001, medikament: "Beispielpräparat B 5 mg", beantragtAm: vorTagen(1) } });
  await db.wiederholungsrezept.create({ data: { patientId: 1008, medikament: "Beispielpräparat D 100 mg", beantragtAm: vorTagen(1) } });

  console.log(`Testdaten angelegt: ${arten.length} Terminarten, 3 Ärzt:innen, ${bloecke.length} Sprechzeiten, ${patienten.length} Patient:innen, ${await db.termin.count()} Termine, ${await db.abwesenheit.count()} Abwesenheit, ${await db.notiz.count()} Notizen, ${await db.nachricht.count()} Nachrichten`);
}

main().finally(() => db.$disconnect());
