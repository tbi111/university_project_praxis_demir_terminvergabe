"use server";

import { redirect } from "next/navigation";
import { bucheReservierung, identifiziere, reserviere, sageOnlineAb } from "@/lib/buchung";
import { speichereAntworten } from "@/lib/fragebogen";
import { prisma } from "@/lib/prisma";
import { beantrageRezept } from "@/lib/rezept";
import { beendeSitzung, sitzungPatientId, starteSitzung } from "@/lib/sitzung";

export type AnmeldeZustand = {
  fehler?: { geburtsdatum?: string; nummer?: string; allgemein?: string };
  werte?: { geburtsdatum: string; nummer: string };
};

export async function anmelden(_vorher: AnmeldeZustand, formData: FormData): Promise<AnmeldeZustand> {
  const geburtsdatum = String(formData.get("geburtsdatum") ?? "");
  const nummer = String(formData.get("nummer") ?? "");
  const werte = { geburtsdatum, nummer };

  const fehler: AnmeldeZustand["fehler"] = {};
  if (!geburtsdatum) fehler.geburtsdatum = "Bitte geben Sie Ihr Geburtsdatum ein.";
  if (!nummer.trim()) fehler.nummer = "Bitte geben Sie Ihre Versichertennummer oder Patientennummer ein.";
  if (fehler.geburtsdatum || fehler.nummer) return { fehler, werte };

  const ergebnis = await identifiziere(prisma, { geburtsdatum, nummer });
  if (!ergebnis.ok) {
    const text = {
      eingabe: "Das Geburtsdatum ist ungültig.",
      nicht_gefunden:
        "Wir haben Sie mit diesen Angaben nicht gefunden. Neupatient:innen melden sich bitte zuerst telefonisch in der Praxis.",
      gesperrt: "Eine Online-Buchung ist für Sie gerade nicht möglich. Bitte rufen Sie in der Praxis an.",
    }[ergebnis.grund];
    return { fehler: { allgemein: text }, werte };
  }

  await starteSitzung(ergebnis.patientId);
  redirect("/buchen/termin");
}

export async function reservierenAktion(formData: FormData) {
  const patientId = await sitzungPatientId();
  if (!patientId) redirect("/buchen");
  const arztId = Number(formData.get("arzt"));
  const terminartId = Number(formData.get("art"));
  const beginn = new Date(String(formData.get("beginn")));
  const ab = String(formData.get("ab") ?? "");
  const rezeptId = Number(formData.get("rezept")) || undefined;

  const ergebnis = await reserviere(prisma, { patientId, arztId, terminartId, beginn, rezeptId, jetzt: new Date() });
  if (!ergebnis.ok && rezeptId) redirect(`/buchen/rezepte/${rezeptId}?ab=${ab}&fehler=${ergebnis.grund}`);
  if (!ergebnis.ok) redirect(`/buchen/termin?art=${terminartId}&arzt=${arztId}&ab=${ab}&fehler=${ergebnis.grund}`);
  redirect(`/buchen/bestaetigen?r=${ergebnis.reservierungId}`);
}

export async function buchenAktion(formData: FormData) {
  const patientId = await sitzungPatientId();
  if (!patientId) redirect("/buchen");
  const reservierungId = String(formData.get("reservierung"));

  const rezeptId = Number(formData.get("rezept")) || undefined;
  const ergebnis = await bucheReservierung(prisma, { reservierungId, patientId, jetzt: new Date() });
  if (!ergebnis.ok && ergebnis.grund === "gesperrt") redirect("/buchen?gesperrt=1");
  if (!ergebnis.ok) redirect(rezeptId ? `/buchen/rezepte/${rezeptId}?fehler=${ergebnis.grund}` : `/buchen/termin?fehler=${ergebnis.grund}`);
  redirect(`/buchen/fertig?t=${ergebnis.terminId}`);
}

export async function abmelden() {
  await beendeSitzung();
  redirect("/");
}

export async function absagenAktion(formData: FormData) {
  const patientId = await sitzungPatientId();
  if (!patientId) redirect("/buchen");
  const terminId = Number(formData.get("termin"));
  const ergebnis = await sageOnlineAb(prisma, { terminId, patientId, jetzt: new Date() });
  redirect(ergebnis.ok ? "/buchen/meine-termine?abgesagt=1" : `/buchen/meine-termine?fehler=${ergebnis.grund}`);
}

export type AntragZustand = { fehler?: string; medikament?: string };

export async function rezeptBeantragen(_vorher: AntragZustand, formData: FormData): Promise<AntragZustand> {
  const patientId = await sitzungPatientId();
  if (!patientId) redirect("/buchen");
  const medikament = String(formData.get("medikament") ?? "");
  const ergebnis = await beantrageRezept(prisma, patientId, medikament, new Date());
  if (!ergebnis.ok) {
    const fehler = {
      nicht_berechtigt: "Ein Online-Antrag ist für Sie gerade nicht möglich. Bitte rufen Sie in der Praxis an.",
      medikament: "Bitte geben Sie das Medikament ein (2 bis 200 Zeichen).",
      ohne_hausarzt: "Bei uns ist keine Hausärzt:in für Sie eingetragen. Bitte rufen Sie in der Praxis an.",
      doppelt: "Für dieses Medikament läuft schon ein Antrag.",
    }[ergebnis.grund];
    return { fehler, medikament };
  }
  redirect("/buchen/rezepte?beantragt=1");
}

export type FragebogenZustand = { fehler?: string; werte?: Record<string, string> };

export async function fragebogenSpeichern(_vorher: FragebogenZustand, formData: FormData): Promise<FragebogenZustand> {
  const patientId = await sitzungPatientId();
  if (!patientId) redirect("/buchen");
  const terminId = Number(formData.get("termin"));
  const eingaben = Object.fromEntries(
    [...formData].filter(([name]) => name.startsWith("frage_")).map(([name, wert]) => [name.slice("frage_".length), String(wert)]),
  );
  const ergebnis = await speichereAntworten(prisma, { patientId, terminId, eingaben, jetzt: new Date() });
  if (!ergebnis.ok) {
    const fehler = {
      nicht_moeglich: "Für diesen Termin lässt sich der Fragebogen nicht mehr ausfüllen.",
      eingabe: "Bitte prüfen Sie Ihre Antworten. Jede darf höchstens 500 Zeichen lang sein.",
    }[ergebnis.grund];
    return { fehler, werte: eingaben };
  }
  redirect(`/buchen/meine-termine?fragebogen=${ergebnis.gespeichert ? "gespeichert" : "leer"}`);
}
