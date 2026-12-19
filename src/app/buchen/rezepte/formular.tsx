"use client";

import { useActionState } from "react";
import { Send } from "lucide-react";
import { rezeptBeantragen, type AntragZustand } from "../aktionen";
import { knopfHaupt } from "@/components/ui";

export function Antragsformular() {
  const [zustand, aktion, laeuft] = useActionState<AntragZustand, FormData>(rezeptBeantragen, {});

  return (
    <form action={aktion} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="medikament" className="text-sm font-medium">
          Medikament <span className="text-fehler" aria-hidden>*</span>
        </label>
        <input
          id="medikament"
          name="medikament"
          type="text"
          required
          autoComplete="off"
          maxLength={200}
          defaultValue={zustand.medikament}
          aria-invalid={Boolean(zustand.fehler)}
          aria-describedby={zustand.fehler ? "medikament-fehler" : "medikament-hilfe"}
          className="w-full rounded-xl border border-linie bg-white px-4 py-2.5 outline-none transition focus:border-petrol aria-[invalid=true]:border-fehler"
        />
        {zustand.fehler ? (
          <p id="medikament-fehler" className="text-sm text-fehler">
            {zustand.fehler}
          </p>
        ) : (
          <p id="medikament-hilfe" className="text-xs text-gedaempft">
            Name und Stärke, so wie sie auf der Packung stehen.
          </p>
        )}
      </div>
      <button type="submit" disabled={laeuft} className={`${knopfHaupt} self-start`}>
        <Send aria-hidden className="size-4" />
        {laeuft ? "Wird gesendet …" : "Rezept beantragen"}
      </button>
    </form>
  );
}
