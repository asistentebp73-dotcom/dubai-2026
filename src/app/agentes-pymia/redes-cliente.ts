/**
 * Lo que comparten las pantallas del home office: el estado que devuelve
 * /api/redes, cómo producir en vivo y los colores de cada red.
 */
import type { Revision } from "@/lib/calidad";
import type { Escalado } from "@/lib/bandeja";
import type { Informe, Metrica, Pieza, Plan } from "@/lib/redes";
import type { Formato, RedId } from "@/lib/redes-equipo";

export interface EstadoRedes {
  vertex: boolean;
  redes: { id: RedId; nombre: string; publicar: string; formatos: Formato[] }[];
  ritmo: Record<RedId, number>;
  criterios: { id: string; nombre: string; que: string }[];
  notaMinima: number;
  marca: {
    cuentas: Partial<Record<RedId, { url: string; nota: string }>>;
    marcas: { id: string; nombre: string; web: string }[];
    pilares: { id: string; nombre: string; marca: string }[];
  } | null;
  piezas: Pieza[];
  plan: Plan | null;
  metricas: Metrica[];
  informes: Informe[];
  bandeja: Escalado[];
  uso: { hoy: { mensajes: number; imagenes: number; videos: number }; limites: { mensajes: number; imagenes: number; videos: number } };
}

export type { Escalado, Informe, Metrica, Pieza, Plan, Revision, RedId };

export const COLOR_RED: Record<RedId, string> = {
  linkedin: "#3b8fe0",
  instagram: "#e1306c",
  tiktok: "#25f4ee",
  youtube: "#ff3b3b",
  facebook: "#4f8ff7",
  x: "#e8e8e8",
};

export const SIGLA_RED: Record<RedId, string> = { linkedin: "in", instagram: "IG", tiktok: "TT", youtube: "YT", facebook: "f", x: "X" };

export const NOMBRE_MARCA: Record<string, string> = { pymia: "PYMIA", bp: "Buenas Prácticas", ambas: "Puente", auto: "Que elija" };

export const NOMBRE_ESTADO: Record<string, string> = {
  revision: "En revisión",
  lista: "Lista para tu OK",
  aprobada: "Aprobada",
  publicada: "Publicada",
  descartada: "Descartada",
};

export async function pedir<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init?.body ? { ...init, headers: { "Content-Type": "application/json", ...(init.headers ?? {}) } } : init);
  const j = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(j.error ?? `Error ${r.status}`);
  return j;
}

/** Pide una producción y va pasando cada aviso; devuelve la pieza terminada. */
export async function producirEnVivo(cuerpo: object, onAviso: (t: string) => void): Promise<Pieza> {
  const r = await fetch("/api/redes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
  if (!r.ok || !r.body) {
    const j = (await r.json().catch(() => ({}))) as { error?: string };
    throw new Error(j.error ?? `Error ${r.status}`);
  }
  const lector = r.body.getReader();
  const dec = new TextDecoder();
  let resto = "";
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    resto += dec.decode(value, { stream: true });
    const lineas = resto.split("\n");
    resto = lineas.pop() ?? "";
    for (const l of lineas) {
      if (!l.trim()) continue;
      const ev = JSON.parse(l) as { aviso?: string; pieza?: Pieza; error?: string };
      if (ev.aviso) onAviso(ev.aviso);
      if (ev.error) throw new Error(ev.error);
      if (ev.pieza) return ev.pieza;
    }
  }
  throw new Error("La producción se cortó. Probá de nuevo.");
}

export function fechaCorta(iso: string) {
  const d = iso.length === 10 ? new Date(`${iso}T12:00:00`) : new Date(iso);
  return d.toLocaleDateString("es-AR", { weekday: "short", day: "numeric", month: "short" });
}
