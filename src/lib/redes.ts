import fs from "fs";
import path from "path";
import crypto from "crypto";
import { modeloRedes, revisar, verificarDatos, type Chequeo, type Revision } from "@/lib/calidad";
import { investigarGemini, jsonGemini, type Fuente } from "@/lib/gemini";
import { leerMarca, textoMarca } from "@/lib/marca";
import { calendario, ediciones, perfiles } from "@/lib/newsletters";
import { CM, especialistaDe, REDES, redDe, type Formato, type Red, type RedId } from "@/lib/redes-equipo";
import { sumarUso, topeAlcanzado } from "@/lib/uso";
import { generarImagen, generarVideo } from "@/lib/vertex";

/**
 * La producción del equipo de redes (home office): cada publicación la
 * investiga y la redacta el especialista de su red, la revisa HERMES con la
 * rúbrica de calidad y, si no llega a la nota, el especialista la corrige
 * (hasta dos veces). Al dueño le llega lista para aprobar y publicar.
 *
 * También: el plan semanal de HERMES, el informe para ATHENA y las métricas
 * que carga el dueño. Todo en .data/redes.json.
 */

export interface Diapositiva {
  titulo: string;
  texto: string;
}
export interface Escena {
  tiempo: string;
  visual: string;
  voz: string;
  pantalla: string;
}

export type EstadoPieza = "revision" | "lista" | "aprobada" | "publicada" | "descartada";

export interface Pieza {
  id: string;
  red: RedId;
  formato: string;
  marca: string;
  tema: string;
  pedidoPor: string;
  creada: string;
  paraFecha?: string;
  gancho: string;
  texto: string;
  diapositivas: Diapositiva[];
  guion: Escena[];
  hashtags: string[];
  tituloVideo: string;
  imagenPrompt: string;
  imagen?: string;
  video?: string;
  investigacion: string;
  fuentes: Fuente[];
  revisiones: Revision[];
  /** El último chequeo de datos independiente. */
  chequeo?: Chequeo[];
  estado: EstadoPieza;
  publicadaEl?: string;
  url?: string;
}

export interface IdeaPlan {
  id: string;
  fecha: string;
  red: RedId;
  formato: string;
  marca: string;
  tema: string;
  porQue: string;
  pieza?: string;
}

export interface Plan {
  creado: string;
  desde: string;
  hasta: string;
  enfoque: string;
  ideas: IdeaPlan[];
}

export interface Metrica {
  fecha: string;
  red: RedId;
  seguidores: number;
  alcance?: number;
  interacciones?: number;
}

export interface Informe {
  id: string;
  creado: string;
  hermes: string;
  athena: string;
}

interface Datos {
  piezas: Pieza[];
  plan: Plan | null;
  metricas: Metrica[];
  informes: Informe[];
}

const FILE = path.join(process.cwd(), ".data", "redes.json");

export function datos(): Datos {
  try {
    const d = JSON.parse(fs.readFileSync(FILE, "utf8")) as Partial<Datos>;
    return { piezas: d.piezas ?? [], plan: d.plan ?? null, metricas: d.metricas ?? [], informes: d.informes ?? [] };
  } catch {
    return { piezas: [], plan: null, metricas: [], informes: [] };
  }
}

/** Lee, aplica el cambio y escribe sin pausas en el medio (así dos pedidos no se pisan). */
function cambiar(f: (d: Datos) => void) {
  const d = datos();
  f(d);
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(d, null, 2), { encoding: "utf8", mode: 0o600 });
}

const hoyIso = () => new Date().toISOString().slice(0, 10);

/** Cada llamada al cerebro cuenta un mensaje del tope diario (una pieza usa de 4 a 10). */
function asegurarCupo() {
  const tope = topeAlcanzado("mensajes");
  if (tope) throw new Error(tope);
}

function gastar() {
  sumarUso("mensajes");
}

// ─── Producción de una pieza ───────────────────────────────────────────────────

function formatoDe(red: Red, id?: string): Formato {
  return red.formatos.find((f) => f.id === id) ?? red.formatos[0];
}

