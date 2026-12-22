import crypto from "crypto";
import fs from "fs";
import path from "path";

/**
 * Los miembros de Pymia.Lat: pueden entrar a la oficina y hablar con los 21
 * expertos, pero no ven lo del dueño (ajustes, bandeja, leads, home office).
 * El dueño los da de alta y de baja desde ⚙ Ajustes → Miembros; el cobro de la
 * membresía va por fuera. Viven en .data/miembros.json (contraseñas con scrypt).
 */

export interface Miembro {
  usuario: string;
  nombre: string;
  sal: string;
  hash: string;
  activo: boolean;
  creado: string;
}

/** Lo que ve el dueño: sin sal ni hash. */
export type MiembroPublico = Omit<Miembro, "sal" | "hash">;

const FILE = path.join(process.cwd(), ".data", "miembros.json");
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };
export const USUARIO_VALIDO = /^[a-z0-9_-]{3,32}$/;
export const MIN_CLAVE = 10;
const MAX_MIEMBROS = 500;

export function miembros(): Miembro[] {
  try {
    return (JSON.parse(fs.readFileSync(FILE, "utf8")) as { items?: Miembro[] }).items ?? [];
  } catch {
    return [];
  }
}

export function miembro(usuario: string): Miembro | undefined {
  return miembros().find((m) => m.usuario === usuario);
}

function escribir(items: Miembro[]) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify({ items }, null, 2), { encoding: "utf8", mode: 0o600 });
}

function derivar(clave: string, sal: string): Buffer {
  return crypto.scryptSync(clave.normalize("NFKC"), sal, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
}

function conClave(clave: string) {
  const sal = crypto.randomBytes(16).toString("hex");
  return { sal, hash: derivar(clave, sal).toString("hex") };
}

export const publico = ({ usuario, nombre, activo, creado }: Miembro): MiembroPublico => ({ usuario, nombre, activo, creado });

function validarClave(clave: string) {
  if (typeof clave !== "string" || clave.trim().length < MIN_CLAVE || clave.length > 200) throw new Error(`La contraseña necesita al menos ${MIN_CLAVE} caracteres.`);
}

export function crearMiembro(usuario: string, nombre: string, clave: string): MiembroPublico {
  usuario = String(usuario ?? "").trim().toLowerCase();
  if (!USUARIO_VALIDO.test(usuario)) throw new Error("El usuario va en minúsculas, de 3 a 32 letras, números, - o _.");
  validarClave(clave);
  const items = miembros();
  if (items.some((m) => m.usuario === usuario)) throw new Error("Ya hay un miembro con ese usuario.");
  if (items.length >= MAX_MIEMBROS) throw new Error("Se llegó al máximo de miembros.");
  const m: Miembro = { usuario, nombre: String(nombre ?? "").trim().slice(0, 80) || usuario, ...conClave(clave.trim()), activo: true, creado: new Date().toISOString() };
  escribir([...items, m]);
  return publico(m);
}

/** Contraseña nueva: cierra las sesiones abiertas de ese miembro (cambia la sal). */
export function cambiarClaveMiembro(usuario: string, clave: string) {
  validarClave(clave);
  const items = miembros();
  const m = items.find((x) => x.usuario === usuario);
  if (!m) throw new Error("No existe ese miembro.");
  Object.assign(m, conClave(clave.trim()));
  escribir(items);
}

export function activarMiembro(usuario: string, activo: boolean) {
  const items = miembros();
  const m = items.find((x) => x.usuario === usuario);
  if (!m) throw new Error("No existe ese miembro.");
  m.activo = activo;
  escribir(items);
}

export function borrarMiembro(usuario: string) {
  escribir(miembros().filter((m) => m.usuario !== usuario));
}

export function claveDeMiembroCorrecta(usuario: string, clave: string): boolean {
  const m = miembro(String(usuario ?? "").trim().toLowerCase());
  if (typeof clave === "string") clave = clave.trim();
  // Igual se calcula un hash aunque no exista, para no delatar qué usuarios hay por el tiempo.
  const sal = m?.sal ?? "0".repeat(32);
  if (typeof clave !== "string" || !clave || clave.length > 200) return false;
  const dado = derivar(clave, sal);
  if (!m || !m.activo) return false;
  const esperado = Buffer.from(m.hash, "hex");
  return esperado.length === dado.length && crypto.timingSafeEqual(esperado, dado);
}
