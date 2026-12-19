import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { Karte, Laden, Seitentitel } from "@/components/ui";
import { ArztAnmeldeformular } from "./formular";

export default function ArztAnmelden() {
  return (
    <main className="mx-auto w-full max-w-4xl">
      <Seitentitel titel="Bereich für Ärzt:innen" unterzeile="Tagesliste, Termingrund und Notizen. Jede Ärzt:in meldet sich mit dem eigenen Passwort an." />
      <Karte className="max-w-lg">
        <Suspense fallback={<Laden />}>
          <Formular />
        </Suspense>
      </Karte>
    </main>
  );
}

async function Formular() {
  await connection();
  const aerzte = await prisma.arzt.findMany({ where: { aktiv: true }, orderBy: { id: "asc" } });
  return <ArztAnmeldeformular aerzte={aerzte.map((a) => ({ id: a.id, name: `${a.titel} ${a.name}` }))} />;
}
