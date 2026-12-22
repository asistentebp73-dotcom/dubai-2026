import crypto from "crypto";
import fs from "fs";
import path from "path";

/**
 * Cupos diarios de quienes no son el dueño, aparte de su propio tope:
 * - visitantes: 10 mensajes por visitante (y 20 por IP, por si borra la cookie)
 *   y 100 entre todos por día;
 * - miembros: 30 mensajes por miembro por día (además cuentan para el tope del dueño,
 *   porque gastan sus créditos).
 * Las IP se guardan con hash, nunca en claro. Vive en .data/cupos.json.
 */

export const VISITA_POR_PERSONA = 10;
export const VISITA_POR_IP = 20;
export const VISITA_POR_DIA = 100;
export const MIEMBRO_POR_DIA = 30;

interface Cupos {
  fecha: string;
  visitas: number;
  porVisitante: Record<string, number>;
  porIp: Record<string, number>;
  porMiembro: Record<string, number>;
}

const FILE = path.join(process.cwd(), ".data", "cupos.json");

function hoy(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function leer(): Cupos {
  try {
    const c = JSON.parse(fs.readFileSync(FILE, "utf8")) as Cupos;
    if (c.fecha === hoy()) return { fecha: c.fecha, visitas: c.visitas ?? 0, porVisitante: c.porVisitante ?? {}, porIp: c.porIp ?? {}, porMiembro: c.porMiembro ?? {} };
  } catch {}
  return { fecha: hoy(), visitas: 0, porVisitante: {}, porIp: {}, porMiembro: {} };
}

function guardar(c: Cupos) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(c), { encoding: "utf8", mode: 0o600 });
}

// La sal del hash cambia cada día: no se puede seguir a una IP entre días.
const ipHash = (ip: string, fecha: string) => crypto.createHash("sha256").update(`${fecha}|${ip}`).digest("hex").slice(0, 16);

/** Si el visitante todavía puede escribir, lo cuenta y devuelve null; si no, el aviso. */
export function usarCupoVisita(visitante: string, ip: string): string | null {
  const c = leer();
  const h = ipHash(ip, c.fecha);
  if (c.visitas >= VISITA_POR_DIA) return "Hoy la recepción ya atendió a muchas visitas. Dejanos tu consulta en pymia.lat y te respondemos.";
  if ((c.porVisitante[visitante] ?? 0) >= VISITA_POR_PERSONA || (c.porIp[h] ?? 0) >= VISITA_POR_IP)
    return "Llegaste al límite de mensajes de la visita de hoy. Para seguir, escribinos desde pymia.lat o volvé mañana.";
  c.visitas += 1;
  c.porVisitante[visitante] = (c.porVisitante[visitante] ?? 0) + 1;
  c.porIp[h] = (c.porIp[h] ?? 0) + 1;
  guardar(c);
  return null;
}

/** Mensajes que le quedan hoy a este visitante. */
export function restanVisita(visitante: string): number {
  const c = leer();
  return Math.max(0, Math.min(VISITA_POR_PERSONA - (c.porVisitante[visitante] ?? 0), VISITA_POR_DIA - c.visitas));
}

export function usarCupoMiembro(usuario: string): string | null {
  const c = leer();
  if ((c.porMiembro[usuario] ?? 0) >= MIEMBRO_POR_DIA) return `Llegaste a tus ${MIEMBRO_POR_DIA} mensajes de hoy. Mañana vuelve a cero.`;
  c.porMiembro[usuario] = (c.porMiembro[usuario] ?? 0) + 1;
  guardar(c);
  return null;
}
