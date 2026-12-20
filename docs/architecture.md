# architecture.md

Stand: 19.12.2026, nach F-009.

## Stack

| Teil | Wahl | Version |
|---|---|---|
| Framework | Next.js mit App Router und TypeScript | 16.4 |
| Gestaltung | Tailwind CSS, Icons von lucide | 4.3 |
| Datenbank | SQLite, lokale Datei `prisma/dev.db` | – |
| Datenzugriff | Prisma 7 mit dem Treiber `better-sqlite3` | 7.10 |
| Tests | Vitest mit eigener Testdatenbank `prisma/test.db` | 5.1 |

## Aufbau

Die App ist in drei Schichten aufgeteilt. Die Seiten unter `src/app/` zeigen nur an und nehmen Eingaben entgegen. Die Regeln aus der SPEC stecken in `src/lib/`, damit ich sie ohne Oberfläche testen kann. Die Datenbank erreiche ich nur über Prisma.

- `src/app/buchen/`: der Bereich für Patient:innen. Er enthält den Buchungsablauf in vier Schritten (Anmelden, Terminart und Ärzt:in, Uhrzeit, Bestätigen) und unter `meine-termine` die eigenen Termine mit Online-Absage, dazu unter `rezepte` der Antrag auf ein Wiederholungsrezept und die Buchung der Abholung. Die Formulare rufen Server Actions in `aktionen.ts` auf.
- `src/app/praxis/`: der Bereich für die MFAs mit Tageskalender, Kennzahlen, Patient:innen anlegen, telefonisch buchen und absagen unter `abwesenheiten` Urlaub, Fortbildung und Krankheit mit der Liste betroffener Termine sowie unter `pruefung` die Fälle nach wiederholtem Nicht-Erscheinen. Auf der Terminseite markiert die MFA ein Nichterscheinen. Ohne Praxis-Anmeldung ist er nicht erreichbar.
- `src/app/arzt/`: der Bereich für die Ärzt:innen mit eigener Anmeldung, Tagesliste und Termin-Ansicht mit Notizen. Was dort angezeigt wird, hängt davon ab, ob die Ärzt:in die Hausärzt:in ist oder vertritt. Unter `rezepte` gibt die Hausärzt:in Anträge frei.
- `src/lib/buchung.ts`: Anmeldung (BR1), Online-Angebot (BR2), freie Zeiten, Reservierung, Buchung und die Online-Absage mit 24-Stunden-Frist (BR3).
- `src/lib/praxis.ts`: Suche und Anlage von Patient:innen, telefonische Buchung, Absage, Vorschläge für die nächsten freien Termine und die Tageskennzahlen.
- `src/lib/rechte.ts`: die zentrale Stelle für die Rechte. Hier wird entschieden, was MFA, Hausärzt:in und Vertretung zu einem Termin sehen und welche Notizen sie schreiben dürfen.
- `src/lib/rezept.ts`: Antrag auf ein Wiederholungsrezept und die Prüfung, ob eine Abholung gebucht werden darf (F-009). Die Freigabe steht in `rechte.ts`.
- `src/lib/passwort.ts`: speichert und prüft die Passwörter der Ärzt:innen als scrypt-Hash.
- `src/lib/abwesenheit.ts`: Abwesenheiten anlegen, prüfen und löschen sowie die betroffenen Termine finden.
- `src/lib/nachrichten.ts`: legt Bestätigung, Erinnerung und Absage an. Mit Einwilligung als SMS, sonst als Brief. Die SMS ist ein Platzhalter ohne Anbieter (Nachr. 10).
- `src/lib/noshow.ts`: markiert Nichterscheinen, zählt in einem rollierenden Zwölf-Monats-Fenster, legt beim dritten Mal einen Fall zur Prüfung an und setzt die Sperre erst, wenn die MFA es bestätigt (BR4, W1).
- `src/lib/pvs.ts`: Verbindung zur Praxissoftware. Fällt sie aus, ist online nichts buchbar und nichts wird zwischengespeichert (BR5). Der Ausfall wird im Praxisbereich simuliert.
- `src/lib/slots.ts`: berechnet freie Zeiten aus den Sprechzeiten. Die Akutsprechstunde bekommt nur Akutblöcke, alle anderen Terminarten nur normale Sprechzeiten. Belegte Zeiten fallen weg.
- `src/lib/zeit.ts`: rechnet alle Zeiten in Europe/Berlin, auch über die Zeitumstellung.
- `src/lib/sitzung.ts`: drei getrennte Anmeldungen über signierte Cookies für Patient:innen, Praxisteam und Ärzt:innen. Patient:innen bleiben 30 Minuten angemeldet, die anderen einen Arbeitstag lang. Ein Cookie gilt jeweils nur für seinen Bereich.
- `prisma/schema.prisma`: Datenmodell. `prisma/seed.ts` legt erfundene Testdaten an.
- `tests/`: Tests für BR1, BR2, BR3, den Schutz vor Doppelbuchungen, den Praxisbereich, die Abwesenheiten, die Rechte bei Notizen und Vertretung die No-Show-Zählung, die Nachrichten, den Ausfall der Praxissoftware und die Wiederholungsrezepte.

## Sprechzeiten

Die Wochenpläne pflegt die MFA unter `/praxis/sprechzeiten`, die Regeln stehen in `src/lib/sprechzeit.ts`. Aus den Blöcken entstehen die freien Zeiten, Akutblöcke nur für die Akutsprechstunde.

## Doppelbuchungen

Eine Uhrzeit kann nur einmal vergeben werden. Wählt jemand eine Uhrzeit, lege ich zuerst eine Reservierung für zwei Minuten an. Erst beim Bestätigen wird daraus ein Termin. Beide Schritte laufen in einer Datenbank-Transaktion und prüfen dort noch einmal, ob sich etwas überschneidet. Die Prüfung nur in der Oberfläche würde nicht reichen, da zwei Personen gleichzeitig dieselbe Seite offen haben können. Zusätzlich lehnt die Datenbank selbst zwei überschneidende Termine bei derselben Ärzt:in ab (Trigger in der Migration `doppelbuchung_sperre`).

Die MFA bucht am Telefon direkt, ohne Reservierung. Läuft gerade eine Online-Reservierung, ist diese Zeit aber auch für sie belegt. Umgekehrt scheitert eine Online-Buchung, wenn die MFA die Zeit inzwischen vergeben hat. Abwesenheiten zählen in derselben Prüfung wie belegte Zeiten.

## Wichtige Befehle

| Befehl | Wofür |
|---|---|
| `npm install` | Pakete installieren, erzeugt auch den Prisma-Client |
| `npm run db:migrate` | Datenbank auf den Stand des Schemas bringen und den Prisma-Client neu erzeugen |
| `npx prisma db seed` | Testdaten anlegen |
| `npm run dev` | App starten, danach http://localhost:3000 |
| `npm test` | Tests ausführen |
