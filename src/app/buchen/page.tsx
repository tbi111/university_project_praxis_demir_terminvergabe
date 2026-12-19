import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { pvsVerbunden } from "@/lib/pvs";
import { PvsHinweis } from "@/components/pvs-hinweis";
import { Karte, Seitentitel } from "@/components/ui";
import { Schrittleiste } from "@/components/schrittleiste";
import { Anmeldeformular } from "./anmeldeformular";

// Die Anmeldung bleibt auch bei einem Ausfall möglich, damit man eigene Termine absagen kann
async function Ausfall() {
  await connection();
  return (await pvsVerbunden(prisma)) ? null : <PvsHinweis />;
}

export default function AnmeldenSeite() {
  return (
    <main>
      <Schrittleiste aktiv={1} />
      <Seitentitel titel="Bei der Praxis anmelden" unterzeile="Online buchen können alle, die bereits Patient:in unserer Praxis sind." />
      <Suspense fallback={null}>
        <Ausfall />
      </Suspense>
      <Karte className="max-w-lg">
        <Anmeldeformular />
      </Karte>
    </main>
  );
}
