# Praxis Demir & Kollegen · digitale Terminvergabe

Projekt im Modul SB52.2 Smart Applications (HTW Berlin, Wintersemester 2026/27).

Die Gemeinschaftspraxis von Dr. Demir vergibt ihre Termine bisher fast nur telefonisch. Dadurch ist die Anmeldung vor allem morgens dauerhaft ausgelastet. In diesem Projekt leite ich aus zwei Kundengesprächen ein Anforderungsmodell ab und baue daraus anschließend eine Anwendung zur Terminvergabe.

## Stand

Die Anforderungsanalyse ist abgeschlossen, und alle fünf Features aus Phase 1 sind fertig. Dazu kommen die Features aus Phase 2, F-009 und F-010. Mit F-001 können sich Patient:innen anmelden und online Vorsorge, Beratung oder Impfung buchen. Akutslots sind dabei nie sichtbar, und eine gewählte Uhrzeit ist zwei Minuten reserviert. Mit F-002 hat das Praxisteam einen Tageskalender für alle drei Ärzt:innen. Dort legt die MFA Neupatient:innen an, bucht telefonisch und sagt Termine ab. Der Kalender zeigt außerdem jeden Tag, wie viele Termine online und wie viele telefonisch gebucht wurden. Daran misst die Praxis, ob die App die Anrufe wirklich reduziert. Mit F-003 sehen Patient:innen ihre eigenen Termine und können sie bis 24 Stunden vorher selbst absagen. Danach ist die Zeit sofort wieder frei. Mit F-004 trägt die MFA Urlaub, Fortbildung oder Krankheit ein. In diesem Zeitraum sind keine Termine mehr buchbar, und die schon gebuchten Termine erscheinen als Liste, die die MFA Schritt für Schritt umbucht oder absagt. Dazu pflegt sie unter „Sprechzeiten“ die Wochenpläne samt Akutblöcken. Gebuchte Termine, die nach einer Änderung außerhalb liegen, erscheinen dort als Liste. Mit F-005 haben die Ärzt:innen einen eigenen Bereich mit Tagesliste und Notizen. Dabei gelten die Rechte aus der SPEC: MFAs sehen keine Arztnotizen, und wer eine Kolleg:in vertritt, sieht nur Termingrund, MFA-Notiz und Basisakte für diesen einen Termin. Mit F-006 markiert die MFA auf der Terminseite, wer nicht erschienen ist. Beim dritten Mal innerhalb von zwölf Monaten legt das System nur einen Fall unter „Prüfung“ an, und die MFA entscheidet, ob sie die Online-Buchung sperrt. Mit F-007 gehen Bestätigung, Erinnerung und Absage per SMS raus, wenn die Patient:in eingewilligt hat, sonst als Brief. Einen SMS-Anbieter gibt es noch nicht, die SMS stehen deshalb nur im Postausgang (Testbetrieb). Mit F-008 ist bei einem Ausfall der Praxissoftware online keine Buchung möglich, und es wird nichts zwischengespeichert. Eine echte Schnittstelle gibt es noch nicht, die MFA simuliert den Ausfall im Praxisbereich. Mit F-009 beantragen Patient:innen ein Wiederholungsrezept, die Hausärzt:in gibt es frei, und erst dann lässt sich die Abholung buchen, online wie am Telefon. Mit F-010 können Patient:innen nach der Online-Buchung freiwillig ein paar Fragen zur Terminart beantworten. Die Antworten hängen am Termin, und nur die Hausärzt:in kann sie lesen. Ob auch MFAs sie sehen dürfen, ist noch offen. Die Beispielfragen sind erfunden. Damit sind alle Features aus dem Backlog fertig.

## Lokal starten

Voraussetzung: Node.js 20.9 oder neuer.

```
npm install
npm run db:migrate
npx prisma db seed
npm run dev
```

Danach http://localhost:3000 öffnen. Die Datenbank ist eine lokale Datei (`prisma/dev.db`). Der zweite Befehl legt die Tabellen an, der dritte füllt sie mit erfundenen Testdaten.

Zum Ausprobieren eignet sich zum Beispiel Anna Beispiel mit dem Geburtsdatum 12.04.1980 und der Versichertennummer T000000001. Paul Muster (30.09.1975) ist privat versichert und meldet sich mit der Patientennummer 1002 an. Gerd Probe (01.01.1990, T000000003) ist gesperrt und kommt deshalb nicht in die Online-Buchung. Für die Prüfung stehen Paul Muster mit einem offenen Fall und Mehmet Erfunden bereit. Bei Mehmet liegt ein vergangener Termin, den man auf der Terminseite als „Nicht erschienen“ markieren kann. Das wäre sein drittes Mal in zwölf Monaten.

Für den Praxisbereich unter http://localhost:3000/praxis braucht es ein Passwort. Das lege ich einmalig in der Datei `.env` an, die nicht ins Repo kommt:

```
echo 'PRAXIS_PASSWORT="ein-eigenes-passwort"' >> .env
```

Den Bereich für Ärzt:innen gibt es unter http://localhost:3000/arzt. Die Testdaten legen dafür erfundene Passwörter an: `demir-2026`, `schaefer-2026` und `yilmaz-2026`.

Für die Rezepte hat Anna Beispiel je eines in jedem Status. Die offenen Anträge sieht Dr. Demir im Bereich für Ärzt:innen unter „Rezepte“.

Die Tests starten mit `npm test`. Sie legen dafür eine eigene Testdatenbank an.

## Inhalt

| Datei | Inhalt |
|---|---|
| `SPEC.md` | Anforderungsmodell mit Entitäten, Beziehungen, Business Rules, Widersprüchen, Prioritäten und offenen Fragen |
| `AGENTS.md` | Arbeitsregeln, Stack und Design für die Umsetzung |
| `docs/backlog.md` | Features F-001 bis F-010 mit Phase und Status |
| `docs/decisions.md` | Entscheidungen mit Datum und Begründung |
| `docs/architecture.md` | Aufbau der App |
