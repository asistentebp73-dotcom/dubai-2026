import fs from "fs";
import path from "path";
import crypto from "crypto";
import { revisar, verificarDatos, type Chequeo, type Revision } from "@/lib/calidad";
import { GEMINI_POR_DEFECTO, leerConfig, MODELOS_GEMINI } from "@/lib/config";
import { investigarGemini, jsonGemini, type Fuente } from "@/lib/gemini";
import { sumarUso, topeAlcanzado } from "@/lib/uso";
import { generarImagen } from "@/lib/vertex";

/**
 * El escritorio de newsletters de ATHENA: los newsletters del dueño en LinkedIn,
 * su calendario y las ediciones que ATHENA investiga (con búsquedas de Google)
 * y redacta con la voz de cada uno.
 *
 * Los perfiles (voz, estructura, firma) viven en .data/newsletters-perfiles.json,
 * fuera de git: son la receta editorial del dueño. Las ediciones, en
 * .data/newsletters.json. LinkedIn no deja publicar artículos de newsletter por
 * API: el dueño copia la edición y la pega en el editor de LinkedIn.
 */

export interface Perfil {
  id: string;
  nombre: string;
  url: string;
  /** Día de publicación: 0 = domingo … 6 = sábado. */
  dia: number;
  descripcion: string;
  ultima: { fecha: string; titulo: string; semana?: number };
  recientes: string[];
  /** Qué buscar en Google para cada edición. */
  busqueda: string;
  /** Voz y estructura. */
  guia: string;
  /** Texto fijo que va al final de cada edición (firma, pie). */
  cierre: string;
  /** Base de estilo para la portada. */
  imagen: string;
}

export interface Edicion {
  id: string;
  newsletter: string;
  creada: string;
  /** Fecha prevista de publicación (AAAA-MM-DD). */
  paraFecha: string;
  tema?: string;
  titulo: string;
  subtitulo: string;
  cuerpo: string;
  imagenPrompt: string;
  imagen?: string;
  fuentes: Fuente[];
  busquedas: string[];
  /** Las revisiones de HERMES (la última es la vigente). */
  revisiones?: Revision[];
  /** El último chequeo de datos independiente. */
  chequeo?: Chequeo[];
  estado: "borrador" | "publicada";
  publicadaEl?: string;
  url?: string;
}

const DIR = path.join(process.cwd(), ".data");
const PERFILES = path.join(DIR, "newsletters-perfiles.json");
const EDICIONES = path.join(DIR, "newsletters.json");

