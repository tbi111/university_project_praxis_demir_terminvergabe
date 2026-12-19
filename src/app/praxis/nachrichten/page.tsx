import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { BellRing, Check, Mail, MessageSquareText } from "lucide-react";
import { ERINNERUNG_STUNDEN, offeneBriefe, postausgang } from "@/lib/nachrichten";
import { prisma } from "@/lib/prisma";
import { istPraxisSitzung } from "@/lib/sitzung";
import { berlinTag, formatTag, formatUhrzeit } from "@/lib/zeit";
import { Karte, Laden, Meldung, Seitentitel, knopfHaupt, knopfNeben } from "@/components/ui";
import { PraxisKopf } from "../kopf";
import { briefAlsErledigtMarkieren, erinnerungenErzeugen } from "../aktionen";

type Suche = { erinnert?: string; erledigt?: string; fehler?: string };

const ART: Record<string, string> = { bestaetigung: "Bestätigung", erinnerung: "Erinnerung", absage: "Absage" };

export default function NachrichtenSeite({ searchParams }: PageProps<"/praxis/nachrichten">) {
  return (
    <main>
      <PraxisKopf aktiv="nachrichten" />
      <Suspense fallback={<Laden />}>
        <Inhalt suche={searchParams as Promise<Suche>} />
      </Suspense>
    </main>
  );
}

async function Inhalt({ suche }: { suche: Promise<Suche> }) {
  if (!(await istPraxisSitzung())) redirect("/praxis/anmelden");
  await connection();
  const { erinnert, erledigt, fehler } = await suche;
  const [briefe, ausgang] = await Promise.all([offeneBriefe(prisma), postausgang(prisma)]);
  const heute = berlinTag(new Date());

  return (
    <>
      <Seitentitel titel="Nachrichten an Patient:innen" unterzeile="Mit Einwilligung geht eine SMS raus, sonst ein Brief. E-Mail nutzt die Praxis nicht." />
      <Meldung art="hinweis">
        Testbetrieb: Es ist noch kein SMS-Anbieter angeschlossen. Jede SMS steht deshalb nur als „versendet“ im Postausgang, verschickt wird nichts.
      </Meldung>
      {erinnert !== undefined && (
        <Meldung art="hinweis">
          {Number(erinnert) === 0 ? "Keine neuen Erinnerungen nötig." : `${erinnert} Erinnerung${Number(erinnert) === 1 ? "" : "en"} erzeugt.`}
        </Meldung>
      )}
      {erledigt && <Meldung art="hinweis">Der Brief ist als erledigt markiert.</Meldung>}
      {fehler === "erledigt" && <Meldung art="fehler">Dieser Brief war schon erledigt.</Meldung>}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gedaempft">Briefe, die noch zu schreiben sind</h2>
          {briefe.length === 0 ? (
            <Karte className="flex flex-col items-center gap-2 py-10 text-center">
              <Mail aria-hidden className="size-8 text-gedaempft" />
              <p className="font-medium">Keine Briefe offen.</p>
              <p className="text-sm text-gedaempft">Briefe entstehen, wenn jemand ohne SMS-Einwilligung einen Termin bekommt oder verliert.</p>
            </Karte>
          ) : (
            <ul className="flex flex-col gap-3">
              {briefe.map((b) => (
                <li key={b.id}>
                  <Karte className="p-5">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">{b.patient.name}</span>
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">{ART[b.art]}</span>
                    </div>
                    <p className="whitespace-pre-line rounded-xl bg-flaeche px-4 py-3 text-sm text-gedaempft">{b.text}</p>
                    <form action={briefAlsErledigtMarkieren} className="mt-3">
                      <input type="hidden" name="nachricht" value={b.id} />
                      <button className={knopfNeben}>
                        <Check aria-hidden className="size-4" /> Brief ist raus
                      </button>
                    </form>
                  </Karte>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-gedaempft">Postausgang</h2>
            <form action={erinnerungenErzeugen}>
              <button className={knopfHaupt}>
                <BellRing aria-hidden className="size-4" /> Erinnerungen jetzt erzeugen
              </button>
            </form>
          </div>
          <p className="mb-3 text-xs text-gedaempft">Erinnert wird per SMS an Termine in den nächsten {ERINNERUNG_STUNDEN} Stunden, nur mit Einwilligung und nur einmal pro Termin.</p>
          {ausgang.length === 0 ? (
            <Karte className="flex flex-col items-center gap-2 py-10 text-center">
              <MessageSquareText aria-hidden className="size-8 text-gedaempft" />
              <p className="font-medium">Noch keine Nachrichten.</p>
              <p className="text-sm text-gedaempft">Sobald ein Termin gebucht wird, erscheint hier die Bestätigung.</p>
            </Karte>
          ) : (
            <ul className="divide-y divide-linie rounded-karte border border-linie bg-karte text-sm shadow-karte">
              {ausgang.map((n) => (
                <li key={n.id} className="px-5 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{n.patient.name}</span>
                    <span className="flex gap-2 text-xs font-semibold">
                      <span className="rounded-full bg-petrol-hell px-2.5 py-0.5 text-petrol-dunkel">{n.kanal === "sms" ? "SMS" : "Brief"}</span>
                      <span className={`rounded-full px-2.5 py-0.5 ${n.status === "versendet" ? "bg-petrol-hell text-petrol-dunkel" : "bg-amber-100 text-amber-800"}`}>
                        {n.status === "versendet" ? "versendet" : "zu schreiben"}
                      </span>
                    </span>
                  </div>
                  <p className="mt-0.5 text-gedaempft">
                    {ART[n.art]} · <span className="tabular-nums">{berlinTag(n.erstelltAm) === heute ? "heute" : formatTag(n.erstelltAm)}, {formatUhrzeit(n.erstelltAm)} Uhr</span>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
