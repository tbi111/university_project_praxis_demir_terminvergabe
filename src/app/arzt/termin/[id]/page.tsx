import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Lock } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { sichtAufTermin } from "@/lib/rechte";
import { sitzungArztId } from "@/lib/sitzung";
import { berlinTag, formatTag, formatTagKurz, formatUhrzeit } from "@/lib/zeit";
import { Antwortliste } from "@/components/antworten";
import { Notizliste, NotizFormular } from "@/components/notizen";
import { Karte, Laden, Meldung, knopfNeben } from "@/components/ui";
import { ArztKopf } from "../../kopf";
import { arztNotiz } from "../../aktionen";

type Suche = { notiz?: string; fehler?: string };

export default function ArztTermin({ params, searchParams }: PageProps<"/arzt/termin/[id]">) {
  return (
    <main>
      <Suspense fallback={<Laden />}>
        <Inhalt params={params} suche={searchParams as Promise<Suche>} />
      </Suspense>
    </main>
  );
}

async function Inhalt({ params, suche }: { params: Promise<{ id: string }>; suche: Promise<Suche> }) {
  const arztId = await sitzungArztId();
  const arzt = arztId ? await prisma.arzt.findUnique({ where: { id: arztId } }) : null;
  if (!arzt) redirect("/arzt/anmelden");
  const { id } = await params;
  const s = await suche;
  const sicht = Number.isInteger(Number(id)) ? await sichtAufTermin(prisma, { art: "arzt", arztId: arzt.id }, Number(id)) : null;

  if (!sicht) {
    return (
      <>
        <ArztKopf name={`${arzt.titel} ${arzt.name}`} />
        <Karte className="mx-auto flex max-w-lg flex-col items-center gap-3 py-10 text-center">
          <Lock aria-hidden className="size-8 text-gedaempft" />
          <p className="font-medium">Kein Zugriff auf diesen Termin.</p>
          <p className="text-sm text-gedaempft">Sie sehen nur Ihre eigenen Patient:innen und Termine, die Sie vertreten.</p>
          <Link href="/arzt/heute" className={knopfNeben}>
            Zur Tagesliste
          </Link>
        </Karte>
      </>
    );
  }

  const { termin, basisakte, modus } = sicht;
  const vertretung = modus === "vertretung";

  return (
    <>
      <ArztKopf name={`${arzt.titel} ${arzt.name}`} />
      <p className="text-sm text-gedaempft">
        <Link href={`/arzt/heute?tag=${berlinTag(termin.beginn)}`} className="hover:text-petrol">
          Tagesliste
        </Link>{" "}
        /
      </p>
      <h1 className="mb-1 font-display text-3xl font-semibold tracking-tight">{basisakte.name}</h1>
      <p className="mb-6 text-gedaempft tabular-nums">
        {formatTag(termin.beginn)}, {formatUhrzeit(termin.beginn)} Uhr · {termin.terminart.bezeichnung} bei {termin.arzt.titel} {termin.arzt.name}
      </p>

      {vertretung && (
        <Meldung art="hinweis">
          <span className="font-semibold">Vertretung:</span>
          Sie sehen nur Termingrund, MFA-Notiz und Basisakte für diesen einen Termin. Ihre Notiz geht an die Hausärzt:in.
        </Meldung>
      )}
      {s.notiz && <Meldung art="hinweis">Die Notiz ist gespeichert.</Meldung>}
      {s.fehler && <Meldung art="fehler">Die Notiz konnte nicht gespeichert werden. Bitte mindestens zwei Zeichen eingeben.</Meldung>}

      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Karte>
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-gedaempft">Basisakte</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
            <dt className="text-gedaempft">Patientennummer</dt>
            <dd className="font-medium tabular-nums">{basisakte.id}</dd>
            <dt className="text-gedaempft">Geburtsdatum</dt>
            <dd className="font-medium tabular-nums">{basisakte.geburtsdatum.split("-").reverse().join(".")}</dd>
            <dt className="text-gedaempft">Termingrund</dt>
            <dd className="font-medium">{termin.terminart.bezeichnung}</dd>
            {sicht.hausarzt && (
              <>
                <dt className="text-gedaempft">Hausärzt:in</dt>
                <dd className="font-medium">
                  {sicht.hausarzt.titel} {sicht.hausarzt.name}
                </dd>
              </>
            )}
          </dl>
        </Karte>

        <Karte>
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-gedaempft">Notizen zu diesem Termin</h2>
          <Notizliste notizen={sicht.notizen} />
          <NotizFormular
            aktion={arztNotiz}
            terminId={termin.id}
            label={vertretung ? "Notiz für die Hausärzt:in" : "Interne Notiz"}
            hinweis={vertretung ? "Wird als Vertretungsnotiz gespeichert." : "Nur für Ärzt:innen sichtbar, nicht für die MFAs."}
          />
        </Karte>
      </div>

      {sicht.antworten && (
        <Karte className="mt-6">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-gedaempft">Fragebogen der Patient:in</h2>
          <Antwortliste antworten={sicht.antworten} />
        </Karte>
      )}

      {modus === "hausarzt" && sicht.verlauf.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gedaempft">Weitere Termine dieser Patient:in</h2>
          <ul className="flex flex-col gap-3">
            {sicht.verlauf.map((v) => (
              <li key={v.id}>
                <Karte className="p-4">
                  <p className="mb-2 text-sm">
                    <span className="font-medium tabular-nums">
                      {formatTagKurz(v.beginn)}, {formatUhrzeit(v.beginn)} Uhr
                    </span>{" "}
                    · {v.terminart.bezeichnung} bei {v.arzt.titel} {v.arzt.name}
                    {v.status === "abgesagt" && <span className="ml-2 rounded-full bg-fehler-hell px-2 py-0.5 text-xs text-fehler">abgesagt</span>}
                  </p>
                  <Notizliste notizen={v.notizen} leer="Keine Notizen." />
                  {v.antworten && (
                    <div className="mt-3 border-t border-linie pt-3">
                      <Antwortliste antworten={v.antworten} />
                    </div>
                  )}
                </Karte>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
