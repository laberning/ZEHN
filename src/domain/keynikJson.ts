// Felder der JSON-Dateien des Projekts Keynik prüfen und herausgeben (ADR-0009): ein Feld, das fehlt oder nicht passt, nennt Datei und Stelle (`where`).
// Gebraucht vom Leser des Spiels und vom Adapter für den Emulator (`dev/emulatorPc.ts`).

export type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

export function obj(v: unknown, where: string): Obj {
  if (!isObj(v)) throw new Error(`Keynik: ${where} fehlt oder ist kein Block`);
  return v;
}
export function str(v: unknown, where: string): string {
  if (typeof v !== 'string') throw new Error(`Keynik: ${where} fehlt oder ist kein Text`);
  return v;
}
export function strOrNull(v: unknown, where: string): string | null {
  if (v !== null && typeof v !== 'string') throw new Error(`Keynik: ${where} fehlt oder ist weder Text noch null`);
  return v;
}
export function int(v: unknown, where: string): number {
  if (typeof v !== 'number' || !Number.isInteger(v)) throw new Error(`Keynik: ${where} fehlt oder ist keine ganze Zahl`);
  return v;
}
export function num(v: unknown, where: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`Keynik: ${where} fehlt oder ist keine Zahl`);
  return v;
}
export function bool(v: unknown, where: string): boolean {
  if (typeof v !== 'boolean') throw new Error(`Keynik: ${where} fehlt oder ist weder wahr noch falsch`);
  return v;
}
export function list(v: unknown, where: string): unknown[] {
  if (!Array.isArray(v)) throw new Error(`Keynik: ${where} fehlt oder ist keine Liste`);
  return v;
}
export const strings = (v: unknown, where: string): string[] => list(v, where).map((x, i) => str(x, `${where} > ${i}`));