function sistemaEspecialista(red: Red): string {
  const e = especialistaDe(red.id);
  return [
    `Sos ${e.nombre}, ${e.cargo} del equipo de redes de Freddy Brun. Trabajás home office. Tu jefe directo es ${CM.nombre}, el community manager, que revisa todo lo que hacés con una rúbrica exigente; el equipo reporta a ATHENA, la directora de marketing.`,
    `TU OFICIO EN ${red.nombre.toUpperCase()}:\n${red.oficio}`,
    textoMarca(),
    "CÓMO ESCRIBÍS: la publicación sale de la cuenta de Freddy, así que escribís como él, en primera persona y con su voz. Cada dato externo (cifra, noticia, empresa, norma) sale de la investigación; si no está ahí, no lo usás. Nunca inventes testimonios, clientes, resultados ni citas. Nunca menciones datos de clientes ni de empleadores de Freddy.",
  ].join("\n\n");
}

const SCHEMA_PIEZA = {
  type: "object",
  properties: {
    tema: { type: "string", description: "El tema en una frase." },
    marca: { type: "string", enum: ["pymia", "bp", "ambas"], description: "A qué marca empuja la pieza." },
    gancho: { type: "string", description: "La frase que frena el scroll (primera línea, primera diapositiva o primeros segundos)." },
    texto: { type: "string", description: "El texto completo para publicar (post o caption), con saltos de línea. En un hilo de X, el primer post." },
    diapositivas: {
      type: "array",
      description: "Solo carruseles e hilos (en hilos, cada una es un post): título corto y texto de cada diapositiva. Vacío en otros formatos.",
      items: { type: "object", properties: { titulo: { type: "string" }, texto: { type: "string" } }, required: ["titulo", "texto"] },
    },
    guion: {
      type: "array",
      description: "Solo videos: escenas en orden. Vacío en otros formatos.",
      items: {
        type: "object",
        properties: {
          tiempo: { type: "string", description: "Por ejemplo 0–3 s." },
          visual: { type: "string", description: "Qué se ve (plano, acción); se graba con celular." },
          voz: { type: "string", description: "Lo que dice Freddy a cámara o en off." },
          pantalla: { type: "string", description: "Texto en pantalla (corto)." },
        },
        required: ["tiempo", "visual", "voz", "pantalla"],
      },
    },
    hashtags: { type: "array", items: { type: "string" }, description: "Sin el #; la cantidad que indique tu oficio." },
    titulo_video: { type: "string", description: "Solo YouTube: el título (máx. 60 caracteres). Vacío en otras redes." },
    imagen_prompt: {
      type: "string",
      description: "Prompt en inglés para la imagen o la portada: fotografía realista y editorial, una idea visual clara, espacio vacío para el texto, sin texto, letras ni logos.",
    },
  },
  required: ["tema", "marca", "gancho", "texto", "diapositivas", "guion", "hashtags", "titulo_video", "imagen_prompt"],
};

interface Borrador {
  tema: string;
  marca: string;
  gancho: string;
  texto: string;
  diapositivas: Diapositiva[];
  guion: Escena[];
  hashtags: string[];
  titulo_video: string;
  imagen_prompt: string;
}

