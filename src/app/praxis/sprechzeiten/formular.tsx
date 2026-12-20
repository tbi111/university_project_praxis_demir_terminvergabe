"use client";

import { useActionState } from "react";
import { CalendarPlus } from "lucide-react";
import { sprechzeitAnlegen, type SprechzeitZustand } from "../aktionen";
import { Meldung, knopfHaupt } from "@/components/ui";

const feld = "w-full rounded-xl border border-linie bg-white px-4 py-2.5 outline-none focus:border-petrol aria-[invalid=true]:border-fehler";
const label = "text-sm font-medium";
const pflicht = (
  <span className="text-fehler" aria-hidden>
    *
  </span>
);

export function SprechzeitFormular({ aerzte, tage }: { aerzte: { id: number; name: string }[]; tage: readonly string[] }) {
  const [zustand, aktion, laeuft] = useActionState<SprechzeitZustand, FormData>(sprechzeitAnlegen, {});
  const f = zustand.fehler ?? {};
  const w = zustand.werte ?? {};
  const fehler = (id: keyof typeof f) =>
    f[id] && (
      <p id={`${id}-fehler`} className="text-sm text-fehler">
        {f[id]}
      </p>
    );

  return (
    <form action={aktion} className="grid gap-5 sm:grid-cols-2" noValidate>
      {f.zeitraum && (
        <div className="sm:col-span-2">
          <Meldung art="fehler">{f.zeitraum}</Meldung>
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="arzt" className={label}>
          Ärzt:in {pflicht}
        </label>
        <select id="arzt" name="arzt" defaultValue={w.arzt ?? String(aerzte[0]?.id ?? "")} aria-invalid={Boolean(f.arzt)} className={feld}>
          {aerzte.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        {fehler("arzt")}
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="wochentag" className={label}>
          Wochentag {pflicht}
        </label>
        <select id="wochentag" name="wochentag" defaultValue={w.wochentag ?? "1"} aria-invalid={Boolean(f.wochentag)} className={feld}>
          {tage.map((tag, i) => (
            <option key={tag} value={i + 1}>
              {tag}
            </option>
          ))}
        </select>
        {fehler("wochentag")}
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="beginn" className={label}>
          Beginn {pflicht}
        </label>
        <input id="beginn" name="beginn" type="time" required defaultValue={w.beginn} aria-invalid={Boolean(f.beginn)} className={`${feld} tabular-nums`} />
        {fehler("beginn")}
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="ende" className={label}>
          Ende {pflicht}
        </label>
        <input id="ende" name="ende" type="time" required defaultValue={w.ende} aria-invalid={Boolean(f.ende)} className={`${feld} tabular-nums`} />
        {fehler("ende")}
      </div>
      <label className="flex items-start gap-3 text-sm sm:col-span-2">
        <input type="checkbox" name="akut" value="ja" defaultChecked={w.akut === "ja"} className="mt-0.5 size-4 accent-[var(--color-petrol)]" />
        <span>
          <span className="font-medium">Akutblock</span>
          <span className="block text-gedaempft">Nur für die Akutsprechstunde am Telefon, online nie sichtbar.</span>
        </span>
      </label>
      <div className="flex items-center justify-between sm:col-span-2">
        <p className="text-xs text-gedaempft">
          <span className="text-fehler">*</span> Pflichtfeld
        </p>
        <button type="submit" disabled={laeuft} className={knopfHaupt}>
          <CalendarPlus aria-hidden className="size-4" />
          {laeuft ? "Wird gespeichert …" : "Sprechzeit hinzufügen"}
        </button>
      </div>
    </form>
  );
}
