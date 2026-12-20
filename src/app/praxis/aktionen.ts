"use server";

import { redirect } from "next/navigation";
import { legeAbwesenheitAn, loescheAbwesenheit } from "@/lib/abwesenheit";
import { buchePraxis, legePatientAn, sageTerminAb } from "@/lib/praxis";
import { briefErledigt, erzeugeErinnerungen } from "@/lib/nachrichten";
import { entscheideSperre, markiereNoShow, markiereWahrgenommen, nimmNoShowZurueck } from "@/lib/noshow";
import { legeNotizAn } from "@/lib/rechte";
import { prisma } from "@/lib/prisma";
import { setzePvsVerbindung } from "@/lib/pvs";
import { legeSprechzeitAn, loescheSprechzeit } from "@/lib/sprechzeit";
import { beendePraxisSitzung, istPraxisSitzung, praxisPasswortGesetzt, praxisPasswortStimmt, startePraxisSitzung } from "@/lib/sitzung";
import { berlinTag } from "@/lib/zeit";

async function nurPraxis() {
  if (!(await istPraxisSitzung())) redirect("/praxis/anmelden");
}

export type PraxisAnmeldeZustand = { fehler?: string };

export async function praxisAnmelden(_vorher: PraxisAnmeldeZustand, formData: FormData): Promise<PraxisAnmeldeZustand> {
  if (!praxisPasswortGesetzt()) return { fehler: "Es ist noch kein Praxis-Passwort eingerichtet (PRAXIS_PASSWORT in der Datei .env)." };
  if (!praxisPasswortStimmt(String(formData.get("passwort") ?? ""))) return { fehler: "Das Passwort stimmt nicht." };
  await startePraxisSitzung();
  redirect("/praxis/kalender");
}

export async function praxisAbmelden() {
  await beendePraxisSitzung();
  redirect("/praxis/anmelden");
}

export type AnlageZustand = {
  fehler?: Partial<Record<"name" | "geburtsdatum" | "versichertennummer", string>>;
  werte?: Record<string, string>;
};

export async function patientAnlegen(_vorher: AnlageZustand, formData: FormData): Promise<AnlageZustand> {
  await nurPraxis();
  const werte = {
    name: String(formData.get("name") ?? ""),
    geburtsdatum: String(formData.get("geburtsdatum") ?? ""),
    versichertennummer: String(formData.get("versichertennummer") ?? ""),
    hausarzt: String(formData.get("hausarzt") ?? ""),
  };
  const ergebnis = await legePatientAn(prisma, {
    name: werte.name,
    geburtsdatum: werte.geburtsdatum,
    versichertennummer: werte.versichertennummer,
    hausarztId: werte.hausarzt ? Number(werte.hausarzt) : null,
    smsEinwilligung: formData.get("sms") === "ja",
  });
  if (!ergebnis.ok) return { fehler: ergebnis.fehler, werte };
  redirect(`/praxis/neu?patient=${ergebnis.patientId}&angelegt=1`);
}

export async function terminBuchen(formData: FormData) {
  await nurPraxis();
  const patientId = Number(formData.get("patient"));
  const arztId = Number(formData.get("arzt"));
  const terminartId = Number(formData.get("art"));
  const beginn = new Date(String(formData.get("beginn")));
  const ersetzt = Number(formData.get("ersetzt")) || undefined;
  const abw = Number(formData.get("abw")) || undefined;
  const ergebnis = await buchePraxis(prisma, { patientId, arztId, terminartId, beginn, jetzt: new Date(), ersetztTerminId: ersetzt });
  const umbuchung = `${ersetzt ? `&ersetzt=${ersetzt}` : ""}${abw ? `&abw=${abw}` : ""}`;
  if (!ergebnis.ok) redirect(`/praxis/neu?patient=${patientId}&art=${terminartId}&arzt=${arztId}&tag=${berlinTag(beginn)}&fehler=${ergebnis.grund}${umbuchung}`);
  if (abw) redirect(`/praxis/abwesenheiten/${abw}?umgebucht=1`);
  redirect(`/praxis/kalender?tag=${berlinTag(beginn)}&neu=${ergebnis.terminId}`);
}

export async function terminAbsagen(formData: FormData) {
  await nurPraxis();
  const terminId = Number(formData.get("termin"));
  const termin = await prisma.termin.findUnique({ where: { id: terminId } });
  const ok = await sageTerminAb(prisma, terminId);
  const zurueck = String(formData.get("zurueck") ?? "");
  if (/^\/praxis\/abwesenheiten\/\d+$/.test(zurueck)) redirect(`${zurueck}?${ok ? "abgesagt=1" : "fehler=absage"}`);
  redirect(`/praxis/kalender?tag=${termin ? berlinTag(termin.beginn) : ""}&${ok ? "abgesagt=1" : "fehler=absage"}`);
}

export type AbwesenheitZustand = {
  fehler?: Partial<Record<"vonTag" | "bisTag" | "grund" | "zeitraum", string>>;
  werte?: Record<string, string>;
};

