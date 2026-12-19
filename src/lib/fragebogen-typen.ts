// Typen und Grenzen ohne Datenbank, damit auch das Formular im Browser sie nutzen kann.
export const ANTWORT_MAX = 500;

export type Frage = { id: string; text: string; optionen?: string[] };
export type Antwort = { id: string; frage: string; antwort: string };
