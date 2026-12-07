import { GEMINI_POR_DEFECTO, leerConfig, MODELOS_GEMINI } from "@/lib/config";
import { investigarGemini, jsonGemini, type Fuente } from "@/lib/gemini";
import { textoMarca } from "@/lib/marca";
import { CM } from "@/lib/redes-equipo";

/**
 * El control de calidad de HERMES, el community manager: toda publicación y
 * todo newsletter pasa por esta rúbrica antes de llegar al dueño. Si no la
 * aprueba, el especialista corrige con sus cambios y se vuelve a revisar.
 *
 * La aprobación la decide este código con los puntajes, no el modelo: promedio
 * de 8 o más, ningún criterio debajo de 7 y veracidad de 8 o más (un dato sin
 * respaldo en la investigación la baja a 5).
 */

export const CRITERIOS = {
  gancho: "El comienzo (las primeras líneas, la primera diapositiva o los primeros 2 segundos) frena el scroll y promete algo concreto.",
  valor: "Quien lo lee se lleva algo útil, aplicable o una idea nueva; no es relleno ni autopromoción.",
  voz: "Suena a Freddy: voseo rioplatense, directo, práctico, experto sin soberbia, sin exageraciones ni frases de manual de marketing.",
  formato: "Es nativo de la red y del formato: largo, estructura, ritmo y reglas de esa red (por ejemplo, sin enlaces en el cuerpo en LinkedIn, 280 caracteres en un post de X).",
  veracidad: "Cada dato, cifra, nombre o fecha está respaldado por la investigación; nada inventado, nada exagerado. Sin citas textuales inventadas.",
  llamada: "Cierra con una invitación concreta y natural (comentar una experiencia, guardar, mandar a alguien, seguir); nada de pedir «me gusta».",
  originalidad: "Tiene un ángulo propio de Freddy (su experiencia de 30 años, su mirada de procesos y calidad); no es contenido genérico que podría publicar cualquiera.",
} as const;

export type Criterio = keyof typeof CRITERIOS;
export const NOMBRE_CRITERIO: Record<Criterio, string> = {
  gancho: "Gancho",
  valor: "Valor",
  voz: "Voz",
  formato: "Formato",
  veracidad: "Veracidad",
  llamada: "Llamada",
  originalidad: "Originalidad",
};

export interface Revision {
  ronda: number;
  puntajes: Record<Criterio, number>;
  promedio: number;
  aprobada: boolean;
  observaciones: string;
  cambios: string[];
  sinRespaldo: string[];
}

export const NOTA_MINIMA = 8;

// ─── Chequeo de datos ──────────────────────────────────────────────────────────
// Antes de la rúbrica, cada dato verificable se vuelve a buscar en Google por
// separado: así una cifra dudosa que vino en la investigación no pasa solo por
// estar "respaldada" por esa misma investigación.

export interface Chequeo {
  estado: "ok" | "matizar" | "no";
  dato: string;
  nota: string;
}

export async function verificarDatos(pieza: string): Promise<{ chequeos: Chequeo[]; fuentes: Fuente[] }> {
  const { texto, fuentes } = await investigarGemini(
    modeloRedes(),
    "Sos un verificador de datos (fact-checker) riguroso. Buscás en Google cada dato por separado y solo das por confirmado lo que una fuente concreta y confiable respalda (estudio, informe, organismo, comunicado o medio reconocido, con año). Un porcentaje redondo que circula sin estudio identificable no está confirmado.",
    [
      "Verificá cada dato verificable de esta pieza (cifras, porcentajes, montos, fechas, estudios, noticias, normas, nombres de empresas o personas). No verifiques opiniones ni la experiencia personal del autor.",
      "Respondé una línea por dato, exactamente con este formato y nada más:",
      "OK | <dato> | <fuente concreta: quién, qué estudio o informe, año>",
      "MATIZAR | <dato> | <qué dice realmente la fuente y cómo corregirlo>",
      "NO | <dato> | <por qué no se pudo confirmar>",
      "Si la pieza no tiene datos verificables, respondé solo: SIN DATOS",
      "",
      `PIEZA:\n${pieza}`,
    ].join("\n"),
  );
  const chequeos: Chequeo[] = [];
  for (const linea of texto.split("\n")) {
    const m = /^\s*[-*•]?\s*\**(OK|MATIZAR|NO)\**\s*\|\s*(.+?)\s*\|\s*(.+?)\s*$/i.exec(linea);
    if (m) chequeos.push({ estado: m[1].toLowerCase() as Chequeo["estado"], dato: m[2].slice(0, 300), nota: m[3].slice(0, 400) });
  }
  return { chequeos: chequeos.slice(0, 20), fuentes };
}

/** El chequeo como cambios para el especialista y como respaldo para HERMES. */
export function cambiosDelChequeo(c: Chequeo[]): string[] {
  return c
    .filter((x) => x.estado !== "ok")
    .map((x) => (x.estado === "no" ? `Quitá este dato: el chequeo no lo pudo confirmar (${x.nota}): ${x.dato}` : `Corregí este dato según el chequeo (${x.nota}): ${x.dato}`));
}

export function respaldoDelChequeo(c: Chequeo[]): string {
  if (!c.length) return "";
  return `CHEQUEO DE DATOS INDEPENDIENTE (búsquedas aparte, manda sobre la investigación):\n${c.map((x) => `- [${x.estado.toUpperCase()}] ${x.dato} — ${x.nota}`).join("\n")}`;
}

