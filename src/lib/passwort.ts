import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

// Passwörter werden nur als scrypt-Hash gespeichert, nie im Klartext.
export function hashPasswort(passwort: string): string {
  const salt = randomBytes(16).toString("base64url");
  const hash = scryptSync(passwort, salt, 32).toString("base64url");
  return `scrypt$${salt}$${hash}`;
}

export function pruefePasswort(passwort: string, gespeichert: string | null | undefined): boolean {
  if (!gespeichert) return false;
  const [verfahren, salt, hash] = gespeichert.split("$");
  if (verfahren !== "scrypt" || !salt || !hash) return false;
  const soll = Buffer.from(hash, "base64url");
  const ist = scryptSync(passwort, salt, soll.length);
  return timingSafeEqual(soll, ist);
}
