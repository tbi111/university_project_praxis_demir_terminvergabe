import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { pvsVerbunden } from "@/lib/pvs";
import { PvsHinweis } from "@/components/pvs-hinweis";
import { Karte, Meldung, Seitentitel } from "@/components/ui";
import { Schrittleiste } from "@/components/schrittleiste";
import { Anmeldeformular } from "./anmeldeformular";

// Die Anmeldung bleibt auch bei einem Ausfall möglich, damit man eigene Termine absagen kann
async function Ausfall() {
  await connection();
  return (await pvsVerbunden(prisma)) ? null : <PvsHinweis />;
}

// Wurde die Person während der Buchung gesperrt, erklärt die Anmeldeseite, warum sie wieder hier ist (BR4)
async function Sperre({ suche }: { suche: Promise<{ gesperrt?: string }> }) {
  return (await suche).gesperrt ? <Meldung art="fehler">Eine Online-Buchung ist für Sie gerade nicht möglich. Bitte rufen Sie in der Praxis an.</Meldung> : null;
}

export default function AnmeldenSeite({ searchParams }: PageProps<"/buchen">) {
  return (
    <main>
      <Schrittleiste aktiv={1} />
      <Seitentitel titel="Bei der Praxis anmelden" unterzeile="Online buchen können alle, die bereits Patient:in unserer Praxis sind." />
      <Suspense fallback={null}>
        <Sperre suche={searchParams as Promise<{ gesperrt?: string }>} />
      </Suspense>
      <Suspense fallback={null}>
        <Ausfall />
      </Suspense>
      <Karte className="max-w-lg">
        <Anmeldeformular />
      </Karte>
    </main>
  );
}
