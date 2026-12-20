-- Doppelbuchungen verhindert zusätzlich die Datenbank selbst: Zwei nicht abgesagte Termine
-- bei derselben Ärzt:in dürfen sich nicht überschneiden. Die Länge kommt aus der Terminart.
-- Achtung: Baut eine spätere Migration die Tabelle "Termin" neu auf, gehen die Trigger verloren
-- und müssen dort wieder angelegt werden. Der Test in tests/buchung.test.ts merkt das.

CREATE TRIGGER "Termin_keine_Doppelbuchung_neu"
BEFORE INSERT ON "Termin"
WHEN NEW."status" <> 'abgesagt'
BEGIN
  SELECT RAISE(ABORT, 'DOPPELBUCHUNG')
  WHERE EXISTS (
    SELECT 1 FROM "Termin" t
    JOIN "Terminart" alt ON alt."id" = t."terminartId"
    JOIN "Terminart" neu ON neu."id" = NEW."terminartId"
    WHERE t."arztId" = NEW."arztId"
      AND t."status" <> 'abgesagt'
      AND unixepoch(t."beginn") < unixepoch(NEW."beginn") + neu."dauerMinuten" * 60
      AND unixepoch(t."beginn") + alt."dauerMinuten" * 60 > unixepoch(NEW."beginn")
  );
END;

CREATE TRIGGER "Termin_keine_Doppelbuchung_aenderung"
BEFORE UPDATE OF "arztId", "beginn", "terminartId", "status" ON "Termin"
WHEN NEW."status" <> 'abgesagt'
  AND (OLD."status" = 'abgesagt' OR NEW."arztId" <> OLD."arztId" OR NEW."beginn" <> OLD."beginn" OR NEW."terminartId" <> OLD."terminartId")
BEGIN
  SELECT RAISE(ABORT, 'DOPPELBUCHUNG')
  WHERE EXISTS (
    SELECT 1 FROM "Termin" t
    JOIN "Terminart" alt ON alt."id" = t."terminartId"
    JOIN "Terminart" neu ON neu."id" = NEW."terminartId"
    WHERE t."id" <> NEW."id"
      AND t."arztId" = NEW."arztId"
      AND t."status" <> 'abgesagt'
      AND unixepoch(t."beginn") < unixepoch(NEW."beginn") + neu."dauerMinuten" * 60
      AND unixepoch(t."beginn") + alt."dauerMinuten" * 60 > unixepoch(NEW."beginn")
  );
END;
