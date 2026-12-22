import crypto from "crypto";
import fs from "fs";
import path from "path";
import { escalar } from "@/lib/bandeja";
import { usarCupoLead } from "@/lib/cupos";
import { registrar } from "@/lib/registro";

/**
 * Los leads que registran DIANA y VENUS cuando atienden a un visitante de la
 * oficina (sin membresía). Viven en .data/leads.json; cada lead nuevo deja
 * también un aviso en la bandeja del dueño (hasta 10 por día: el resto queda
 * solo en la pestaña de leads). Un mismo visitante, o un mismo contacto, tiene
 * un solo lead: si vuelve a dejar datos, se actualiza. Máximo 3 leads nuevos
 * por IP por día.
 */

export const SERVICIOS_LEAD = ["evaluador", "diagnostico", "express", "total", "membresia", "otro"] as const;
export type ServicioLead = (typeof SERVICIOS_LEAD)[number];
export type EstadoLead = "nuevo" | "contactado" | "descartado";

export interface Lead {
  id: string;
  creado: string;
  actualizado: string;
  /** El agente que lo registró (diana o venus). */
  agente: string;
  nombre: string;
  empresa: string;
  contacto: string;
  rubro: string;
  tamano: string;
  interes: ServicioLead;
  resumen: string;
  estado: EstadoLead;
  /** Identificador anónimo del navegador del visitante (para no duplicar). */
  visitante: string;
}

const FILE = path.join(process.cwd(), ".data", "leads.json");
const MAX_LEADS = 2000;
const MAX_NUEVOS_POR_DIA = 60;
const MAX_AVISOS_POR_DIA = 10;

/** El contacto sin espacios ni signos, para reconocer el mismo correo o teléfono. */
const clave = (c: string) => (c.includes("@") ? c.trim().toLowerCase() : c.replace(/\D/g, ""));

export function leads(): Lead[] {
  try {
    return (JSON.parse(fs.readFileSync(FILE, "utf8")) as { items?: Lead[] }).items ?? [];
  } catch {
    return [];
  }
}

function escribir(items: Lead[]) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify({ items: items.slice(0, MAX_LEADS) }, null, 2), { encoding: "utf8", mode: 0o600 });
}

const corto = (x: unknown, n: number) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, n);

/** Un correo o un teléfono (7 dígitos o más). */
export function contactoValido(c: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c) || (c.replace(/\D/g, "").length >= 7 && /^[+\d\s().-]+$/.test(c));
}

export function registrarLead(
  datos: { nombre?: unknown; empresa?: unknown; contacto?: unknown; rubro?: unknown; tamano?: unknown; interes?: unknown; resumen?: unknown },
  agente: string,
  visitante: string,
  ip: string,
): { lead: Lead; nuevo: boolean } {
  const contacto = corto(datos.contacto, 120);
  const nombre = corto(datos.nombre, 80);
  if (!nombre) throw new Error("Falta el nombre del visitante.");
  if (!contactoValido(contacto)) throw new Error("Falta un contacto válido: un correo o un WhatsApp con código de área.");
  const interes = (SERVICIOS_LEAD as readonly string[]).includes(String(datos.interes)) ? (datos.interes as ServicioLead) : "otro";
  const ahora = new Date().toISOString();
  const campos = {
    agente,
    nombre,
    empresa: corto(datos.empresa, 120),
    contacto,
    rubro: corto(datos.rubro, 120),
    tamano: corto(datos.tamano, 60),
    interes,
    resumen: corto(datos.resumen, 1200),
  };
  const items = leads();
  const previo = items.find((l) => l.visitante === visitante || clave(l.contacto) === clave(contacto));
  if (previo) {
    Object.assign(previo, campos, { actualizado: ahora });
    escribir(items);
    return { lead: previo, nuevo: false };
  }
  const hoy = ahora.slice(0, 10);
  const deHoy = items.filter((l) => l.creado.startsWith(hoy)).length;
  if (deHoy >= MAX_NUEVOS_POR_DIA) throw new Error("Hoy ya se registraron muchos contactos; el equipo te va a atender por la web.");
  const sinCupo = usarCupoLead(ip);
  if (sinCupo) throw new Error(sinCupo);
  const lead: Lead = { id: crypto.randomUUID().slice(0, 8), creado: ahora, actualizado: ahora, ...campos, estado: "nuevo", visitante };
  escribir([lead, ...items]);
  registrar("lead", "visita", ip, `${lead.nombre}${lead.empresa ? ` (${lead.empresa})` : ""}`);
  if (deHoy < MAX_AVISOS_POR_DIA)
    escalar({
    de: agente,
    asunto: `Lead nuevo: ${lead.nombre}${lead.empresa ? ` (${lead.empresa})` : ""}`,
    detalle: `${lead.resumen}\n\nRubro: ${lead.rubro || "—"} · Tamaño: ${lead.tamano || "—"} · Interés: ${lead.interes}`,
    pide: `Contactarlo: ${lead.contacto}`,
    prioridad: "relevante",
  });
  return { lead, nuevo: true };
}

export function cambiarEstadoLead(id: string, estado: EstadoLead) {
  if (!["nuevo", "contactado", "descartado"].includes(estado)) throw new Error("Estado inválido.");
  const items = leads();
  const l = items.find((x) => x.id === id);
  if (!l) throw new Error("No existe ese lead.");
  l.estado = estado;
  l.actualizado = new Date().toISOString();
  escribir(items);
}
