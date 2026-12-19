import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { CalendarX2, UserCheck, UserX, Undo2 } from "lucide-react";
import { noShowsImFenster } from "@/lib/noshow";
import { prisma } from "@/lib/prisma";
import { sichtAufTermin } from "@/lib/rechte";
import { Notizliste, NotizFormular } from "@/components/notizen";
import { istPraxisSitzung } from "@/lib/sitzung";
import { berlinTag, formatTag, formatUhrzeit } from "@/lib/zeit";
import { RezeptStatus } from "@/components/rezept-status";
import { Karte, Laden, Meldung, Seitentitel, knopfNeben } from "@/components/ui";
import { PraxisKopf } from "../../kopf";
import { mfaNotiz, noShowZuruecknehmen, terminAbsagen, terminErschienen, terminNichtErschienen } from "../../aktionen";

const STATUS: Record<string, string> = { gebucht: "gebucht", abgesagt: "abgesagt", wahrgenommen: "wahrgenommen", no_show: "nicht erschienen" };

type Suche = { noshow?: string; pruefung?: string; zurueck?: string; fehler?: string };

export default function TerminSeite({ params, searchParams }: PageProps<"/praxis/termin/[id]">) {
  return (
    <main>
      <PraxisKopf aktiv="kalender" />
      <Suspense fallback={<Laden />}>
        <Inhalt params={params} suche={searchParams as Promise<Suche>} />
      </Suspense>
    </main>
  );
}

