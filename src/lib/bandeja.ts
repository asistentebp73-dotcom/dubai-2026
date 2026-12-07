import fs from "fs";
import path from "path";
import crypto from "crypto";

/**
 * La bandeja del dueño: lo único que le llega personalmente. EUNOMIA (y el
 * equipo de redes) escalan acá lo urgente o relevante; todo lo demás lo
 * resuelven ellos. Vive en .data/bandeja.json.
 */

export type Prioridad = "urgente" | "relevante";

export interface Escalado {
  id: string;
  de: string;
  asunto: string;
  detalle: string;
  /** Qué necesita del dueño: decidir, firmar, llamar… */
  pide: string;
  prioridad: Prioridad;
  creado: string;
  resuelto?: string;
}

const FILE = path.join(process.cwd(), ".data", "bandeja.json");

export function bandeja(): Escalado[] {
  try {
    const b = JSON.parse(fs.readFileSync(FILE, "utf8")) as { items?: Escalado[] };
    return b.items ?? [];
  } catch {
    return [];
  }
}

function escribir(items: Escalado[]) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify({ items }, null, 2), { encoding: "utf8", mode: 0o600 });
}

export function escalar(e: Omit<Escalado, "id" | "creado">): Escalado {
  const nuevo: Escalado = {
    id: crypto.randomUUID().slice(0, 8),
    creado: new Date().toISOString(),
    de: e.de,
    asunto: e.asunto.trim().slice(0, 160),
    detalle: e.detalle.trim().slice(0, 2000),
    pide: e.pide.trim().slice(0, 400),
    prioridad: e.prioridad === "urgente" ? "urgente" : "relevante",
  };
  escribir([nuevo, ...bandeja()].slice(0, 300));
  return nuevo;
}

export function resolver(id: string, resuelto: boolean) {
  const items = bandeja();
  const e = items.find((x) => x.id === id);
  if (!e) throw new Error("No existe ese pendiente.");
  if (resuelto) e.resuelto = new Date().toISOString();
  else delete e.resuelto;
  escribir(items);
}

export function pendientes(): number {
  return bandeja().filter((x) => !x.resuelto).length;
}
