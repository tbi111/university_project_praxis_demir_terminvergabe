import Link from "next/link";
import { CalendarDays, LogOut } from "lucide-react";
import { arztAbmelden } from "./aktionen";

export function ArztKopf({ name }: { name: string }) {
  return (
    <nav className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-linie pb-4">
      <Link href="/arzt/heute" className="inline-flex items-center gap-2 rounded-full bg-petrol px-4 py-2 text-sm font-medium text-white">
        <CalendarDays aria-hidden className="size-4" /> Tagesliste
      </Link>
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
