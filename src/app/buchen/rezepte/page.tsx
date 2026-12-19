import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CalendarPlus, Pill } from "lucide-react";
import { ladeOnlinePatient } from "@/lib/buchung";
import { prisma } from "@/lib/prisma";
import { eigeneRezepte } from "@/lib/rezept";
import { sitzungPatientId } from "@/lib/sitzung";
import { formatTag, formatTagKurz, formatUhrzeit } from "@/lib/zeit";
import { Patientenkopf } from "@/components/patientenkopf";
import { RezeptStatus } from "@/components/rezept-status";
import { Karte, Laden, Meldung, Seitentitel, knopfHaupt } from "@/components/ui";
import { Antragsformular } from "./formular";

export default function RezeptSeite({ searchParams }: PageProps<"/buchen/rezepte">) {
  return (
    <main>
      <Suspense fallback={<Laden />}>
        <Inhalt suche={searchParams as Promise<{ beantragt?: string }>} />
      </Suspense>
    </main>
  );
}

async function Inhalt({ suche }: { suche: Promise<{ beantragt?: string }> }) {
  const patientId = await sitzungPatientId();
  const patient = patientId ? await ladeOnlinePatient(prisma, patientId) : null;
  if (!patient) redirect("/buchen");
  await connection();
  const { beantragt } = await suche;
  const rezepte = await eigeneRezepte(prisma, patient.id);
  const hausarzt = patient.hausarzt ? `${patient.hausarzt.titel} ${patient.hausarzt.name}` : null;

  return (
    <>
      <Patientenkopf name={patient.name} aktiv="rezepte" />
      <Seitentitel titel="Wiederholungsrezept" unterzeile="Beantragen, ärztlich freigeben lassen, dann die Abholung buchen." />
      {beantragt && <Meldung art="hinweis">Ihr Antrag ist bei {hausarzt}. Sobald er freigegeben ist, können Sie hier die Abholung buchen.</Meldung>}

      <Karte className="mb-8 max-w-lg">
        {hausarzt ? (
          <Antragsformular />
        ) : (
          <p className="text-sm text-gedaempft">Bei uns ist noch keine Hausärzt:in für Sie eingetragen. Bitte bestellen Sie das Rezept telefonisch.</p>
        )}
      </Karte>

      {rezepte.length === 0 ? (
        <Karte className="flex flex-col items-center gap-2 py-10 text-center">
          <Pill aria-hidden className="size-8 text-gedaempft" />
          <p className="font-medium">Sie haben noch kein Rezept beantragt.</p>
        </Karte>
      ) : (
        <ul className="flex flex-col gap-4">
          {rezepte.map((r) => (
            <li key={r.id}>
              <Karte className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <p className="flex flex-wrap items-center gap-3">
                    <span className="font-display text-xl font-semibold">{r.medikament}</span>
                    <RezeptStatus status={r.status} />
                  </p>
                  <p className="mt-1 text-sm text-gedaempft tabular-nums">Beantragt am {formatTagKurz(r.beantragtAm)}</p>
                  {r.status === "freigegeben" && r.abholtermin && (
                    <p className="mt-1 text-sm tabular-nums">
                      Abholung: {formatTag(r.abholtermin.beginn)}, {formatUhrzeit(r.abholtermin.beginn)} Uhr
                    </p>
                  )}
                </div>
                {r.status === "freigegeben" && !r.abholtermin && hausarzt && (
                  <Link href={`/buchen/rezepte/${r.id}`} className={knopfHaupt}>
                    <CalendarPlus aria-hidden className="size-4" /> Abholung buchen
                  </Link>
                )}
              </Karte>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
