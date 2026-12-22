import crypto from "crypto";
import fs from "fs";
import path from "path";
import { secretoServidor } from "@/lib/acceso";

/**
 * Cupos diarios de quienes no son el dueño, separados de su tope (src/lib/uso.ts):
 * - visitantes: 10 mensajes por visitante, 12 por IP (por si borra la cookie),
 *   30 por hora y 100 por día entre todos; 3 leads por IP por día;
 * - miembros: 30 mensajes por miembro y 150 entre todos por día (cada experto
 *   que convoca ORION cuenta uno), y 3 imágenes por miembro y 10 entre todos.
 *   Nada de esto toca el tope del dueño: un miembro no puede dejarlo sin agentes.
 * Las IP se guardan con un hash con secreto que cambia cada día. Vive en .data/cupos.json.
 */

export const VISITA_POR_PERSONA = 10;
export const VISITA_POR_IP = 12;
export const VISITA_POR_HORA = 30;
export const VISITA_POR_DIA = 100;
export const LEADS_POR_IP = 3;
export const MIEMBRO_POR_DIA = 30;
export const MIEMBROS_POR_DIA = 150;
export const MIEMBRO_IMAGENES = 3;
export const MIEMBROS_IMAGENES = 10;
/** Voz (Gemini TTS): respuestas de la visita leídas por día entre todas; tramos (~1 oración) por miembro y entre todos. */
export const VOZ_VISITA_POR_DIA = 100;
export const VOZ_MIEMBRO_POR_DIA = 100;
export const VOZ_MIEMBROS_POR_DIA = 400;

interface Cupos {
  fecha: string;
  visitas: number;
  hora: string;
  visitasHora: number;
  porVisitante: Record<string, number>;
  porIp: Record<string, number>;
  leadsPorIp: Record<string, number>;
  miembros: number;
  porMiembro: Record<string, number>;
  imagenesMiembros: number;
  imagenesPorMiembro: Record<string, number>;
  vozVisitas: number;
  vozMiembros: number;
  vozPorMiembro: Record<string, number>;
}

const FILE = path.join(process.cwd(), ".data", "cupos.json");

function hoy(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const horaActual = () => `${hoy()}T${String(new Date().getHours()).padStart(2, "0")}`;

function vacio(): Cupos {
  return { fecha: hoy(), visitas: 0, hora: horaActual(), visitasHora: 0, porVisitante: {}, porIp: {}, leadsPorIp: {}, miembros: 0, porMiembro: {}, imagenesMiembros: 0, imagenesPorMiembro: {}, vozVisitas: 0, vozMiembros: 0, vozPorMiembro: {} };
}

function leer(): Cupos {
  let c = vacio();
  try {
    const g = JSON.parse(fs.readFileSync(FILE, "utf8")) as Partial<Cupos>;
    if (g.fecha === hoy()) c = { ...c, ...g } as Cupos;
  } catch {}
  if (c.hora !== horaActual()) {
    c.hora = horaActual();
    c.visitasHora = 0;
  }
  return c;
}

function guardar(c: Cupos) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(c), { encoding: "utf8", mode: 0o600 });
}

// Con el secreto del servidor y la fecha: no se puede revertir ni seguir a una IP entre días.
const ipHash = (ip: string, fecha: string) => crypto.createHmac("sha256", secretoServidor()).update(`${fecha}|${ip}`).digest("hex").slice(0, 16);

/** Si el visitante todavía puede escribir, lo cuenta y devuelve null; si no, el aviso. */
export function usarCupoVisita(visitante: string, ip: string): string | null {
  const c = leer();
  const h = ipHash(ip, c.fecha);
  if (c.visitas >= VISITA_POR_DIA) return "La torre ya recibió todas las visitas de hoy: el equipo está concentrado en sus clientes. Dejanos tu consulta en pymia.lat y te respondemos.";
  if (c.visitasHora >= VISITA_POR_HORA) return "Ahora hay muchas visitas en recepción y el equipo necesita concentrarse. Probá de nuevo en un rato o escribinos desde pymia.lat.";
  if ((c.porVisitante[visitante] ?? 0) >= VISITA_POR_PERSONA || (c.porIp[h] ?? 0) >= VISITA_POR_IP)
    return "Completaste tu visita de hoy: las visitas tienen cupo diario para que nuestros expertos no pierdan la concentración con sus clientes. Volvé mañana o escribinos desde pymia.lat.";
  c.visitas += 1;
  c.visitasHora += 1;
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

/** Un lead nuevo desde esta IP: null si puede, el aviso si ya dejó demasiados hoy. */
export function usarCupoLead(ip: string): string | null {
  const c = leer();
  const h = ipHash(ip, c.fecha);
  if ((c.leadsPorIp[h] ?? 0) >= LEADS_POR_IP) return "Ya registramos varios contactos desde esta conexión hoy. Si necesitás corregir algo, escribinos desde pymia.lat.";
  c.leadsPorIp[h] = (c.leadsPorIp[h] ?? 0) + 1;
  guardar(c);
  return null;
}

/** `n` mensajes de un miembro (uno por respuesta y uno por experto que convoca ORION). */
export function usarCupoMiembro(usuario: string, n = 1): string | null {
  const c = leer();
  if ((c.porMiembro[usuario] ?? 0) + n > MIEMBRO_POR_DIA) return `Llegaste a tus ${MIEMBRO_POR_DIA} mensajes de hoy. Mañana vuelve a cero.`;
  if (c.miembros + n > MIEMBROS_POR_DIA) return "La oficina llegó a su tope de hoy para miembros. Mañana vuelve a cero.";
  c.porMiembro[usuario] = (c.porMiembro[usuario] ?? 0) + n;
  c.miembros += n;
  guardar(c);
  return null;
}

export function usarImagenMiembro(usuario: string): string | null {
  const c = leer();
  if ((c.imagenesPorMiembro[usuario] ?? 0) >= MIEMBRO_IMAGENES) return `Llegaste a tus ${MIEMBRO_IMAGENES} imágenes de hoy. Mañana vuelve a cero.`;
  if (c.imagenesMiembros >= MIEMBROS_IMAGENES) return "La oficina llegó a su tope de imágenes de hoy para miembros. Mañana vuelve a cero.";
  c.imagenesPorMiembro[usuario] = (c.imagenesPorMiembro[usuario] ?? 0) + 1;
  c.imagenesMiembros += 1;
  guardar(c);
  return null;
}

/** Una respuesta de la visita leída en voz alta (se cuenta al pedir su primer tramo). */
export function usarVozVisita(): string | null {
  const c = leer();
  if (c.vozVisitas >= VOZ_VISITA_POR_DIA) return "Por hoy la recepción responde solo por escrito, para no distraer al equipo.";
  c.vozVisitas += 1;
  guardar(c);
  return null;
}

/** Un tramo leído en voz alta para un miembro (una respuesta usa de 1 a 8). */
export function usarVozMiembro(usuario: string): string | null {
  const c = leer();
  if ((c.vozPorMiembro[usuario] ?? 0) >= VOZ_MIEMBRO_POR_DIA) return `Llegaste a tus ${VOZ_MIEMBRO_POR_DIA} tramos de voz de hoy. Mañana vuelve a cero.`;
  if (c.vozMiembros >= VOZ_MIEMBROS_POR_DIA) return "La oficina llegó a su tope de voz de hoy para miembros. Mañana vuelve a cero.";
  c.vozPorMiembro[usuario] = (c.vozPorMiembro[usuario] ?? 0) + 1;
  c.vozMiembros += 1;
  guardar(c);
  return null;
}