/** La pieza en texto, para que la revise HERMES. */
function comoTexto(b: Borrador, f: Formato): string {
  const partes = [`GANCHO: ${b.gancho}`, `TEXTO:\n${b.texto}`];
  if (b.diapositivas?.length) partes.push(`DIAPOSITIVAS:\n${b.diapositivas.map((d, i) => `${i + 1}. ${d.titulo} — ${d.texto}`).join("\n")}`);
  if (b.guion?.length) partes.push(`GUION:\n${b.guion.map((e) => `[${e.tiempo}] Visual: ${e.visual} | Voz: ${e.voz} | Pantalla: ${e.pantalla}`).join("\n")}`);
  if (b.titulo_video) partes.push(`TÍTULO DEL VIDEO: ${b.titulo_video}`);
  partes.push(`HASHTAGS: ${(b.hashtags ?? []).map((h) => `#${h.replace(/^#/, "")}`).join(" ")}`);
  partes.push(`FORMATO: ${f.nombre}`);
  return partes.join("\n\n");
}

const MAX_HASHTAGS: Record<RedId, number> = { linkedin: 3, instagram: 5, tiktok: 5, youtube: 5, facebook: 3, x: 1 };

/** Lo que se puede medir sin opinar: largo, enlaces, hashtags, diapositivas, guion. */
function chequeos(b: Borrador, red: Red, f: Formato): string[] {
  const fallas: string[] = [];
  const tags = (b.hashtags ?? []).length;
  if (tags > MAX_HASHTAGS[red.id]) fallas.push(`Dejá como mucho ${MAX_HASHTAGS[red.id]} hashtags (hay ${tags}).`);
  if ((red.id === "linkedin" || red.id === "facebook") && /https?:\/\/|www\./i.test(b.texto)) fallas.push("Sacá el enlace del cuerpo: va en el primer comentario.");
  if (red.id === "x") {
    if (b.texto.length > 280) fallas.push(`El post de X tiene ${b.texto.length} caracteres: tiene que tener 280 o menos.`);
    for (const [i, d] of (b.diapositivas ?? []).entries()) if (d.texto.length > 280) fallas.push(`El post ${i + 2} del hilo pasa los 280 caracteres.`);
  }
  if (f.diapositivas && (b.diapositivas ?? []).length < 4) fallas.push("Un carrusel o hilo necesita al menos 4 diapositivas o posts.");
  if (f.video && (b.guion ?? []).length < 3) fallas.push("Falta el guion del video, escena por escena.");
  if (red.id === "youtube" && b.titulo_video.length > 70) fallas.push("El título del video pasa los 60 caracteres.");
  return fallas;
}

export interface Pedido {
  red: RedId;
  formato?: string;
  tema?: string;
  marca?: string;
  pedidoPor: string;
  paraFecha?: string;
  idea?: string;
}

/** Produce una pieza completa (investigación, redacción, revisión y correcciones). */
export async function producir(p: Pedido, avisar: (t: string) => void = () => {}): Promise<Pieza> {
  const red = redDe(p.red);
  if (!red) throw new Error("Esa red no existe.");
  const f = formatoDe(red, p.formato);
  const e = especialistaDe(red.id);
  const modelo = modeloRedes();
  asegurarCupo();
  const cuenta = leerMarca()?.cuentas?.[red.id];
  const marcaPedida = p.marca && p.marca !== "auto" ? `Empujá a la marca: ${p.marca === "bp" ? "Buenas Prácticas" : p.marca === "pymia" ? "PYMIA.LAT" : "las dos (el puente)"}.` : "Elegí la marca que mejor sirva al tema.";

  // 1. Investigación con búsquedas de Google.
  avisar(`🔎 ${e.nombre} investiga…`);
  const inv = await investigarGemini(
    modelo,
    sistemaEspecialista(red),
    [
      `Hoy es ${new Date().toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}.`,
      `Vas a preparar un ${f.nombre} para ${red.nombre}. ${p.tema ? `Tema pedido: ${p.tema}.` : "Elegí el tema con más potencial de esta semana dentro de los pilares de Freddy."} ${marcaPedida}`,
      cuenta?.nota ? `Sobre la cuenta de Freddy en ${red.nombre}: ${cuenta.nota}` : "",
      "Buscá en Google y devolvé una investigación breve, en texto: (1) el tema y el ángulo elegidos, (2) de 4 a 8 datos verificados de los últimos meses, cada uno con medio y fecha, (3) qué está funcionando hoy en esta red para este tipo de contenido y este público. No redactes la publicación todavía.",
      "Preferí fuentes primarias (estudios, organismos, comunicados oficiales) y medios reconocidos; un blog o un sitio menor nunca alcanza como única fuente. Si dos fuentes dan cifras distintas, anotá las dos o usá la más conservadora.",
    ]
      .filter(Boolean)
      .join("\n"),
  );
  gastar();

  // 2. Redacción.
  avisar(`✍ ${e.nombre} escribe…`);
  const pedidoBase = [
    `Escribí un ${f.nombre} para ${red.nombre}${f.video ? " (con guion escena por escena)" : ""}${f.diapositivas ? " (con sus diapositivas o posts)" : ""}.`,
    p.tema ? `Tema pedido: ${p.tema}.` : "",
    marcaPedida,
    `INVESTIGACIÓN (la única fuente de datos externos):\n${inv.texto}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  let borrador = await jsonGemini<Borrador>(modelo, sistemaEspecialista(red), pedidoBase, SCHEMA_PIEZA);
  gastar();

  // 3. Chequeo de datos, revisión de HERMES y hasta dos correcciones.
  const revisiones: Revision[] = [];
  let chequeo: Chequeo[] = [];
  for (let ronda = 1; ronda <= 3; ronda++) {
    if (topeAlcanzado("mensajes")) break;
    avisar(`🔬 Chequeo de datos (ronda ${ronda})…`);
    try {
      chequeo = (await verificarDatos(comoTexto(borrador, f))).chequeos;
      gastar();
    } catch {
      chequeo = [];
    }
    const dudosos = chequeo.filter((c) => c.estado !== "ok").length;
    if (chequeo.length) avisar(`🔬 ${chequeo.length - dudosos} de ${chequeo.length} datos confirmados${dudosos ? `, ${dudosos} para corregir` : ""}.`);
    if (topeAlcanzado("mensajes")) break;
    avisar(`🧐 ${CM.nombre} revisa (ronda ${ronda})…`);
    const rev = await revisar({
      contexto: `${f.nombre} para ${red.nombre}, hecho por ${e.nombre}.`,
      reglas: red.oficio,
      pieza: comoTexto(borrador, f),
      investigacion: inv.texto,
      ronda,
      extra: chequeos(borrador, red, f),
      chequeo,
    });
    gastar();
    revisiones.push(rev);
    if (rev.aprobada || ronda === 3 || topeAlcanzado("mensajes")) break;
    avisar(`🔁 ${e.nombre} corrige lo que pidió ${CM.nombre}…`);
    borrador = await jsonGemini<Borrador>(
      modelo,
      sistemaEspecialista(red),
      `${pedidoBase}\n\nTU VERSIÓN ANTERIOR:\n${comoTexto(borrador, f)}\n\n${CM.nombre} la revisó (promedio ${rev.promedio}/10). Observaciones: ${rev.observaciones}\nCambios que pide:\n${rev.cambios.map((c) => `- ${c}`).join("\n")}\n\nReescribí la pieza completa aplicando todos los cambios, sin perder lo que estaba bien. No agregues cifras, estudios, normas ni noticias que no estaban en tu versión anterior: si quitás un dato, reemplazalo por la experiencia de Freddy o por una idea práctica, no por otro dato.`,
      SCHEMA_PIEZA,
    );
    gastar();
  }

  const ultima = revisiones.at(-1);
  const pieza: Pieza = {
    id: crypto.randomUUID().slice(0, 8),
    red: red.id,
    formato: f.id,
    marca: ["pymia", "bp", "ambas"].includes(borrador.marca) ? borrador.marca : "pymia",
    tema: borrador.tema || p.tema || "",
    pedidoPor: p.pedidoPor,
    creada: new Date().toISOString(),
    ...(p.paraFecha ? { paraFecha: p.paraFecha } : {}),
    gancho: borrador.gancho ?? "",
    texto: borrador.texto ?? "",
    // Los títulos a veces vienen numerados («1. …»): la lista ya numera.
    diapositivas: f.diapositivas ? (borrador.diapositivas ?? []).map((d) => ({ titulo: (d.titulo ?? "").replace(/^\s*\d+\s*[.)\-–—:]\s*/, ""), texto: d.texto ?? "" })) : [],
    guion: f.video ? (borrador.guion ?? []) : [],
    hashtags: (borrador.hashtags ?? []).map((h) => h.replace(/^#/, "").replace(/\s+/g, "")).filter(Boolean),
    tituloVideo: red.id === "youtube" ? (borrador.titulo_video ?? "") : "",
    imagenPrompt: borrador.imagen_prompt ?? "",
    investigacion: inv.texto,
    fuentes: inv.fuentes,
    revisiones,
    chequeo,
    estado: ultima?.aprobada ? "lista" : "revision",
  };
  cambiar((d) => {
    d.piezas.unshift(pieza);
    if (p.idea && d.plan) {
      const idea = d.plan.ideas.find((x) => x.id === p.idea);
      if (idea) idea.pieza = pieza.id;
    }
  });
  return pieza;
}

export function actualizarPieza(id: string, c: Partial<Pick<Pieza, "texto" | "gancho" | "estado" | "url" | "paraFecha" | "tituloVideo">> & { hashtags?: string[]; diapositivas?: Diapositiva[] }): Pieza {
  let fuera: Pieza | undefined;
  cambiar((d) => {
    const p = d.piezas.find((x) => x.id === id);
    if (!p) throw new Error("No existe esa publicación.");
    for (const k of ["texto", "gancho", "url", "paraFecha", "tituloVideo"] as const) if (typeof c[k] === "string") p[k] = c[k].slice(0, 20_000);
    if (Array.isArray(c.hashtags)) p.hashtags = c.hashtags.filter((h) => typeof h === "string").map((h) => h.replace(/^#/, "").trim()).filter(Boolean).slice(0, 10);
    if (Array.isArray(c.diapositivas)) p.diapositivas = c.diapositivas.filter((x) => x && typeof x.titulo === "string" && typeof x.texto === "string").slice(0, 20);
    if (c.estado && ["revision", "lista", "aprobada", "publicada", "descartada"].includes(c.estado)) {
      p.estado = c.estado;
      if (c.estado === "publicada") p.publicadaEl = hoyIso();
      else delete p.publicadaEl;
    }
    fuera = p;
  });
  return fuera!;
}

export function borrarPieza(id: string) {
  cambiar((d) => {
    d.piezas = d.piezas.filter((x) => x.id !== id);
    if (d.plan) for (const i of d.plan.ideas) if (i.pieza === id) delete i.pieza;
  });
}

export async function medioDePieza(id: string, tipo: "imagen" | "video"): Promise<Pieza> {
  const p = datos().piezas.find((x) => x.id === id);
  if (!p) throw new Error("No existe esa publicación.");
  const f = formatoDe(redDe(p.red)!, p.formato);
  const uso = tipo === "video" ? "videos" : "imagenes";
  const tope = topeAlcanzado(uso);
  if (tope) throw new Error(tope);
  const prompt = `${p.imagenPrompt}. Photorealistic, premium editorial quality, natural light. No text, no letters, no logos.`;
  const nombre =
    tipo === "video"
      ? await generarVideo(`${p.imagenPrompt}. Slow cinematic camera move, realistic, natural light, no text.`, f.aspecto === "16:9" ? "16:9" : "9:16", 6)
      : await generarImagen(prompt, f.aspecto);
  sumarUso(uso);
  let fuera: Pieza | undefined;
  cambiar((d) => {
    const x = d.piezas.find((y) => y.id === id);
    if (!x) throw new Error("La publicación se borró mientras se creaba.");
    if (tipo === "video") x.video = nombre;
    else x.imagen = nombre;
    fuera = x;
  });
  return fuera!;
}

// ─── Plan semanal (HERMES) ─────────────────────────────────────────────────────

/** Publicaciones por semana en cada red: alcanza para crecer sin bajar la calidad. */
export const RITMO: Record<RedId, number> = { linkedin: 3, instagram: 3, tiktok: 3, youtube: 2, facebook: 2, x: 3 };

const SCHEMA_PLAN = {
  type: "object",
  properties: {
    enfoque: { type: "string", description: "El enfoque de la semana en dos o tres frases: qué historia cuenta el conjunto y por qué." },
    ideas: {
      type: "array",
      items: {
        type: "object",
        properties: {
          fecha: { type: "string", description: "AAAA-MM-DD, dentro de la semana." },
          red: { type: "string", enum: REDES.map((r) => r.id) },
          formato: { type: "string", description: "Id del formato de esa red." },
          marca: { type: "string", enum: ["pymia", "bp", "ambas"] },
          tema: { type: "string", description: "Tema y ángulo concreto, en una frase." },
          por_que: { type: "string", description: "Por qué esta pieza, en esta red, esta semana." },
        },
        required: ["fecha", "red", "formato", "marca", "tema", "por_que"],
      },
    },
  },
  required: ["enfoque", "ideas"],
};

export async function planSemanal(): Promise<Plan> {
  asegurarCupo();
  const d = datos();
  const desde = new Date();
  const hasta = new Date(desde);
  hasta.setDate(hasta.getDate() + 6);
  const iso = (x: Date) => x.toISOString().slice(0, 10);
  const eds = ediciones();
  const newsletters = perfiles()
    .map((p) => {
      const c = calendario(p, eds);
      return `- ${p.nombre}: próxima el ${c.proxima}; última publicada ${c.ultimaFecha} (${c.diasSin} días).`;
    })
    .join("\n");
  const recientes = d.piezas.slice(0, 30).map((p) => `- [${p.red}] ${p.tema}`).join("\n");
  const marca = leerMarca();
  const cuentas = REDES.map((r) => `- ${r.nombre}: ${marca?.cuentas?.[r.id]?.url || "cuenta sin cargar"}${marca?.cuentas?.[r.id]?.nota ? ` (${marca.cuentas[r.id]!.nota})` : ""}`).join("\n");
  const r = await jsonGemini<{ enfoque: string; ideas: { fecha: string; red: RedId; formato: string; marca: string; tema: string; por_que: string }[] }>(
    modeloRedes(),
    [
      `Sos ${CM.nombre}, el community manager de Freddy Brun. Coordinás a los especialistas de cada red (home office) y reportás a ATHENA. Armás el plan semanal: pocas piezas excelentes que construyan autoridad y generen conversaciones, con un hilo conductor en la semana y cada pieza nativa de su red (no la misma pieza copiada en todas).`,
      textoMarca(marca),
      `FORMATOS POR RED:\n${REDES.map((x) => `- ${x.id}: ${x.formatos.map((f) => `${f.id} (${f.nombre})`).join(", ")}`).join("\n")}`,
    ].join("\n\n"),
    [
      `Semana del ${iso(desde)} al ${iso(hasta)}.`,
      `Publicaciones por red esta semana: ${Object.entries(RITMO).map(([k, v]) => `${k} ${v}`).join(", ")}.`,
      `Cuentas de Freddy:\n${cuentas}`,
      `Newsletters de LinkedIn (los escribe SOLÓN aparte; podés apoyarlos con un post que los promocione el día que salen):\n${newsletters}`,
      recientes ? `Temas ya publicados o en preparación (no repitas):\n${recientes}` : "",
      "Repartí las marcas: mayoría PYMIA y Buenas Prácticas en partes parecidas, y al menos dos piezas puente. Distribuí los días para no publicar dos veces lo mismo el mismo día.",
    ]
      .filter(Boolean)
      .join("\n\n"),
    SCHEMA_PLAN,
  );
  gastar();
  const plan: Plan = {
    creado: new Date().toISOString(),
    desde: iso(desde),
    hasta: iso(hasta),
    enfoque: r.enfoque ?? "",
    ideas: (r.ideas ?? [])
      .filter((i) => redDe(i.red))
      .map((i) => ({
        id: crypto.randomUUID().slice(0, 8),
        fecha: /^\d{4}-\d{2}-\d{2}$/.test(i.fecha) ? i.fecha : iso(desde),
        red: i.red,
        formato: formatoDe(redDe(i.red)!, i.formato).id,
        marca: ["pymia", "bp", "ambas"].includes(i.marca) ? i.marca : "pymia",
        tema: i.tema,
        porQue: i.por_que,
      }))
      .sort((a, b) => a.fecha.localeCompare(b.fecha)),
  };
  cambiar((x) => {
    x.plan = plan;
  });
  return plan;
}

export async function producirIdea(id: string, avisar?: (t: string) => void): Promise<Pieza> {
  const idea = datos().plan?.ideas.find((x) => x.id === id);
  if (!idea) throw new Error("Esa idea ya no está en el plan.");
  return producir({ red: idea.red, formato: idea.formato, tema: `${idea.tema} (${idea.porQue})`, marca: idea.marca, pedidoPor: CM.id, paraFecha: idea.fecha, idea: idea.id }, avisar);
}

// ─── Métricas e informe para ATHENA ────────────────────────────────────────────

export function anotarMetrica(m: Metrica) {
  if (!redDe(m.red)) throw new Error("Esa red no existe.");
  const seguidores = Math.max(0, Math.round(Number(m.seguidores)));
  if (!Number.isFinite(seguidores)) throw new Error("Seguidores no válido.");
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(m.fecha) ? m.fecha : hoyIso();
  const num = (v: unknown) => (v === undefined || v === null || v === "" ? undefined : Math.max(0, Math.round(Number(v))) || 0);
  cambiar((d) => {
    d.metricas = d.metricas.filter((x) => !(x.red === m.red && x.fecha === fecha));
    d.metricas.push({ fecha, red: m.red, seguidores, alcance: num(m.alcance), interacciones: num(m.interacciones) });
    d.metricas.sort((a, b) => a.fecha.localeCompare(b.fecha));
  });
}

export async function informeSemanal(): Promise<Informe> {
  asegurarCupo();
  const d = datos();
  const semana = Date.now() - 7 * 86_400_000;
  const recientes = d.piezas.filter((p) => new Date(p.creada).getTime() >= semana);
  const nota = (p: Pieza) => p.revisiones.at(-1)?.promedio ?? 0;
  const resumen = REDES.map((r) => {
    const ps = recientes.filter((p) => p.red === r.id);
    const ms = d.metricas.filter((m) => m.red === r.id);
    const ult = ms.at(-1);
    const ant = ms.filter((m) => ult && m.fecha < ult.fecha).at(-1);
    const crec = ult && ant ? ` (de ${ant.seguidores} el ${ant.fecha} a ${ult.seguidores} el ${ult.fecha})` : ult ? ` (${ult.seguidores} el ${ult.fecha}, sin medición anterior)` : " (sin métricas cargadas)";
    const estados = ["revision", "lista", "aprobada", "publicada"].map((e) => `${e}: ${ps.filter((p) => p.estado === e).length}`).join(", ");
    const prom = ps.length ? (ps.reduce((a, p) => a + nota(p), 0) / ps.length).toFixed(1) : "—";
    return `- ${r.nombre}: ${ps.length} piezas (${estados}); nota promedio ${prom}; seguidores${crec}.`;
  }).join("\n");
  const eds = ediciones();
  const nl = perfiles()
    .map((p) => {
      const c = calendario(p, eds);
      return `- ${p.nombre}: última ${c.ultimaFecha} (${c.diasSin} días); próxima ${c.proxima}; borradores pendientes: ${eds.filter((e) => e.newsletter === p.id && e.estado === "borrador").length}.`;
    })
    .join("\n");
  const plan = d.plan ? `Plan vigente (${d.plan.desde} a ${d.plan.hasta}): ${d.plan.ideas.length} ideas, ${d.plan.ideas.filter((i) => i.pieza).length} ya producidas. Enfoque: ${d.plan.enfoque}` : "No hay plan semanal.";
  const datosSemana = `RESUMEN POR RED (últimos 7 días):\n${resumen}\n\nNEWSLETTERS:\n${nl}\n\n${plan}`;

  const hermes = await jsonGemini<{ informe: string }>(
    modeloRedes(),
    `Sos ${CM.nombre}, community manager de Freddy Brun. Escribís tu informe semanal para ATHENA, tu jefa: honesto, con números, sin maquillaje. Si faltan métricas, decilo y pedilas.\n\n${textoMarca()}`,
    `${datosSemana}\n\nEscribí el informe en markdown simple (## para secciones): qué se hizo, calidad (notas), crecimiento por red, qué está trabado y qué necesitás para la semana que viene. Máximo 300 palabras.`,
    { type: "object", properties: { informe: { type: "string" } }, required: ["informe"] },
  );
  gastar();
  const athena = await jsonGemini<{ lectura: string }>(
    modeloRedes(),
    `Sos ATHENA, directora de marketing de la oficina de Freddy Brun. El equipo de redes (home office) te reporta a través de HERMES. Leés su informe y le escribís a Freddy una lectura ejecutiva: qué significa y qué decidir. Solo le escalás lo que necesita su decisión.\n\n${textoMarca()}`,
    `DATOS:\n${datosSemana}\n\nINFORME DE HERMES:\n${hermes.informe}\n\nEscribí tu lectura en markdown simple: tres recomendaciones concretas en orden de impacto y, si hace falta, una decisión que tenga que tomar Freddy. Máximo 150 palabras.`,
    { type: "object", properties: { lectura: { type: "string" } }, required: ["lectura"] },
  );
  gastar();
  const inf: Informe = { id: crypto.randomUUID().slice(0, 8), creado: new Date().toISOString(), hermes: hermes.informe ?? "", athena: athena.lectura ?? "" };
  cambiar((x) => {
    x.informes = [inf, ...x.informes].slice(0, 52);
  });
  return inf;
}
