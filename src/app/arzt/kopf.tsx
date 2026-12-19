import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { CalendarDays, LogOut, Pill } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { anzahlOffeneRezepte } from "@/lib/rechte";
import { sitzungArztId } from "@/lib/sitzung";
import { arztAbmelden } from "./aktionen";

async function RezeptBadge() {
  await connection();
  const arztId = await sitzungArztId();
  const n = arztId ? await anzahlOffeneRezepte(prisma, arztId) : 0;
  if (n === 0) return null;
  return (
    <span className="ml-1 rounded-full bg-amber-500 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white tabular-nums" title="Rezeptanträge, die auf Ihre Freigabe warten">
      {n}
    </span>
  );
}

export function ArztKopf({ name, aktiv = "tagesliste" }: { name: string; aktiv?: "tagesliste" | "rezepte" }) {
  const reiter = (an: boolean) =>
    `inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${an ? "bg-petrol text-white" : "text-tinte hover:bg-petrol-hell"}`;
  return (
    <nav className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-linie pb-4">
      <div className="flex gap-2">
        <Link href="/arzt/heute" aria-current={aktiv === "tagesliste" ? "page" : undefined} className={reiter(aktiv === "tagesliste")}>
          <CalendarDays aria-hidden className="size-4" /> Tagesliste
        </Link>
        <Link href="/arzt/rezepte" aria-current={aktiv === "rezepte" ? "page" : undefined} className={reiter(aktiv === "rezepte")}>
          <Pill aria-hidden className="size-4" /> Rezepte
          <Suspense fallback={null}>
            <RezeptBadge />
          </Suspense>
        </Link>
      </div>
      <div className="flex items-center gap-3 text-sm text-gedaempft">
        <span>Angemeldet als {name}</span>
        <form action={arztAbmelden}>
          <button className="inline-flex items-center gap-1.5 hover:text-petrol">
            <LogOut aria-hidden className="size-4" /> Abmelden
          </button>
        </form>
      </div>
    </nav>
  );
}
