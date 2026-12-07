import fs from "fs";
import path from "path";
import type { RedId } from "@/lib/redes-equipo";

/**
 * La marca del dueño (quién es, su voz, sus marcas, cómo se potencian, sus
 * cuentas y metas), en .data/marca.json, fuera de git. Es la estrategia que
 * ATHENA le da al equipo de redes y lo que sabe EUNOMIA.
 */

export interface MarcaNegocio {
  id: string;
  nombre: string;
  web: string;
  que: string;
  publico: string;
  llamada: string;
}

export interface Marca {
  persona: string;
  voz: string;
  marcas: MarcaNegocio[];
  sinergia: string;
  pilares: { id: string; nombre: string; marca: string }[];
  cuentas: Partial<Record<RedId, { url: string; nota: string }>>;
  metas: string;
}

const FILE = path.join(process.cwd(), ".data", "marca.json");

export function leerMarca(): Marca | null {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8")) as Marca;
  } catch {
    return null;
  }
}

export function guardarMarca(cambios: { cuentas?: Partial<Record<RedId, { url?: string; nota?: string }>>; voz?: string; metas?: string }) {
  const m = leerMarca();
  if (!m) throw new Error("Todavía no hay marca configurada (.data/marca.json).");
  for (const [red, c] of Object.entries(cambios.cuentas ?? {})) {
    const actual = m.cuentas[red as RedId] ?? { url: "", nota: "" };
    if (typeof c?.url === "string") actual.url = c.url.trim().slice(0, 300);
    if (typeof c?.nota === "string") actual.nota = c.nota.trim().slice(0, 600);
    m.cuentas[red as RedId] = actual;
  }
  if (typeof cambios.voz === "string" && cambios.voz.trim()) m.voz = cambios.voz.trim().slice(0, 2000);
  if (typeof cambios.metas === "string" && cambios.metas.trim()) m.metas = cambios.metas.trim().slice(0, 2000);
  fs.writeFileSync(FILE, JSON.stringify(m, null, 2), { encoding: "utf8", mode: 0o600 });
}

/** La marca en texto, para el system prompt. */
export function textoMarca(m: Marca | null = leerMarca()): string {
  if (!m) return "Todavía no hay una marca configurada: pedile al dueño que la defina.";
  return [
    `QUIÉN ES EL DUEÑO: ${m.persona}`,
    `SU VOZ: ${m.voz}`,
    "SUS MARCAS:",
    ...m.marcas.map((x) => `- ${x.nombre} (${x.web}): ${x.que} Público: ${x.publico} Llamada a la acción: «${x.llamada}».`),
    `CÓMO SE POTENCIAN: ${m.sinergia}`,
    `PILARES DE CONTENIDO: ${m.pilares.map((p) => `${p.nombre} [${p.marca}]`).join("; ")}.`,
    `METAS: ${m.metas}`,
  ].join("\n");
}
