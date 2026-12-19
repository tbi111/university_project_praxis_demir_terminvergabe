import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Check, Pill } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { offeneRezepte } from "@/lib/rechte";
import { sitzungArztId } from "@/lib/sitzung";
import { formatTagKurz } from "@/lib/zeit";
import { Karte, Laden, Meldung, Seitentitel, knopfHaupt } from "@/components/ui";
import { ArztKopf } from "../kopf";
import { rezeptFreigeben } from "../aktionen";

type Suche = { freigegeben?: string; fehler?: string };

export default function ArztRezepte({ searchParams }: PageProps<"/arzt/rezepte">) {
  return (
    <main>
      <Suspense fallback={<Laden />}>
        <Inhalt suche={searchParams as Promise<Suche>} />
      </Suspense>
    </main>
  );
}

async function Inhalt({ suche }: { suche: Promise<Suche> }) {
  const arztId = await sitzungArztId();
  const arzt = arztId ? await prisma.arzt.findUnique({ where: { id: arztId } }) : null;
  if (!arzt) redirect("/arzt/anmelden");
  await connection();
  const { freigegeben, fehler } = await suche;
  const offen = await offeneRezepte(prisma, arzt.id);

  return (
    <>
      <ArztKopf name={`${arzt.titel} ${arzt.name}`} aktiv="rezepte" />
      <Seitentitel titel="Rezeptanträge" unterzeile="Offene Anträge Ihrer Patient:innen. Erst nach der Freigabe kann die Abholung gebucht werden." />
      {freigegeben && <Meldung art="hinweis">Das Rezept ist freigegeben.</Meldung>}
      {fehler && <Meldung art="fehler">Dieser Antrag ist nicht mehr offen.</Meldung>}

      {offen.length === 0 ? (
        <Karte className="flex flex-col items-center gap-2 py-12 text-center">
          <Pill aria-hidden className="size-8 text-gedaempft" />
          <p className="font-medium">Keine offenen Anträge.</p>
        </Karte>
      ) : (
        <ul className="flex flex-col gap-3">
          {offen.map((r) => (
            <li key={r.id}>
              <Karte className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <p className="font-display text-xl font-semibold">{r.medikament}</p>
                  <p className="text-sm text-gedaempft tabular-nums">
                    {r.patient.name} · geb. {r.patient.geburtsdatum.split("-").reverse().join(".")} · beantragt am {formatTagKurz(r.beantragtAm)}
                  </p>
                </div>
                <form action={rezeptFreigeben}>
                  <input type="hidden" name="rezept" value={r.id} />
                  <button className={knopfHaupt}>
                    <Check aria-hidden className="size-4" /> Freigeben
                  </button>
                </form>
              </Karte>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
