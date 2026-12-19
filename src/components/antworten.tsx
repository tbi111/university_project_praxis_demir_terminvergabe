import type { Antwort } from "@/lib/fragebogen";

export function Antwortliste({ antworten }: { antworten: Antwort[] }) {
  return (
    <dl className="flex flex-col gap-3 text-sm">
      {antworten.map((a) => (
        <div key={a.id}>
          <dt className="text-gedaempft">{a.frage}</dt>
          <dd className="font-medium whitespace-pre-line">{a.antwort}</dd>
        </div>
      ))}
    </dl>
  );
}