export function modeloRedes(): string {
  const m = leerConfig().geminiModel;
  return m && MODELOS_GEMINI.includes(m) ? m : GEMINI_POR_DEFECTO;
}

const SCHEMA = {
  type: "object",
  properties: {
    puntajes: {
      type: "object",
      properties: Object.fromEntries(Object.keys(CRITERIOS).map((k) => [k, { type: "integer", description: "De 1 a 10." }])),
      required: Object.keys(CRITERIOS),
    },
    observaciones: { type: "string", description: "Dos o tres frases: qué está bien y qué es lo más importante a mejorar." },
    cambios: { type: "array", items: { type: "string" }, description: "Cambios concretos y accionables, en orden de importancia (vacío si no hacen falta)." },
    sin_respaldo: { type: "array", items: { type: "string" }, description: "Datos, cifras o afirmaciones de la pieza que NO están en la investigación (vacío si no hay)." },
  },
  required: ["puntajes", "observaciones", "cambios", "sin_respaldo"],
};

/**
 * HERMES revisa una pieza. `contexto` dice qué es (red, formato) y `investigacion`
 * es lo único que vale como respaldo de los datos. `extra` son fallas que ya
 * detectó el código (largo, enlaces, hashtags) y que se suman a los cambios.
 */
export async function revisar(op: { contexto: string; reglas: string; pieza: string; investigacion: string; ronda: number; extra?: string[]; chequeo?: Chequeo[] }): Promise<Revision> {
  const system = [
    `Sos ${CM.nombre}, el community manager del equipo de redes de Freddy Brun. Reportás a ATHENA. Tu trabajo es que a Freddy le llegue solo lo excelente: sos exigente, concreto y justo. Un 10 es excepcional; un 8 ya es publicable; no regalás puntos.`,
    textoMarca(),
    "RÚBRICA (cada criterio de 1 a 10):",
    ...Object.entries(CRITERIOS).map(([k, v]) => `- ${k}: ${v}`),
    "Para veracidad, compará cada dato de la pieza con la investigación: lo que no esté ahí va a sin_respaldo. La experiencia general de Freddy (30 años en la industria, su trabajo en PYMIA y en Buenas Prácticas) no necesita respaldo; una cifra, una noticia, una empresa o una norma sí.",
    "Cuidado con las cifras «de internet»: un porcentaje redondo atribuido a una institución sin un estudio, informe o año identificable («según la ASQ, el 80%…») también va a sin_respaldo, aunque figure en la investigación, salvo que la investigación nombre el estudio concreto. Freddy firma con su nombre: mejor un dato menos que uno dudoso.",
  ].join("\n");
  const pregunta = [
    `QUÉ ES: ${op.contexto}`,
    `REGLAS DE LA RED Y DEL FORMATO:\n${op.reglas}`,
    `INVESTIGACIÓN (lo único que respalda datos):\n${op.investigacion || "(sin investigación: la pieza no debería traer datos externos)"}`,
    op.chequeo?.length ? respaldoDelChequeo(op.chequeo) : "",
    `PIEZA A REVISAR:\n${op.pieza}`,
  ].join("\n\n");
  const r = await jsonGemini<{ puntajes: Record<string, number>; observaciones: string; cambios: string[]; sin_respaldo: string[] }>(modeloRedes(), system, pregunta, SCHEMA);

  const puntajes = {} as Record<Criterio, number>;
  for (const k of Object.keys(CRITERIOS) as Criterio[]) {
    const v = Math.round(Number(r.puntajes?.[k]));
    puntajes[k] = Number.isFinite(v) ? Math.min(10, Math.max(1, v)) : 5;
  }
  const sinRespaldo = (r.sin_respaldo ?? []).filter((x) => typeof x === "string" && x.trim()).slice(0, 10);
  if (sinRespaldo.length) puntajes.veracidad = Math.min(puntajes.veracidad, 5);
  // Lo que el chequeo independiente no confirmó baja la veracidad, diga lo que diga el modelo.
  const delChequeo = cambiosDelChequeo(op.chequeo ?? []);
  if (op.chequeo?.some((x) => x.estado === "no")) puntajes.veracidad = Math.min(puntajes.veracidad, 5);
  else if (delChequeo.length) puntajes.veracidad = Math.min(puntajes.veracidad, 7);
  const extra = [...delChequeo, ...(op.extra ?? [])];
  if (extra.length) puntajes.formato = Math.min(puntajes.formato, 6);
  const valores = Object.values(puntajes);
  const promedio = Math.round((valores.reduce((a, b) => a + b, 0) / valores.length) * 10) / 10;
  const aprobada = promedio >= NOTA_MINIMA && Math.min(...valores) >= 7 && puntajes.veracidad >= 8;
  const cambios = [...extra, ...sinRespaldo.map((x) => `Quitá o respaldá este dato, que no está en la investigación: ${x}`), ...(r.cambios ?? [])]
    .filter((x) => typeof x === "string" && x.trim())
    .slice(0, 12);
  return { ronda: op.ronda, puntajes, promedio, aprobada, observaciones: (r.observaciones ?? "").trim(), cambios, sinRespaldo };
}
