import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CalendarX2, ChevronLeft, ChevronRight } from "lucide-react";
import { BUCHBAR_TAGE_IM_VORAUS, freieSlots, ladeOnlinePatient } from "@/lib/buchung";
import { prisma } from "@/lib/prisma";
import { pvsVerbunden } from "@/lib/pvs";
import { abholbaresRezept, REZEPT_ABHOLUNG } from "@/lib/rezept";
import { sitzungPatientId } from "@/lib/sitzung";
import { berlinTag, berlinZeitpunkt, formatTag, formatUhrzeit, istGueltigerTag, tagPlus, wochentag } from "@/lib/zeit";
import { Patientenkopf } from "@/components/patientenkopf";
import { PvsHinweis } from "@/components/pvs-hinweis";
import { Karte, Laden, Meldung, Seitentitel, knopfNeben } from "@/components/ui";
import { reservierenAktion } from "../../aktionen";

type Suche = { ab?: string; fehler?: string };

const FEHLERTEXT: Record<string, string> = {
  belegt: "Diese Uhrzeit ist gerade vergeben worden. Bitte wählen Sie eine andere.",
  abgelaufen: "Ihre Reservierung ist abgelaufen. Bitte wählen Sie die Uhrzeit neu.",
};

export default function AbholungSeite({ params, searchParams }: PageProps<"/buchen/rezepte/[id]">) {
  return (
    <main>
      <Suspense fallback={<Laden />}>
        <Inhalt params={params} suche={searchParams as Promise<Suche>} />
      </Suspense>
    </main>
  );
}

async function Inhalt({ params, suche }: { params: Promise<{ id: string }>; suche: Promise<Suche> }) {
  const patientId = await sitzungPatientId();
  const patient = patientId ? await ladeOnlinePatient(prisma, patientId) : null;
  if (!patient) redirect("/buchen");
  await connection();
  const { id } = await params;
  const { ab, fehler } = await suche;
  const rezept = Number.isInteger(Number(id)) ? await abholbaresRezept(prisma, patient.id, Number(id)) : null;
  // Ohne Freigabe oder mit schon gebuchter Abholung geht es zurück zur Liste
  if (!rezept || !patient.hausarzt) redirect("/buchen/rezepte");

  const kopf = <Patientenkopf name={patient.name} aktiv="rezepte" />;
  if (!(await pvsVerbunden(prisma))) {
    return (
      <>
        {kopf}
        <PvsHinweis />
      </>
    );
  }

  const art = await prisma.terminart.findUniqueOrThrow({ where: { bezeichnung: REZEPT_ABHOLUNG } });
  const jetzt = new Date();
  const heute = berlinTag(jetzt);
  const start = ab && istGueltigerTag(ab) && ab >= heute ? ab : heute;
  const tage = await freieSlots(prisma, {
    arztId: patient.hausarzt.id,
    terminartId: art.id,
    abTag: start,
    tage: 7,
    jetzt,
    patientId: patient.id,
    modus: "abholung",
  });
  const werktage = (tage ?? []).filter((t) => wochentag(t.tag) <= 5);
  const zurueck = tagPlus(start, -7) >= heute ? tagPlus(start, -7) : start > heute ? heute : null;
  const weiter = tagPlus(start, 7) < tagPlus(heute, BUCHBAR_TAGE_IM_VORAUS) ? tagPlus(start, 7) : null;

  return (
    <>
      {kopf}
      <Seitentitel
        titel="Abholung buchen"
        unterzeile={`${rezept.medikament} · ${art.dauerMinuten} Minuten bei ${patient.hausarzt.titel} ${patient.hausarzt.name}`}
      />
      {fehler && FEHLERTEXT[fehler] && <Meldung art="fehler">{FEHLERTEXT[fehler]}</Meldung>}

      <div className="mb-4 flex flex-wrap justify-between gap-2">
        <Link href="/buchen/rezepte" className={knopfNeben}>
          Zurück zu den Rezepten
        </Link>
        <div className="flex gap-2">
          {zurueck && (
            <Link href={`/buchen/rezepte/${rezept.id}?ab=${zurueck}`} className={knopfNeben}>
              <ChevronLeft aria-hidden className="size-4" /> Früher
            </Link>
          )}
          {weiter && (
            <Link href={`/buchen/rezepte/${rezept.id}?ab=${weiter}`} className={knopfNeben}>
              Später <ChevronRight aria-hidden className="size-4" />
            </Link>
          )}
        </div>
      </div>

      {werktage.every((t) => t.slots.length === 0) ? (
        <Karte className="flex flex-col items-center gap-3 py-10 text-center">
          <CalendarX2 aria-hidden className="size-8 text-gedaempft" />
          <p className="font-medium">Keine freien Zeiten in diesem Zeitraum</p>
          <p className="text-sm text-gedaempft">Schauen Sie in der nächsten Woche oder rufen Sie in der Praxis an.</p>
        </Karte>
      ) : (
        <div className="flex flex-col gap-4">
          {werktage.map((t) => (
            <Karte key={t.tag} className="p-5">
              <h2 className="mb-3 font-medium">{formatTag(berlinZeitpunkt(t.tag, "12:00"))}</h2>
              {t.slots.length === 0 ? (
                <p className="text-sm text-gedaempft">An diesem Tag ist nichts frei.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {t.slots.map((s) => (
                    <form key={s.toISOString()} action={reservierenAktion}>
                      <input type="hidden" name="art" value={art.id} />
                      <input type="hidden" name="arzt" value={patient.hausarzt!.id} />
                      <input type="hidden" name="rezept" value={rezept.id} />
                      <input type="hidden" name="beginn" value={s.toISOString()} />
                      <input type="hidden" name="ab" value={start} />
                      <button className="rounded-lg border border-linie bg-white px-3 py-1.5 text-sm font-medium tabular-nums transition hover:border-petrol hover:bg-petrol-hell">
                        {formatUhrzeit(s)}
                      </button>
                    </form>
                  ))}
                </div>
              )}
            </Karte>
          ))}
        </div>
      )}
    </>
  );
}