async function Inhalt({ params, suche }: { params: Promise<{ id: string }>; suche: Promise<Suche> }) {
  if (!(await istPraxisSitzung())) redirect("/praxis/anmelden");
  await connection();
  const { id } = await params;
  const { noshow, pruefung, zurueck, fehler } = await suche;
  const jetzt = new Date();
  const termin = Number.isInteger(Number(id))
    ? await prisma.termin.findUnique({ where: { id: Number(id) }, include: { patient: true, arzt: true, terminart: true } })
    : null;
  if (!termin) notFound();
  const sicht = await sichtAufTermin(prisma, { art: "mfa" }, termin.id);
  const vorbei = termin.beginn <= jetzt;
  const noShows = await noShowsImFenster(prisma, termin.patientId, jetzt);
  const offenerFall = await prisma.sperrpruefung.findFirst({ where: { patientId: termin.patientId, status: "offen" } });

  return (
    <>
      <Seitentitel titel={`${termin.terminart.bezeichnung} · ${termin.patient.name}`} />
      {noshow && !pruefung && <Meldung art="hinweis">Als nicht erschienen markiert. Das ist das {noshow}. Mal in den letzten zwölf Monaten.</Meldung>}
      {pruefung && (
        <Meldung art="hinweis">
          Als nicht erschienen markiert. Das war das {noshow}. Mal in zwölf Monaten, der Fall steht jetzt unter <Link href="/praxis/pruefung" className="underline">Prüfung</Link>. Gesperrt ist noch nichts.
        </Meldung>
      )}
      {zurueck && <Meldung art="hinweis">Die Markierung ist zurückgenommen. Der Termin steht wieder auf „gebucht“.</Meldung>}
      {fehler === "noch_nicht_vorbei" && <Meldung art="fehler">Der Termin liegt noch in der Zukunft und kann noch nicht als nicht erschienen gelten.</Meldung>}
      {fehler === "zuruecknehmen" && <Meldung art="fehler">Die Markierung bleibt bestehen: Für dieses Rezept gibt es schon einen neuen Abholtermin, oder der Status hat sich geändert.</Meldung>}
      {fehler && !["noch_nicht_vorbei", "zuruecknehmen"].includes(fehler) && <Meldung art="fehler">Der Status dieses Termins hat sich inzwischen geändert.</Meldung>}
      <div className="grid items-start gap-6 lg:grid-cols-2">
      <Karte>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
          <dt className="text-gedaempft">Datum</dt>
          <dd className="font-medium">{formatTag(termin.beginn)}</dd>
          <dt className="text-gedaempft">Uhrzeit</dt>
          <dd className="font-medium tabular-nums">
            {formatUhrzeit(termin.beginn)} Uhr ({termin.terminart.dauerMinuten} Min.)
          </dd>
          <dt className="text-gedaempft">Ärzt:in</dt>
          <dd className="font-medium">
            {termin.arzt.titel} {termin.arzt.name}
          </dd>
          <dt className="text-gedaempft">Patient:in</dt>
          <dd className="font-medium tabular-nums">
            {termin.patient.name} (Nr. {termin.patient.id})
          </dd>
          {sicht?.rezept && (
            <>
              <dt className="text-gedaempft">Rezept</dt>
              <dd className="flex flex-wrap items-center gap-2 font-medium">
                {sicht.rezept.medikament} <RezeptStatus status={sicht.rezept.status} />
              </dd>
            </>
          )}
          <dt className="text-gedaempft">Gebucht</dt>
          <dd className="font-medium">{termin.quelle === "online" ? "online" : "telefonisch"}</dd>
          <dt className="text-gedaempft">Status</dt>
          <dd>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${termin.status === "gebucht" ? "bg-petrol-hell text-petrol-dunkel" : "bg-fehler-hell text-fehler"}`}>
              {STATUS[termin.status] ?? termin.status}
            </span>
          </dd>
        </dl>
        {(noShows.length > 0 || termin.patient.onlineGesperrt) && (
          <p className="mt-5 rounded-xl bg-hinweis-hell px-4 py-3 text-sm">
            {noShows.length > 0 && <>Nicht erschienen in den letzten zwölf Monaten: <strong className="tabular-nums">{noShows.length}</strong>. </>}
            {termin.patient.onlineGesperrt && <>Online-Buchung gesperrt. </>}
            {offenerFall && <Link href="/praxis/pruefung" className="font-medium underline">Fall wartet auf Entscheidung</Link>}
          </p>
        )}
        <div className="mt-6 flex flex-wrap gap-3 border-t border-linie pt-5">
          {termin.status === "gebucht" && (
            <form action={terminAbsagen}>
              <input type="hidden" name="termin" value={termin.id} />
              <button className="inline-flex items-center gap-2 rounded-full border border-fehler px-4 py-2 text-sm font-medium text-fehler transition hover:bg-fehler-hell">
                <CalendarX2 aria-hidden className="size-4" /> Termin absagen
              </button>
            </form>
          )}
          {termin.status === "gebucht" && vorbei && (
            <>
              <form action={terminErschienen}>
                <input type="hidden" name="termin" value={termin.id} />
                <button className={knopfNeben}>
                  <UserCheck aria-hidden className="size-4" /> Wahrgenommen
                </button>
              </form>
              <form action={terminNichtErschienen}>
                <input type="hidden" name="termin" value={termin.id} />
                <button className="inline-flex items-center gap-2 rounded-full border border-fehler px-4 py-2 text-sm font-medium text-fehler transition hover:bg-fehler-hell">
                  <UserX aria-hidden className="size-4" /> Nicht erschienen
                </button>
              </form>
            </>
          )}
          {termin.status === "no_show" && (
            <form action={noShowZuruecknehmen}>
              <input type="hidden" name="termin" value={termin.id} />
              <button className={knopfNeben}>
                <Undo2 aria-hidden className="size-4" /> Markierung zurücknehmen
              </button>
            </form>
          )}
          <Link href={`/praxis/kalender?tag=${berlinTag(termin.beginn)}`} className={knopfNeben}>
            Zurück zum Kalender
          </Link>
        </div>
      </Karte>
      <Karte>
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-gedaempft">MFA-Notizen</h2>
        <Notizliste notizen={sicht?.notizen ?? []} leer="Noch keine MFA-Notiz, z. B. zum Grund aus dem Telefonat." />
        <NotizFormular aktion={mfaNotiz} terminId={termin.id} label="Neue MFA-Notiz" hinweis="Sehen alle Ärzt:innen, die diesen Termin behandeln. Arztnotizen sind hier nicht sichtbar." />
      </Karte>
      </div>
    </>
  );
}
