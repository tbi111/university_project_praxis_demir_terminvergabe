"use client";

import { useActionState } from "react";
import { KeyRound } from "lucide-react";
import { arztAnmelden, type ArztAnmeldeZustand } from "../aktionen";
import { Meldung, knopfHaupt } from "@/components/ui";

const feld = "w-full rounded-xl border border-linie bg-white px-4 py-2.5 outline-none focus:border-petrol";

export function ArztAnmeldeformular({ aerzte }: { aerzte: { id: number; name: string }[] }) {
  const [zustand, aktion, laeuft] = useActionState<ArztAnmeldeZustand, FormData>(arztAnmelden, {});
  return (
    <form action={aktion} className="flex flex-col gap-5">
      {zustand.fehler && <Meldung art="fehler">{zustand.fehler}</Meldung>}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="arzt" className="text-sm font-medium">
          Ärzt:in <span className="text-fehler" aria-hidden>*</span>
        </label>
        <select id="arzt" name="arzt" defaultValue={zustand.arzt} className={feld}>
          {aerzte.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="passwort" className="text-sm font-medium">
          Persönliches Passwort <span className="text-fehler" aria-hidden>*</span>
        </label>
        <input id="passwort" name="passwort" type="password" required autoComplete="current-password" className={feld} />
      </div>
      <button type="submit" disabled={laeuft} className={`${knopfHaupt} self-start`}>
        <KeyRound aria-hidden className="size-4" />
        {laeuft ? "Wird geprüft …" : "Anmelden"}
      </button>
    </form>
  );
}