export async function abwesenheitAnlegen(_vorher: AbwesenheitZustand, formData: FormData): Promise<AbwesenheitZustand> {
  await nurPraxis();
  const werte = Object.fromEntries(["arzt", "vonTag", "bisTag", "vonUhrzeit", "bisUhrzeit", "grund"].map((k) => [k, String(formData.get(k) ?? "")]));
  const ergebnis = await legeAbwesenheitAn(
    prisma,
    {
      arztId: werte.arzt === "praxis" ? null : Number(werte.arzt),
      vonTag: werte.vonTag,
      bisTag: werte.bisTag || werte.vonTag,
      vonUhrzeit: werte.vonUhrzeit || undefined,
      bisUhrzeit: werte.bisUhrzeit || undefined,
      grund: werte.grund,
    },
    new Date(),
  );
  if (!ergebnis.ok) return { fehler: ergebnis.fehler, werte };
  redirect(`/praxis/abwesenheiten/${ergebnis.id}?neu=1`);
}

export async function abwesenheitLoeschen(formData: FormData) {
  await nurPraxis();
  await loescheAbwesenheit(prisma, Number(formData.get("abwesenheit")));
  redirect("/praxis/abwesenheiten?geloescht=1");
}

export async function mfaNotiz(formData: FormData) {
  await nurPraxis();
  const terminId = Number(formData.get("termin"));
  await legeNotizAn(prisma, { art: "mfa" }, terminId, String(formData.get("text") ?? ""));
  redirect(`/praxis/termin/${terminId}`);
}

// ---------- F-006: No-Show und Prüfung ----------

export async function terminErschienen(formData: FormData) {
  await nurPraxis();
  const terminId = Number(formData.get("termin"));
  await markiereWahrgenommen(prisma, terminId, new Date());
  redirect(`/praxis/termin/${terminId}`);
}

export async function terminNichtErschienen(formData: FormData) {
  await nurPraxis();
  const terminId = Number(formData.get("termin"));
  const ergebnis = await markiereNoShow(prisma, terminId, new Date());
  if (!ergebnis.ok) redirect(`/praxis/termin/${terminId}?fehler=${ergebnis.grund}`);
  redirect(`/praxis/termin/${terminId}?noshow=${ergebnis.anzahl}${ergebnis.pruefungAngelegt ? "&pruefung=1" : ""}`);
}

export async function noShowZuruecknehmen(formData: FormData) {
  await nurPraxis();
  const terminId = Number(formData.get("termin"));
  const ok = await nimmNoShowZurueck(prisma, terminId);
  redirect(`/praxis/termin/${terminId}?${ok ? "zurueck=1" : "fehler=zuruecknehmen"}`);
}

export async function sperreEntscheiden(formData: FormData) {
  await nurPraxis();
  const sperren = formData.get("entscheidung") === "sperren";
  const ok = await entscheideSperre(prisma, Number(formData.get("pruefung")), sperren, new Date());
  redirect(`/praxis/pruefung?${ok ? `entschieden=${sperren ? "gesperrt" : "verworfen"}` : "fehler=erledigt"}`);
}

// ---------- F-007: Nachrichten ----------

export async function erinnerungenErzeugen() {
  await nurPraxis();
  const anzahl = await erzeugeErinnerungen(prisma, new Date());
  redirect(`/praxis/nachrichten?erinnert=${anzahl}`);
}

export async function briefAlsErledigtMarkieren(formData: FormData) {
  await nurPraxis();
  const ok = await briefErledigt(prisma, Number(formData.get("nachricht")), new Date());
  redirect(`/praxis/nachrichten?${ok ? "erledigt=1" : "fehler=erledigt"}`);
}

// ---------- F-008: Ausfall der Praxissoftware ----------

export async function pvsUmschalten(formData: FormData) {
  await nurPraxis();
  await setzePvsVerbindung(prisma, formData.get("verbunden") === "ja", new Date());
  redirect("/praxis/kalender");
}

// ---------- F-004: Sprechzeiten ----------

export type SprechzeitZustand = {
  fehler?: Partial<Record<"arzt" | "wochentag" | "beginn" | "ende" | "zeitraum", string>>;
  werte?: Record<string, string>;
};

export async function sprechzeitAnlegen(_vorher: SprechzeitZustand, formData: FormData): Promise<SprechzeitZustand> {
  await nurPraxis();
  const werte = Object.fromEntries(["arzt", "wochentag", "beginn", "ende", "akut"].map((k) => [k, String(formData.get(k) ?? "")]));
  const ergebnis = await legeSprechzeitAn(prisma, {
    arztId: Number(werte.arzt),
    wochentag: Number(werte.wochentag),
    beginn: werte.beginn,
    ende: werte.ende,
    akut: werte.akut === "ja",
  });
  if (!ergebnis.ok) return { fehler: ergebnis.fehler, werte };
  redirect("/praxis/sprechzeiten?neu=1");
}

export async function sprechzeitLoeschen(formData: FormData) {
  await nurPraxis();
  await loescheSprechzeit(prisma, Number(formData.get("sprechzeit")));
  redirect("/praxis/sprechzeiten?geloescht=1");
}
