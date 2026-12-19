import type { Db } from "./prisma";

// Wiederholungsrezept (Nachr. 11, 19): beantragt → freigegeben → abgeholt.
// Ohne ärztliche Freigabe kann keine Abholung gebucht werden. Die Freigabe selbst steht in rechte.ts.
export const REZEPT_ABHOLUNG = "Rezept-Abholung";

export type Rezeptstatus = "beantragt" | "freigegeben" | "abgeholt";

export type Antragsergebnis =
  | { ok: true; rezeptId: number }
  | { ok: false; grund: "nicht_berechtigt" | "medikament" | "ohne_hausarzt" | "doppelt" };

export async function beantrageRezept(db: Db, patientId: number, medikament: string, jetzt: Date): Promise<Antragsergebnis> {
  const name = medikament.trim().replace(/\s+/g, " ");
  const patient = await db.patient.findUnique({ where: { id: patientId } });
  // Gesperrte Personen haben keinen Online-Zugang (BR1, BR4)
  if (!patient || patient.onlineGesperrt) return { ok: false, grund: "nicht_berechtigt" };
  if (name.length < 2 || name.length > 200) return { ok: false, grund: "medikament" };
  if (patient.hausarztId === null) return { ok: false, grund: "ohne_hausarzt" };
  const offen = await db.wiederholungsrezept.findMany({ where: { patientId, status: "beantragt" } });
  if (offen.some((r) => r.medikament.toLowerCase() === name.toLowerCase())) return { ok: false, grund: "doppelt" };
  const rezept = await db.wiederholungsrezept.create({ data: { patientId, medikament: name, beantragtAm: jetzt } });
  return { ok: true, rezeptId: rezept.id };
}

/** Termine, die ein Rezept belegen. Abgesagte und verpasste zählen nicht, dann darf neu gebucht werden. */
const belegend = (ausserTerminId?: number) => ({
  status: { in: ["gebucht", "wahrgenommen"] },
  ...(ausserTerminId !== undefined ? { id: { not: ausserTerminId } } : {}),
});

/**
 * Das Rezept, für das jetzt eine Abholung gebucht werden darf, oder null:
 * freigegeben und noch ohne Abholtermin. Ohne Angabe das älteste passende.
 */
export function abholbaresRezept(db: Db, patientId: number, rezeptId?: number, ausserTerminId?: number) {
  return db.wiederholungsrezept.findFirst({
    where: {
      patientId,
      status: "freigegeben",
      ...(rezeptId !== undefined ? { id: rezeptId } : {}),
      termine: { none: belegend(ausserTerminId) },
    },
    orderBy: [{ freigegebenAm: "asc" }, { id: "asc" }],
  });
}

/** Alle Rezepte einer Person mit dem laufenden Abholtermin, neueste zuerst. */
export async function eigeneRezepte(db: Db, patientId: number) {
  const rezepte = await db.wiederholungsrezept.findMany({
    where: { patientId },
    include: { termine: { where: belegend(), orderBy: { beginn: "desc" }, take: 1 } },
    orderBy: [{ beantragtAm: "desc" }, { id: "desc" }],
  });
  return rezepte.map(({ termine, ...r }) => ({ ...r, status: r.status as Rezeptstatus, abholtermin: termine[0] ?? null }));
}
