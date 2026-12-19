import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { fragebogenFuerTermin } from "@/lib/fragebogen";
import { prisma } from "@/lib/prisma";
import { sitzungPatientId } from "@/lib/sitzung";
import { formatTag, formatUhrzeit } from "@/lib/zeit";
import { Karte, Laden, Seitentitel } from "@/components/ui";
import { Fragebogenformular } from "./formular";

export default function FragebogenSeite({ params }: PageProps<"/buchen/fragebogen/[termin]">) {
  return (
    <main>
      <Suspense fallback={<Laden />}>
        <Inhalt params={params} />
      </Suspense>
    </main>
  );
}

async function Inhalt({ params }: { params: Promise<{ termin: string }> }) {
  const patientId = await sitzungPatientId();
  if (!patientId) redirect("/buchen");
  await connection();
  const { termin } = await params;
  const formular = await fragebogenFuerTermin(prisma, patientId, Number(termin), new Date());
  if (!formular) redirect("/buchen/meine-termine");
  const { termin: t, bogen, hausarzt } = formular;

  return (
    <div className="mx-auto max-w-lg">
      <Seitentitel titel={bogen.titel} unterzeile={`${formatTag(t.beginn)}, ${formatUhrzeit(t.beginn)} Uhr bei ${t.arzt.titel} ${t.arzt.name}`} />
      <Karte>
        <p className="mb-5 text-sm text-gedaempft">
          Alle Fragen sind freiwillig. Ihre Antworten sieht nur Ihre Hausärzt:in, {hausarzt.titel} {hausarzt.name}.
        </p>
        <Fragebogenformular terminId={t.id} fragen={bogen.fragen} antworten={formular.antworten} />
      </Karte>
    </div>
  );
}
