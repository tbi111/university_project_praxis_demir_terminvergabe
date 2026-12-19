import { PhoneCall } from "lucide-react";
import { Karte } from "@/components/ui";

/** Steht anstelle der Buchung, solange die Praxissoftware nicht erreichbar ist (BR5). */
export function PvsHinweis() {
  return (
    <Karte className="mb-8 flex max-w-2xl items-start gap-4">
      <PhoneCall aria-hidden className="mt-1 size-5 shrink-0 text-petrol" />
      <div role="status">
        <h2 className="font-display text-lg font-semibold">Online-Buchung gerade nicht möglich</h2>
        <p className="mt-1 text-sm text-gedaempft">
          Bitte rufen Sie in der Praxis an oder versuchen Sie es später noch einmal. Es wurde nichts vorgemerkt. Ihre gebuchten
          Termine bleiben bestehen, ansehen und absagen können Sie sie weiterhin.
        </p>
      </div>
    </Karte>
  );
}
