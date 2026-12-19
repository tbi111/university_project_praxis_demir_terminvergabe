import { MessageSquareText } from "lucide-react";
import { NOTIZTYP_TEXT, type Notiztyp } from "@/lib/rechte";
import { formatTagKurz, formatUhrzeit } from "@/lib/zeit";

type Notiz = { id: number; typ: string; text: string; erstelltAm: Date; verfasser: { titel: string; name: string } | null };

const FARBE: Record<string, string> = {
  mfa: "bg-petrol-hell text-petrol-dunkel",
  arzt_intern: "bg-stone-200 text-stone-800",
  vertretung: "bg-amber-100 text-amber-800",
};

export function Notizliste({ notizen, leer = "Noch keine Notizen." }: { notizen: Notiz[]; leer?: string }) {
  if (notizen.length === 0) {
    return (
      <p className="flex items-center gap-2 text-sm text-gedaempft">
        <MessageSquareText aria-hidden className="size-4" /> {leer}
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-3">
      {notizen.map((n) => (
        <li key={n.id} className="rounded-xl border border-linie bg-white px-4 py-3">
          <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-gedaempft">
            <span className={`rounded-full px-2 py-0.5 font-semibold ${FARBE[n.typ] ?? ""}`}>{NOTIZTYP_TEXT[n.typ as Notiztyp] ?? n.typ}</span>
            <span className="tabular-nums">
              {formatTagKurz(n.erstelltAm)}, {formatUhrzeit(n.erstelltAm)}
            </span>
            {n.verfasser && (
              <span>
                · {n.verfasser.titel} {n.verfasser.name}
              </span>
            )}
          </div>
          <p className="text-sm">{n.text}</p>
        </li>
      ))}
    </ul>
  );
}

export function NotizFormular({ aktion, terminId, label, hinweis, extra }: { aktion: (f: FormData) => Promise<void>; terminId: number; label: string; hinweis: string; extra?: React.ReactNode }) {
  return (
    <form action={aktion} className="mt-4 flex flex-col gap-2">
      <input type="hidden" name="termin" value={terminId} />
      {extra}
      <label htmlFor="text" className="text-sm font-medium">
        {label}
      </label>
      <textarea id="text" name="text" required minLength={2} maxLength={1000} rows={3} className="w-full rounded-xl border border-linie bg-white px-4 py-2.5 text-sm outline-none focus:border-petrol" />
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-gedaempft">{hinweis}</p>
        <button className="inline-flex items-center gap-2 rounded-full bg-petrol px-4 py-2 text-sm font-semibold text-white transition hover:bg-petrol-dunkel">Notiz speichern</button>
      </div>
    </form>
  );
}
