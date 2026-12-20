import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { CalendarDays, CalendarOff, Clock, LogOut, MessageSquareText, ShieldAlert, Unplug, UserPlus } from "lucide-react";
import { offeneTermineGesamt } from "@/lib/abwesenheit";
import { anzahlOffeneBriefe } from "@/lib/nachrichten";
import { anzahlOffenePruefungen } from "@/lib/noshow";
import { prisma } from "@/lib/prisma";
import { pvsVerbunden } from "@/lib/pvs";
import { termineAusserhalb } from "@/lib/sprechzeit";
import { knopfNeben, Meldung } from "@/components/ui";
import { praxisAbmelden, pvsUmschalten } from "./aktionen";

async function OffeneBadge() {
  await connection();
  const n = await offeneTermineGesamt(prisma, new Date());
  if (n === 0) return null;
  return (
    <span className="ml-1 rounded-full bg-amber-500 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white tabular-nums" title="Termine, die wegen Abwesenheit noch umgebucht oder abgesagt werden müssen">
      {n}
    </span>
  );
}

async function AusserhalbBadge() {
  await connection();
  const n = (await termineAusserhalb(prisma, new Date())).length;
  if (n === 0) return null;
  return (
    <span className="ml-1 rounded-full bg-amber-500 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white tabular-nums" title="Termine, die nach einer Änderung außerhalb der Sprechzeiten liegen">
      {n}
    </span>
  );
}

async function PruefungBadge() {
  await connection();
  const n = await anzahlOffenePruefungen(prisma);
  if (n === 0) return null;
  return (
    <span className="ml-1 rounded-full bg-amber-500 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white tabular-nums" title="Fälle, bei denen die MFA über eine Sperre der Online-Buchung entscheiden muss">
      {n}
    </span>
  );
}

async function BriefBadge() {
  await connection();
  const n = await anzahlOffeneBriefe(prisma);
  if (n === 0) return null;
  return (
    <span className="ml-1 rounded-full bg-amber-500 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white tabular-nums" title="Briefe, die noch geschrieben werden müssen">
      {n}
    </span>
  );
}

async function PvsStatus() {
  await connection();
  const verbunden = await pvsVerbunden(prisma);
  const knopf = (
    <form action={pvsUmschalten}>
      <input type="hidden" name="verbunden" value={verbunden ? "nein" : "ja"} />
      <button className={knopfNeben}>
        <Unplug aria-hidden className="size-4" />
        {verbunden ? "Ausfall der Praxissoftware simulieren" : "Verbindung wiederherstellen"}
      </button>
    </form>
  );
  if (verbunden) return <div className="mb-6 flex justify-end">{knopf}</div>;
  return (
    <Meldung art="fehler">
      <p className="mb-3 font-medium">
        Praxissoftware nicht erreichbar (Simulation). Online kann gerade niemand buchen, am Telefon vergebene Termine bitte mit der
        Praxissoftware abgleichen.
      </p>
      {knopf}
    </Meldung>
  );
}

export function PraxisKopf({ aktiv }: { aktiv: "kalender" | "neu" | "abwesenheiten" | "sprechzeiten" | "pruefung" | "nachrichten" }) {
  const reiter = (href: string, name: string, an: boolean, Icon: typeof CalendarDays, extra?: React.ReactNode) => (
    <Link
      href={href}
      aria-current={an ? "page" : undefined}
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium transition ${an ? "bg-petrol text-white" : "text-tinte hover:bg-petrol-hell"}`}
    >
      <Icon aria-hidden className="size-4" />
      {name}
      {extra}
    </Link>
  );
  return (
    <>
      <nav className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-linie pb-4">
        <div className="flex flex-wrap gap-1">
          {reiter("/praxis/kalender", "Kalender", aktiv === "kalender", CalendarDays)}
          {reiter("/praxis/neu", "Termin anlegen", aktiv === "neu", UserPlus)}
          {reiter(
            "/praxis/abwesenheiten",
            "Abwesenheiten",
            aktiv === "abwesenheiten",
            CalendarOff,
            <Suspense fallback={null}>
              <OffeneBadge />
            </Suspense>,
          )}
          {reiter(
            "/praxis/sprechzeiten",
            "Sprechzeiten",
            aktiv === "sprechzeiten",
            Clock,
            <Suspense fallback={null}>
              <AusserhalbBadge />
            </Suspense>,
          )}
          {reiter(
            "/praxis/pruefung",
            "Prüfung",
            aktiv === "pruefung",
            ShieldAlert,
            <Suspense fallback={null}>
              <PruefungBadge />
            </Suspense>,
          )}
          {reiter(
            "/praxis/nachrichten",
            "Nachrichten",
            aktiv === "nachrichten",
            MessageSquareText,
            <Suspense fallback={null}>
              <BriefBadge />
            </Suspense>,
          )}
        </div>
        <form action={praxisAbmelden}>
          <button className="inline-flex items-center gap-1.5 text-sm text-gedaempft hover:text-petrol">
            <LogOut aria-hidden className="size-4" /> Abmelden
          </button>
        </form>
      </nav>
    <Suspense fallback={null}>
      <PvsStatus />
    </Suspense>
    </>
  );
}