export function perfiles(): Perfil[] {
  try {
    const p = JSON.parse(fs.readFileSync(PERFILES, "utf8")) as Perfil[];
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
}

export function guardarPerfil(id: string, cambios: { dia?: number }) {
  const todos = perfiles();
  const p = todos.find((x) => x.id === id);
  if (!p) throw new Error("No existe ese newsletter.");
  if (typeof cambios.dia === "number" && Number.isInteger(cambios.dia) && cambios.dia >= 0 && cambios.dia <= 6) p.dia = cambios.dia;
  fs.writeFileSync(PERFILES, JSON.stringify(todos, null, 2), { encoding: "utf8", mode: 0o600 });
}

export function ediciones(): Edicion[] {
  try {
    const e = JSON.parse(fs.readFileSync(EDICIONES, "utf8")) as { ediciones?: Edicion[] };
    return e.ediciones ?? [];
  } catch {
    return [];
  }
}

function escribirEdiciones(e: Edicion[]) {
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(EDICIONES, JSON.stringify({ ediciones: e }, null, 2), { encoding: "utf8", mode: 0o600 });
}

// ─── Fechas (locales, AAAA-MM-DD) ──────────────────────────────────────────────
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function fechaDe(s: string): Date {
  const [a, m, d] = s.split("-").map(Number);
  return new Date(a, m - 1, d);
}
function masDias(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
function larga(d: Date): string {
  return `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
}
/** Semana ISO 8601. */
function semanaIso(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dia = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dia);
  const inicio = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - inicio.getTime()) / 86_400_000 + 1) / 7);
}

export interface Calendario {
  ultimaFecha: string;
  ultimaTitulo: string;
  diasSin: number;
  proxima: string;
  /** Cuántas ediciones se saltearon desde la última publicada. */
  atrasadas: number;
}

export function calendario(p: Perfil, eds: Edicion[]): Calendario {
  let ultimaFecha = p.ultima.fecha;
  let ultimaTitulo = p.ultima.titulo;
  for (const e of eds) {
    if (e.newsletter === p.id && e.estado === "publicada" && e.publicadaEl && e.publicadaEl > ultimaFecha) {
      ultimaFecha = e.publicadaEl;
      ultimaTitulo = e.titulo;
    }
  }
  const hoy = fechaDe(iso(new Date()));
  const diasSin = Math.max(0, Math.round((hoy.getTime() - fechaDe(ultimaFecha).getTime()) / 86_400_000));
  const proxima = masDias(hoy, (p.dia - hoy.getDay() + 7) % 7);
  return { ultimaFecha, ultimaTitulo, diasSin, proxima: iso(proxima), atrasadas: Math.max(0, Math.floor(diasSin / 7) - 1) };
}

// ─── Redactar ──────────────────────────────────────────────────────────────────
function modelo(): string {
  const m = leerConfig().geminiModel;
  return m && MODELOS_GEMINI.includes(m) ? m : GEMINI_POR_DEFECTO;
}

/** Separa la respuesta en título, subtítulo, prompt de portada y cuerpo. */
function separar(texto: string) {
  const limpio = texto.replace(/^\s*```(?:markdown)?\s*/i, "").replace(/```\s*$/, "");
  const lineas = limpio.split("\n");
  const corte = lineas.findIndex((l) => l.trim() === "---");
  const cabeza = corte >= 0 ? lineas.slice(0, corte) : lineas.slice(0, 3);
  const cuerpo = (corte >= 0 ? lineas.slice(corte + 1) : lineas.slice(3)).join("\n").trim();
  const campo = (k: string) => {
    const l = cabeza.find((x) => x.replace(/\*/g, "").trim().toUpperCase().startsWith(k + ":"));
    return l ? l.replace(/\*/g, "").trim().slice(k.length + 1).trim() : "";
  };
  return { titulo: campo("TITULO") || campo("TÍTULO"), subtitulo: campo("SUBTITULO") || campo("SUBTÍTULO"), imagen: campo("IMAGEN"), cuerpo };
}

export async function redactar(id: string, tema?: string): Promise<Edicion> {
  const p = perfiles().find((x) => x.id === id);
  if (!p) throw new Error("No existe ese newsletter.");
  const eds = ediciones();
  const cal = calendario(p, eds);
  const hoy = new Date();
  const para = fechaDe(cal.proxima);
  const desde = masDias(fechaDe(iso(hoy)), -7);
  const yaUsados = [...p.recientes, ...eds.filter((e) => e.newsletter === p.id).map((e) => e.titulo)];

  const system = [
    `Sos SOLÓN, el especialista en LinkedIn del equipo de redes de Freddy Brun (trabajás home office; HERMES, el community manager, revisa todo lo que hacés y el equipo reporta a ATHENA). Redactás ediciones del newsletter «${p.nombre}», que Freddy publica en LinkedIn, con su voz, listas para pegar en el editor de artículos de LinkedIn.`,
    `Descripción del newsletter: ${p.descripcion}`,
    "",
    "REGLAS DE VERACIDAD (las más importantes):",
    "- Antes de escribir, buscá en Google. Todo dato, cifra, nombre, empresa o fecha tiene que salir de lo que encontraste ahora. No completes con memoria ni inventes nada.",
    "- Citá cada noticia con el medio y la fecha entre paréntesis, por ejemplo (Reuters, 03/12).",
    "- Preferí fuentes primarias (comunicados oficiales, organismos, papers, la empresa misma) y medios reconocidos (agencias como Reuters, AP o EFE; diarios nacionales grandes; medios especializados serios). Un blog o un sitio menor nunca alcanza como única fuente de una noticia.",
    "- Si algo no se puede verificar, no lo pongas. Si una sección se queda sin noticia, decilo con naturalidad en vez de rellenar.",
    "- No inventes citas textuales ni testimonios de personas reales.",
    "",
    "GUÍA DEL NEWSLETTER:",
    p.guia,
    "",
    "FORMATO DE SALIDA (exacto, sin nada antes ni después):",
    "TITULO: el título de la edición",
    "SUBTITULO: una línea, o vacío si este newsletter no usa subtítulo",
    `IMAGEN: un prompt en inglés para la portada (16:9), sin texto ni letras en la imagen. Estilo base: ${p.imagen}. Agregale un sujeto que represente el tema de la edición.`,
    "---",
    "el cuerpo en markdown simple: ## para encabezados, **negrita**, listas con - o 1., citas con >. Sin tablas, sin HTML y sin repetir el título.",
  ].join("\n");

  const pregunta = [
    `Hoy es ${larga(hoy)}. La edición sale el ${larga(para)}.`,
    `Ventana de noticias: del ${desde.getDate()} de ${MESES[desde.getMonth()]} al ${hoy.getDate()} de ${MESES[hoy.getMonth()]} de ${hoy.getFullYear()}.`,
    p.id === "dosis-semanal" ? `El subtítulo es «Semana ${semanaIso(desde)} · ${desde.getDate()} de ${MESES[desde.getMonth()]} al ${hoy.getDate()} de ${MESES[hoy.getMonth()]} de ${hoy.getFullYear()}».` : "",
    `Qué investigar: ${p.busqueda}`,
    tema ? `Freddy pide este tema o enfoque para la edición: ${tema}` : "",
    `Títulos ya publicados (no repitas ni el tema ni la forma): ${yaUsados.map((t) => `«${t}»`).join("; ")}.`,
    "Escribí la edición completa ahora.",
  ]
    .filter(Boolean)
    .join("\n");

  const tope = topeAlcanzado("mensajes");
  if (tope) throw new Error(tope);
  const { texto, fuentes, busquedas } = await investigarGemini(modelo(), system, pregunta);
  sumarUso("mensajes");
  let s = separar(texto);
  if (!s.cuerpo || !s.titulo) throw new Error("SOLÓN no terminó la edición. Probá de nuevo.");

  // HERMES la revisa; si no llega a la nota, SOLÓN la corrige una vez (sin
  // buscar de nuevo: los datos tienen que seguir siendo los que encontró).
  const reglas = `${p.guia}\n\nEs un artículo de newsletter de LinkedIn (no un post): el largo y la estructura los fija la guía.`;
  const comoTexto = (x: typeof s) => `TÍTULO: ${x.titulo}\nSUBTÍTULO: ${x.subtitulo}\n\n${x.cuerpo}`;
  const revisiones: Revision[] = [];
  // La edición se investiga y se escribe en un solo paso: no hay investigación
  // aparte, así que la veracidad se juzga por la disciplina de citar.
  const respaldo = `La edición se escribió buscando en Google en el momento (páginas consultadas: ${fuentes.map((f) => f.titulo).join(", ") || "ninguna registrada"}). No tenés la investigación aparte: para veracidad, poné en sin_respaldo todo dato, cifra o noticia que no cite medio y fecha, y todo lo que suene exagerado o improbable.`;
  // Chequeo de datos independiente antes de cada revisión.
  let chequeo: Chequeo[] = [];
  const chequear = async () => {
    if (topeAlcanzado("mensajes")) return [];
    try {
      const c = (await verificarDatos(comoTexto(s))).chequeos;
      sumarUso("mensajes");
      return c;
    } catch {
      return [];
    }
  };
  chequeo = await chequear();
  if (!topeAlcanzado("mensajes")) {
    const rev = await revisar({ contexto: `Edición del newsletter «${p.nombre}» de LinkedIn, hecha por SOLÓN.`, reglas, pieza: comoTexto(s), investigacion: respaldo, ronda: 1, chequeo });
    sumarUso("mensajes");
    revisiones.push(rev);
    if (!rev.aprobada && rev.cambios.length && !topeAlcanzado("mensajes")) {
      const r2 = await jsonGemini<{ titulo: string; subtitulo: string; cuerpo: string }>(
        modelo(),
        system.split("FORMATO DE SALIDA")[0],
        `${pregunta}\n\nTU VERSIÓN ANTERIOR:\n${comoTexto(s)}\n\nHERMES la revisó (promedio ${rev.promedio}/10). Observaciones: ${rev.observaciones}\nCambios que pide:\n${rev.cambios.map((c) => `- ${c}`).join("\n")}\n\nReescribila completa aplicando los cambios. No agregues datos nuevos: usá solo los de tu versión anterior (y sacá los que HERMES marcó sin respaldo). El cuerpo en markdown simple, sin repetir el título.`,
        { type: "object", properties: { titulo: { type: "string" }, subtitulo: { type: "string" }, cuerpo: { type: "string" } }, required: ["titulo", "subtitulo", "cuerpo"] },
      );
      sumarUso("mensajes");
      if (r2.cuerpo?.trim() && r2.titulo?.trim()) {
        const anterior = s.cuerpo;
        s = { ...s, titulo: r2.titulo.trim(), subtitulo: (r2.subtitulo ?? "").trim(), cuerpo: r2.cuerpo.trim() };
        chequeo = await chequear();
        if (!topeAlcanzado("mensajes")) {
          const respaldo2 = `${respaldo}\n\nLa versión anterior (la que salió de las búsquedas) decía:\n${anterior}\n\nLos datos de la versión corregida tienen que estar en la anterior.`;
          revisiones.push(await revisar({ contexto: `Edición corregida del newsletter «${p.nombre}».`, reglas, pieza: comoTexto(s), investigacion: respaldo2, ronda: 2, chequeo }));
          sumarUso("mensajes");
        }
      }
    }
  }

  const ed: Edicion = {
    id: crypto.randomUUID().slice(0, 8),
    newsletter: p.id,
    creada: new Date().toISOString(),
    paraFecha: cal.proxima,
    ...(tema ? { tema } : {}),
    titulo: s.titulo,
    subtitulo: s.subtitulo,
    cuerpo: p.cierre ? `${s.cuerpo}\n\n* * *\n\n${p.cierre}` : s.cuerpo,
    imagenPrompt: s.imagen || p.imagen,
    fuentes,
    busquedas,
    revisiones,
    chequeo,
    estado: "borrador",
  };
  escribirEdiciones([ed, ...ediciones()]);
  return ed;
}

export function actualizar(id: string, cambios: Partial<Pick<Edicion, "titulo" | "subtitulo" | "cuerpo" | "estado" | "url" | "publicadaEl">>): Edicion {
  const todas = ediciones();
  const e = todas.find((x) => x.id === id);
  if (!e) throw new Error("No existe esa edición.");
  for (const k of ["titulo", "subtitulo", "cuerpo", "url"] as const) {
    if (typeof cambios[k] === "string") e[k] = cambios[k].slice(0, 60_000);
  }
  if (cambios.estado === "publicada") {
    e.estado = "publicada";
    e.publicadaEl = typeof cambios.publicadaEl === "string" && /^\d{4}-\d{2}-\d{2}$/.test(cambios.publicadaEl) ? cambios.publicadaEl : iso(new Date());
  } else if (cambios.estado === "borrador") {
    e.estado = "borrador";
    delete e.publicadaEl;
  }
  escribirEdiciones(todas);
  return e;
}

export function borrar(id: string) {
  escribirEdiciones(ediciones().filter((x) => x.id !== id));
}

export async function portada(id: string): Promise<Edicion> {
  const e = ediciones().find((x) => x.id === id);
  if (!e) throw new Error("No existe esa edición.");
  const nombre = await generarImagen(`${e.imagenPrompt}. Photographic, premium editorial quality. No text, no letters, no logos.`, "16:9");
  // Releer: mientras se generaba pudo cambiar otra edición.
  const todas = ediciones();
  const x = todas.find((y) => y.id === id);
  if (!x) throw new Error("La edición se borró mientras se creaba la portada.");
  x.imagen = nombre;
  escribirEdiciones(todas);
  return x;
}
