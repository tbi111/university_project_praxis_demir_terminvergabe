"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Send } from "lucide-react";
import { ANTWORT_MAX, type Antwort, type Frage } from "@/lib/fragebogen-typen";
import { fragebogenSpeichern, type FragebogenZustand } from "../../aktionen";
import { knopfHaupt, knopfNeben, Meldung } from "@/components/ui";

const feld = "w-full rounded-xl border border-linie bg-white px-4 py-2.5 outline-none transition focus:border-petrol";

export function Fragebogenformular({ terminId, fragen, antworten }: { terminId: number; fragen: Frage[]; antworten: Antwort[] }) {
  const [zustand, aktion, laeuft] = useActionState<FragebogenZustand, FormData>(fragebogenSpeichern, {});

  return (
    <form action={aktion} className="flex flex-col gap-5">
      {zustand.fehler && <Meldung art="fehler">{zustand.fehler}</Meldung>}
      <input type="hidden" name="termin" value={terminId} />
      {fragen.map((f) => {
        const wert = zustand.werte?.[f.id] ?? antworten.find((a) => a.id === f.id)?.antwort ?? "";
        const name = `frage_${f.id}`;
        return (
          <div key={f.id} className="flex flex-col gap-1.5">
            <label htmlFor={name} className="text-sm font-medium">
              {f.text}
            </label>
            {f.optionen ? (
              <select id={name} name={name} defaultValue={wert} key={wert} className={feld}>
                <option value="">Keine Angabe</option>
                {f.optionen.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            ) : (
              <textarea id={name} name={name} defaultValue={wert} maxLength={ANTWORT_MAX} rows={3} className={feld} />
            )}
          </div>
        );
      })}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={laeuft} className={knopfHaupt}>
          <Send aria-hidden className="size-4" />
          {laeuft ? "Wird gespeichert …" : "Antworten speichern"}
        </button>
        <Link href="/buchen/meine-termine" className={knopfNeben}>
          Überspringen
        </Link>
      </div>
    </form>
  );
}
