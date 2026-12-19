"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { gibRezeptFrei, legeNotizAn, pruefeArztZugang } from "@/lib/rechte";
import { beendeArztSitzung, sitzungArztId, starteArztSitzung } from "@/lib/sitzung";

export type ArztAnmeldeZustand = { fehler?: string; arzt?: string };

export async function arztAnmelden(_vorher: ArztAnmeldeZustand, formData: FormData): Promise<ArztAnmeldeZustand> {
  const arzt = String(formData.get("arzt") ?? "");
  const ok = await pruefeArztZugang(prisma, Number(arzt), String(formData.get("passwort") ?? ""));
  if (!ok) return { fehler: "Name oder Passwort stimmen nicht.", arzt };
  await starteArztSitzung(Number(arzt));
  redirect("/arzt/heute");
}

export async function arztAbmelden() {
  await beendeArztSitzung();
  redirect("/arzt/anmelden");
}

export async function arztNotiz(formData: FormData) {
  const arztId = await sitzungArztId();
  if (!arztId) redirect("/arzt/anmelden");
  const terminId = Number(formData.get("termin"));
  const r = await legeNotizAn(prisma, { art: "arzt", arztId }, terminId, String(formData.get("text") ?? ""));
  redirect(`/arzt/termin/${terminId}?${r.ok ? "notiz=1" : `fehler=${r.grund}`}`);
}

export async function rezeptFreigeben(formData: FormData) {
  const arztId = await sitzungArztId();
  if (!arztId) redirect("/arzt/anmelden");
  const ok = await gibRezeptFrei(prisma, { art: "arzt", arztId }, Number(formData.get("rezept")), new Date());
  redirect(`/arzt/rezepte?${ok ? "freigegeben=1" : "fehler=erledigt"}`);
}
