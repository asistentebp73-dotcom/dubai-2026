import fs from "fs";
import path from "path";

/**
 * Registro de accesos: una línea JSON por evento en .data/accesos.log (entradas,
 * fallos, bloqueos, cambios de miembros y leads). Nunca guarda contraseñas.
 * Al pasar 2 MB se rota a accesos.log.1 (se conserva una copia anterior).
 * El dueño ve los últimos eventos en ⚙ Ajustes → Registro de accesos.
 */

export type TipoEvento =
  | "entrada"
  | "fallo"
  | "bloqueo"
  | "bloqueo-general"
  | "salida"
  | "miembro-alta"
  | "miembro-baja"
  | "miembro-reactivado"
  | "miembro-clave"
  | "miembro-borrado"
  | "lead";

export interface Evento {
  fecha: string;
  tipo: TipoEvento;
  /** "dueño", el usuario del miembro o "visita". */
  quien: string;
  ip: string;
  detalle?: string;
}

const FILE = path.join(process.cwd(), ".data", "accesos.log");
const MAX_BYTES = 2 * 1024 * 1024;

export function registrar(tipo: TipoEvento, quien: string, ip: string, detalle?: string) {
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    if (fs.existsSync(FILE) && fs.statSync(FILE).size > MAX_BYTES) fs.renameSync(FILE, `${FILE}.1`);
    const e: Evento = { fecha: new Date().toISOString(), tipo, quien: quien.slice(0, 40), ip: ip.slice(0, 64), ...(detalle ? { detalle: detalle.slice(0, 200) } : {}) };
    fs.appendFileSync(FILE, `${JSON.stringify(e)}\n`, { encoding: "utf8", mode: 0o600 });
  } catch {
    // El registro nunca debe tumbar un login.
  }
}

/** Los últimos `n` eventos, del más nuevo al más viejo. */
export function ultimos(n = 50): Evento[] {
  try {
    const lineas = fs.readFileSync(FILE, "utf8").trim().split("\n").slice(-n);
    return lineas
      .map((l) => {
        try {
          return JSON.parse(l) as Evento;
        } catch {
          return null;
        }
      })
      .filter((e): e is Evento => e !== null)
      .reverse();
  } catch {
    return [];
  }
}
