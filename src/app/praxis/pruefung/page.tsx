import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Ban, CircleCheck, ShieldCheck } from "lucide-react";
import { entschiedenePruefungen, offenePruefungen } from "@/lib/noshow";
import { prisma } from "@/lib/prisma";
import { istPraxisSitzung } from "@/lib/sitzung";
import { formatTag, formatUhrzeit } from "@/lib/zeit";
import { Karte, Laden, Meldung, Seitentitel, knopfHaupt, knopfNeben } from "@/components/ui";
import { PraxisKopf } from "../kopf";
import { sperreEntscheiden } from "../aktionen";

type Suche = { entschieden?: string; fehler?: string };

export default function PruefungSeite({ searchParams }: PageProps<"/praxis/pruefung">) {
  return (
    <main>
      <PraxisKopf aktiv="pruefung" />
      <Suspense fallback={<Laden />}>
        <Inhalt suche={searchParams as Promise<Suche>} />
      </Suspense>
    </main>
  );
}

async function Inhalt({ suche }: { suche: Promise<Suche> }) {
  if (!(await istPraxisSitzung())) redirect("/praxis/anmelden");
  await connection();
  const { entschieden, fehler } = await suche;
  const [faelle, erledigt] = await Promise.all([offenePruefungen(prisma), entschiedenePruefungen(prisma)]);

  return (
    <>
      <Seitentitel
        titel="Prüfung nach wiederholtem Nicht-Erscheinen"
        unterzeile="Wer innerhalb von zwölf Monaten zum dritten Mal nicht erscheint, steht hier. Das System sperrt nie selbst, die Entscheidung liegt bei der MFA."
      />
      {entschieden === "gesperrt" && <Meldung art="hinweis">Die Online-Buchung ist für diese Person gesperrt. Am Telefon und an der Anmeldung kann sie weiter Termine bekommen.</Meldung>}
      {entschieden === "verworfen" && <Meldung art="hinweis">Keine Sperre gesetzt. Der Fall ist abgeschlossen. Bei einem weiteren No-Show erscheint die Person wieder hier.</Meldung>}
      {fehler === "erledigt" && <Meldung art="fehler">Dieser Fall ist schon entschieden worden.</Meldung>}

      {faelle.length === 0 ? (
        <Karte className="flex flex-col items-center gap-2 py-12 text-center">
          <ShieldCheck aria-hidden className="size-8 text-gedaempft" />
          <p className="font-medium">Keine offenen Fälle.</p>
          <p className="text-sm text-gedaempft">Sobald jemand zum dritten Mal in zwölf Monaten nicht erscheint, taucht der Fall hier auf.</p>
        </Karte>
      ) : (
        <ul className="flex flex-col gap-4">
          {faelle.map((f) => (
            <li key={f.id}>
              <Karte>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="font-display text-xl font-semibold">{f.patient.name}</h2>
                    <p className="text-sm text-gedaempft tabular-nums">
                      Nr. {f.patient.id} · geboren {f.patient.geburtsdatum.split("-").reverse().join(".")}
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 tabular-nums">{f.noShows.length} nicht erschienen in 12 Monaten</span>
                </div>
                <ul className="mt-4 divide-y divide-linie rounded-xl border border-linie text-sm">
                  {f.noShows.map((t) => (
                    <li key={t.id}>
                      <Link href={`/praxis/termin/${t.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 transition hover:bg-petrol-hell">
                        <span className="font-medium tabular-nums">
                          {formatTag(t.beginn)}, {formatUhrzeit(t.beginn)} Uhr
                        </span>
                        <span className="text-gedaempft">
                          {t.terminart.bezeichnung} · {t.arzt.titel} {t.arzt.name}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <form action={sperreEntscheiden} className="mt-5 flex flex-wrap items-center gap-3 border-t border-linie pt-5">
                  <input type="hidden" name="pruefung" value={f.id} />
                  <button name="entscheidung" value="sperren" className={knopfHaupt}>
                    <Ban aria-hidden className="size-4" /> Online-Buchung sperren
                  </button>
                  <button name="entscheidung" value="verwerfen" className={knopfNeben}>
                    <CircleCheck aria-hidden className="size-4" /> Keine Sperre
                  </button>
                  <p className="basis-full text-xs text-gedaempft">Gesperrte Personen können online nicht mehr buchen. Am Telefon bleibt ein Termin möglich.</p>
                </form>
              </Karte>
            </li>
          ))}
        </ul>
      )}

      {erledigt.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gedaempft">Zuletzt entschieden</h2>
          <ul className="divide-y divide-linie rounded-karte border border-linie bg-karte text-sm shadow-karte">
            {erledigt.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                <span className="font-medium">{f.patient.name}</span>
                <span className="text-gedaempft tabular-nums">
                  {f.status === "gesperrt" ? "online gesperrt" : "keine Sperre"} · {f.entschiedenAm ? formatTag(f.entschiedenAm) : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
