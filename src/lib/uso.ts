import fs from "fs";
import path from "path";
import { limitesDe, type Limites } from "@/lib/config";

/**
 * Cuánto se usó hoy (mensajes al cerebro, imágenes y videos), para frenar en
 * el tope diario de Ajustes. Se guarda en .data/uso.json y vuelve a cero cada día.
 */

export type TipoUso = keyof Limites;
interface Uso extends Limites {
  fecha: string;
}

const FILE = path.join(process.cwd(), ".data", "uso.json");
const NOMBRE: Record<TipoUso, string> = { mensajes: "mensajes", imagenes: "imágenes", videos: "videos" };

function hoy(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function usoDeHoy(): Uso {
  try {
    const u = JSON.parse(fs.readFileSync(FILE, "utf8")) as Uso;
    if (u.fecha === hoy()) return { fecha: u.fecha, mensajes: u.mensajes ?? 0, imagenes: u.imagenes ?? 0, videos: u.videos ?? 0 };
  } catch {}
  return { fecha: hoy(), mensajes: 0, imagenes: 0, videos: 0 };
}

/** Si ya se llegó al tope de hoy, el aviso para el dueño; si no, null. */
export function topeAlcanzado(tipo: TipoUso): string | null {
  const tope = limitesDe()[tipo];
  if (!tope) return null;
  if (usoDeHoy()[tipo] < tope) return null;
  return `Se llegó al tope de hoy: ${tope} ${NOMBRE[tipo]}. Mañana vuelve a cero; para cambiarlo, ⚙ Ajustes → Límite diario.`;
}

export function sumarUso(tipo: TipoUso, n = 1) {
  const u = usoDeHoy();
  u[tipo] += n;
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(u), { encoding: "utf8", mode: 0o600 });
}
