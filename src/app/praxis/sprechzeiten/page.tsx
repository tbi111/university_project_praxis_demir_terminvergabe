import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Repeat, Trash2 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { istPraxisSitzung } from "@/lib/sitzung";
import { akutAbweichungen, termineAusserhalb, WOCHENTAGE } from "@/lib/sprechzeit";
import { formatTag, formatUhrzeit } from "@/lib/zeit";
import { Karte, Laden, Meldung, Seitentitel, knopfNeben } from "@/components/ui";
import { sprechzeitLoeschen } from "../aktionen";
import { PraxisKopf } from "../kopf";
import { SprechzeitFormular } from "./formular";

type Suche = { neu?: string; geloescht?: string };

export default function SprechzeitenSeite({ searchParams }: PageProps<"/praxis/sprechzeiten">) {
  return (
    <main>
      <PraxisKopf aktiv="sprechzeiten" />
      <Suspense fallback={<Laden />}>
        <Inhalt suche={searchParams as Promise<Suche>} />
      </Suspense>
    </main>
  );
}

async function Inhalt({ suche }: { suche: Promise<Suche> }) {
  if (!(await istPraxisSitzung())) redirect("/praxis/anmelden");
  await connection();
  const { neu, geloescht } = await suche;
  const [aerzte, ausserhalb] = await Promise.all([
    prisma.arzt.findMany({
      where: { aktiv: true },
      orderBy: { id: "asc" },
      include: { sprechzeiten: { orderBy: [{ wochentag: "asc" }, { beginn: "asc" }] } },
    }),
    termineAusserhalb(prisma, new Date()),
  ]);
  const abweichungen = akutAbweichungen(aerzte.flatMap((a) => a.sprechzeiten));

  return (
    <>
      <Seitentitel titel="Sprechzeiten" unterzeile="Der Wochenplan gilt für jede Woche. Aus ihm entstehen die freien Zeiten, online und am Telefon." />
      {neu && <Meldung art="hinweis">Die Sprechzeit ist eingetragen.</Meldung>}
      {geloescht && <Meldung art="hinweis">Die Sprechzeit ist gelöscht.</Meldung>}
      {abweichungen.length > 0 && (
        <Meldung art="hinweis">
          Vorgesehen sind vier Akutslots vormittags und vier nachmittags. Abweichend:{" "}
          <span className="tabular-nums">{abweichungen.map((t) => `${t.name} (${t.vormittags} und ${t.nachmittags})`).join(", ")}</span>.
        </Meldung>
      )}

      {ausserhalb.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gedaempft">
            Termine außerhalb der Sprechzeiten <span className="tabular-nums">({ausserhalb.length} offen)</span>
          </h2>
          <Karte className="overflow-x-auto p-0">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-linie text-left text-xs uppercase tracking-wide text-gedaempft">
                  <th className="px-5 py-3 font-semibold">Termin</th>
                  <th className="px-5 py-3 font-semibold">Patient:in</th>
                  <th className="px-5 py-3 font-semibold">Terminart</th>
                  <th className="px-5 py-3 text-right font-semibold">Aktion</th>
                </tr>
              </thead>
              <tbody>
                {ausserhalb.map((t) => (
                  <tr key={t.id} className="border-b border-linie/70 last:border-0 hover:bg-flaeche/60">
                    <td className="px-5 py-3">
                      <span className="block">{formatTag(t.beginn)}</span>
                      <span className="text-gedaempft tabular-nums">
                        {formatUhrzeit(t.beginn)} Uhr · {t.arzt.titel} {t.arzt.name}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <span className="block font-medium">{t.patient.name}</span>
                      <span className="text-gedaempft tabular-nums">Nr. {t.patient.id}</span>
                    </td>
                    <td className="px-5 py-3">{t.terminart.bezeichnung}</td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-2">
                        <Link href={`/praxis/neu?patient=${t.patientId}&art=${t.terminartId}&ersetzt=${t.id}`} className={knopfNeben}>
                          <Repeat aria-hidden className="size-4" /> Umbuchen
                        </Link>
                        <Link href={`/praxis/termin/${t.id}`} className={knopfNeben}>
                          Zum Termin
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Karte>
        </section>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.1fr]">
        <Karte>
          <h2 className="mb-6 font-display text-2xl font-semibold">Sprechzeit hinzufügen</h2>
          <SprechzeitFormular aerzte={aerzte.map((a) => ({ id: a.id, name: `${a.titel} ${a.name}` }))} tage={WOCHENTAGE} />
        </Karte>
        <div className="flex flex-col gap-4">
          {aerzte.map((a) => (
            <Karte key={a.id}>
              <h2 className="mb-3 font-display text-xl font-semibold">
                {a.titel} {a.name}
              </h2>
              {a.sprechzeiten.length === 0 ? (
                <p className="text-sm text-gedaempft">Noch keine Sprechzeiten. Für diese Ärzt:in lässt sich nichts buchen.</p>
              ) : (
                <dl className="divide-y divide-linie/70 text-sm">
                  {WOCHENTAGE.map((tag, i) => (
                    <div key={tag} className="grid grid-cols-[6.5rem_1fr] gap-3 py-2.5">
                      <dt className="pt-1 text-gedaempft">{tag}</dt>
                      <dd className="flex flex-wrap gap-2">
                        {a.sprechzeiten.filter((s) => s.wochentag === i + 1).length === 0 && <span className="pt-1 text-gedaempft">frei</span>}
                        {a.sprechzeiten
                          .filter((s) => s.wochentag === i + 1)
                          .map((s) => (
                            <form
                              key={s.id}
                              action={sprechzeitLoeschen}
                              className={`inline-flex items-center gap-2 rounded-full py-1 pl-3 pr-1 font-medium tabular-nums ${s.akut ? "bg-amber-100 text-amber-800" : "bg-petrol-hell text-petrol-dunkel"}`}
                            >
                              <input type="hidden" name="sprechzeit" value={s.id} />
                              {s.beginn}–{s.ende}
                              {s.akut && " · Akut"}
                              <button
                                className="rounded-full p-1 transition hover:bg-white hover:text-fehler"
                                aria-label={`Sprechzeit ${tag} ${s.beginn} bis ${s.ende} von ${a.titel} ${a.name} löschen`}
                              >
                                <Trash2 aria-hidden className="size-3.5" />
                              </button>
                            </form>
                          ))}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </Karte>
          ))}
        </div>
      </div>
    </>
  );
}
