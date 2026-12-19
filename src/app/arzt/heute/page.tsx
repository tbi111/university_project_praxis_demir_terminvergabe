import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight, ChevronsRight, Coffee, MessageSquareText } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { tagesliste } from "@/lib/rechte";
import { sitzungArztId } from "@/lib/sitzung";
import { berlinTag, berlinZeitpunkt, formatTag, formatUhrzeit, istGueltigerTag, tagPlus } from "@/lib/zeit";
import { Karte, Laden, knopfNeben } from "@/components/ui";
import { ArztKopf } from "../kopf";

export default function Tagesliste({ searchParams }: PageProps<"/arzt/heute">) {
  return (
    <main>
      <Suspense fallback={<Laden text="Tagesliste wird geladen …" />}>
        <Inhalt suche={searchParams as Promise<{ tag?: string }>} />
      </Suspense>
    </main>
  );
}

async function Inhalt({ suche }: { suche: Promise<{ tag?: string }> }) {
  const arztId = await sitzungArztId();
  const arzt = arztId ? await prisma.arzt.findUnique({ where: { id: arztId } }) : null;
  if (!arzt) redirect("/arzt/anmelden");
  const { tag: t } = await suche;
  const heute = berlinTag(new Date());
  const tag = t && istGueltigerTag(t) ? t : heute;
  const liste = await tagesliste(prisma, arzt.id, tag);
  const vertretungen = liste.filter((x) => x.vertretung).length;

  return (
    <>
      <ArztKopf name={`${arzt.titel} ${arzt.name}`} />
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">{formatTag(berlinZeitpunkt(tag, "12:00"))}</h1>
          <p className="mt-1 text-gedaempft">
            <span className="tabular-nums">{liste.length}</span> {liste.length === 1 ? "Termin" : "Termine"}
            {vertretungen > 0 && (
              <>
                , davon <span className="tabular-nums">{vertretungen}</span> {vertretungen === 1 ? "Vertretung" : "Vertretungen"}
              </>
            )}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href={`/arzt/heute?tag=${tagPlus(tag, -1)}`} className={knopfNeben} aria-label="Vorheriger Tag">
            <ChevronLeft aria-hidden className="size-4" />
          </Link>
          {tag !== heute && (
            <Link href="/arzt/heute" className={knopfNeben}>
              Heute
            </Link>
          )}
          <Link href={`/arzt/heute?tag=${tagPlus(tag, 1)}`} className={knopfNeben} aria-label="Nächster Tag">
            <ChevronRight aria-hidden className="size-4" />
          </Link>
        </div>
      </div>

      {liste.length === 0 ? (
        <Karte className="flex flex-col items-center gap-2 py-12 text-center">
          <Coffee aria-hidden className="size-8 text-gedaempft" />
          <p className="font-medium">An diesem Tag stehen keine Termine an.</p>
        </Karte>
      ) : (
        <ul className="flex flex-col gap-3">
          {liste.map((x) => (
            <li key={x.id}>
              <Link href={`/arzt/termin/${x.id}`} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-4 rounded-karte border border-linie bg-karte p-4 shadow-karte transition hover:border-petrol">
                <span className="font-display text-xl font-semibold tabular-nums">{formatUhrzeit(x.beginn)}</span>
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{x.patient}</span>
                    {x.vertretung && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Vertretung</span>}
                  </span>
                  <span className="block text-sm text-gedaempft">
                    {x.terminart} · <span className="tabular-nums">{x.dauerMinuten}</span> Min.
                  </span>
                  {x.mfaNotiz && (
                    <span className="mt-1 flex items-start gap-1.5 truncate text-sm">
                      <MessageSquareText aria-hidden className="mt-0.5 size-3.5 shrink-0 text-petrol" />
                      <span className="truncate">{x.mfaNotiz}</span>
                    </span>
                  )}
                </span>
                <ChevronsRight aria-hidden className="size-4 text-gedaempft" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
