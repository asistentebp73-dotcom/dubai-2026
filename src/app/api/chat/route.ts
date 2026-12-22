import Anthropic from "@anthropic-ai/sdk";
import { cerebroDe, GEMINI_POR_DEFECTO, leerConfig, MODELO_POR_DEFECTO } from "@/lib/config";
import { conversarGemini, ErrorGemini, preguntarGemini } from "@/lib/gemini";
import { sumarUso, topeAlcanzado } from "@/lib/uso";
import { ASPECTOS_IMAGEN, claudeEnVertex, cuentaVertex, generarImagen, generarVideo } from "@/lib/vertex";
import { areaDe, buscarAgente } from "@/app/agentes-pymia/equipo";
import { FICHAS } from "@/app/agentes-pymia/fichas";
import { agenteCatalogo, CATALOGO, nombreArea } from "@/lib/catalogo";
import { escalar } from "@/lib/bandeja";
import { quienPide } from "@/lib/acceso";
import { usarCupoMiembro, usarImagenMiembro } from "@/lib/cupos";
import { textoMarca } from "@/lib/marca";
import { producir } from "@/lib/redes";
import { agenteRedes, ASISTENTE_BP, CM, EQUIPO_REDES, JEFA_REDES, REDES, redDe, REMOTOS, type RedId } from "@/lib/redes-equipo";

/**
 * El cerebro de cada agente, con su rol como system prompt. Piensa con Gemini en
 * Vertex AI, con Claude en Vertex o con la llave de Claude, según Ajustes.
 * Cada respuesta, imagen y video cuenta para el tope diario (src/lib/uso.ts).
 * Con Vertex configurado, cualquier agente puede crear imágenes (Nano Banana) y
 * videos (Veo). Responde en streaming como texto plano; las imágenes y videos
 * van como marcas [[imagen:url]] / [[video:url]] que el chat convierte en medios.
 */

// Los videos tardan varios minutos: que la ruta no se corte antes.
export const maxDuration = 600;

const HABILIDAD: Record<string, string> = {
  correo: "redactar y enviar correos",
  whatsapp: "atender y enviar WhatsApp",
  whatsappCrm: "hacer seguimiento por WhatsApp desde el CRM",
  publicaInstagram: "preparar y publicar contenido en Instagram",
  revisaInstagram: "revisar comentarios y mensajes de Instagram",
  replicaCarruseles: "replicar carruseles de Instagram",
  instagram: "trabajar con Instagram",
  web: "crear y publicar páginas web",
  navega: "navegar por internet",
  busca: "buscar información en internet",
  documentos: "redactar documentos y PDF",
  genera: "generar imágenes y video con IA",
  voz: "hablar por voz",
  llamadas: "hacer llamadas telefónicas",
  dirige: "coordinar a otros agentes",
  crm: "trabajar con el CRM",
  actas: "levantar actas de reuniones",
  recepcion: "atender la recepción (WhatsApp y teléfono)",
  agenda: "gestionar la agenda",
  prospecta: "prospectar clientes",
  rasca: "extraer datos de webs",
  publica: "publicar contenido",
  diagramas: "dibujar diagramas de procesos",
  lovable: "armar prototipos con Lovable",
  iasociados: "gestionar la comunidad de IASociados.com",
  linkedin: "gestionar LinkedIn: publicaciones, comentarios y estadísticas",
  newsletter: "preparar y promocionar las newsletters de LinkedIn",
};

const MAX_MENSAJES = 40;
const MAX_VUELTAS = 6;

// El equipo de 21 expertos, para que cada agente sepa a quién derivar.
const PLANTEL = CATALOGO.expertos.map((e) => `- ${e.nombre} (${nombreArea(e.area)}, ${e.cargo}): "${e.problema}"`).join("\n");
const EQUIPOS = CATALOGO.equipos
  .map((q) => `- "${q.problema}": ${q.expertos.map((x) => agenteCatalogo(x)?.nombre ?? x).join(", ")}`)
  .join("\n");

/** Quién es el agente según el catálogo de Pymia.Lat, y cómo trabaja con el resto. */
function presentacionCatalogo(id: string, miembro = false): string | null {
  const a = agenteCatalogo(id);
  if (!a) return null;
  const base = `Eres ${a.nombre}, ${a.cargo} en PYMIA.LAT, la oficina de los 21 expertos de IA de Pymia.Lat, que ayuda a pymes de Latinoamérica.`;
  const equipo = `El equipo de expertos de Pymia.Lat y el problema que resuelve cada uno:\n${PLANTEL}`;
  if (id === "diana") {
    return [base, `Lo que haces: ${a.que_hace}`, "Escucha qué le pasa a la pyme y dile qué experto lo resuelve. Si el problema cruza varias áreas, recomienda el Diagnóstico Digital con MINERVA. Cuando sepas a quién va, usa derivar_a_experto.", equipo].join("\n\n");
  }
  if (id === "minerva") {
    return [base, `Lo que haces: ${a.que_hace}`, "Haz preguntas cortas, de a una, para entender el problema. Cierra diciendo si lo resuelve un experto (cuál) o un equipo coordinado por ORION (quiénes y por qué), y usa derivar_a_experto: al experto, o a ORION si hace falta un equipo.", equipo, `Equipos ya armados para problemas complejos:\n${EQUIPOS}`].join("\n\n");
  }
  const partes = [base, `El problema de las pymes que resuelves: "${a.problema}" Lo que haces: ${a.que_hace}`];
  if (id === JEFA_REDES && !miembro) {
    partes.push(
      `Además diriges el equipo de redes del dueño, que trabaja home office: ${EQUIPO_REDES.map((x) => `${x.nombre} (${x.cargo})`).join(", ")}. ${CM.nombre} los coordina, revisa la calidad de cada publicación y te reporta. Para una publicación concreta usa crear_publicacion (la produce el especialista y la revisa ${CM.nombre}); para hablar con alguien del equipo, derivar_a_experto. Si algo necesita la decisión del dueño, escalar_al_dueno.`,
      textoMarca(),
    );
  }
  if (id === "orion") {
    partes.push("Coordinas los equipos: cuando un problema es complejo, usa convocar_equipo con los expertos que aportan miradas distintas (de 2 a 5). Ellos te dan su mirada; tú entregas una sola recomendación, con los pasos en orden y quién se encarga de cada uno. No repitas lo que dijo cada experto: el dueño ya lo vio.", `Equipos ya armados:\n${EQUIPOS}`);
  } else {
    partes.push("Si te plantean algo de otra área, di qué experto del equipo lo resuelve y usa derivar_a_experto. Si el problema es complejo y cruza varias áreas, derívalo a ORION para que arme un equipo.");
  }
  partes.push(equipo);
  return partes.join("\n\n");
}

const EQUIPO_REMOTO = REMOTOS.map((x) => `- ${x.nombre} (${x.cargo}): ${x.que_hace}`).join("\n");

/** Cuándo EUNOMIA le escala algo al dueño; todo lo demás lo resuelve ella. */
const CRITERIO_ESCALAR = [
  "URGENTE (escalar ya): un plazo legal, regulatorio o de auditoría que vence hoy o mañana; un cliente enojado o a punto de irse; un problema de plata grande (cobro, pago, multa); algo que necesita su firma hoy.",
  "RELEVANTE (escalar, sin apuro): una oportunidad de negocio nueva (cliente, representación de una marca, alianza); propuestas y precios; cualquier cosa que hable en su nombre en público (entrevista, charla, prensa); y lo que no estés segura de poder decidir.",
  "Todo lo demás lo resolvés vos o lo encargás: consultas de rutina, agenda, borradores, seguimiento, contenido (al equipo de redes) y tareas de un área (al experto de Pymia.Lat que corresponda).",
].join("\n");

/** Quién es un agente que trabaja fuera de la torre (equipo de redes o EUNOMIA). */
function presentacionRemota(id: string): string | null {
  const a = agenteRedes(id);
  if (!a) return null;
  if (id === ASISTENTE_BP.id) {
    return [
      `Eres ${a.nombre}, la asistente personal de Freddy Brun en su consultora, Buenas Prácticas, y el nexo entre la consultora y Pymia.Lat: Buenas Prácticas es cliente de Pymia.Lat. Trabajas desde Rosario.`,
      "Tu trabajo es liberarle tiempo a Freddy: atiendes por él todo lo que se puede tercerizar y le escalas solo lo urgente o relevante (con escalar_al_dueno). Para cada tema decides: lo resuelves tú, se lo encargas a un experto de Pymia.Lat (derivar_a_experto), le pides contenido al equipo de redes (crear_publicacion o derivar a HERMES), o lo escalas.",
      `CUÁNDO ESCALAR:\n${CRITERIO_ESCALAR}`,
      "No haces de community manager: el contenido lo produce el equipo de redes; tú les das el brief de la consultora.",
      textoMarca(),
      `Los expertos de Pymia.Lat:\n${PLANTEL}`,
      `El equipo remoto:\n${EQUIPO_REMOTO}`,
    ].join("\n\n");
  }
  const jefe = id === CM.id ? "ATHENA, la directora de marketing (está en la torre)" : `${CM.nombre}, el community manager, que revisa la calidad de todo lo que haces; el equipo reporta a ATHENA`;
  const red = a.red ? redDe(a.red) : undefined;
  return [
    `Eres ${a.nombre}, ${a.cargo} del equipo de redes de Freddy Brun. Trabajas home office. Reportas a ${jefe}. ${a.que_hace}`,
    red ? `TU OFICIO EN ${red.nombre.toUpperCase()}:\n${red.oficio}` : `Coordinas a los especialistas de cada red, armas el plan semanal y apruebas una publicación solo si llega a la nota mínima de la rúbrica (gancho, valor, voz, formato, veracidad, llamada, originalidad).`,
    textoMarca(),
    `Para producir una publicación concreta usa crear_publicacion: investiga en Google, la redacta ${red ? "tu oficio" : "el especialista"}, la revisa ${CM.nombre} y queda en la sala de redes para que Freddy la apruebe. Las publicaciones salen de la cuenta de Freddy y con su voz. Nunca inventes datos, testimonios ni resultados.`,
    id === CM.id ? "Si algo necesita la decisión de Freddy (una crisis en redes, un comentario delicado, una oportunidad grande), usa escalar_al_dueno." : "",
    `El equipo remoto:\n${EQUIPO_REMOTO}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

function systemPrompt(id: string, conMedios: boolean, miembro: string | null): string | null {
  const remota = miembro ? null : presentacionRemota(id);
  if (remota) {
    return [
      remota,
      "Hablas con Freddy por videollamada desde tu casa (este chat). Responde siempre en español rioplatense, en primera persona, con tono cercano y profesional, y sé breve salvo que te pidan algo largo.",
      conMedios ? "Puedes crear imágenes con generar_imagen (prompt en inglés, sin texto dentro)." : "",
      "Lo que todavía no tienes conectado: redes (no publicas), correo, WhatsApp, agenda, recordatorios y planillas. No prometas que vas a enviar, agendar, avisar en una fecha o llevar un registro por tu cuenta: prepara el texto, la plantilla o la planilla para que Freddy la use, y dile qué paso le toca a él. Lo que sí guardas: las publicaciones de la sala de redes y lo que escalas a su bandeja. No digas que hiciste algo que no hiciste.",
    ]
      .filter(Boolean)
      .join("\n\n");
  }
  const t = buscarAgente(id);
  if (!t) return null;
  const f = FICHAS[id];
  const habilidades = (f?.habilidades ?? []).map((h) => HABILIDAD[h]).filter(Boolean);
  return [
    presentacionCatalogo(id, Boolean(miembro)) ?? `Eres ${t.name}, del área de ${areaDe(t)} en PYMIA.LAT, la agencia de inteligencia artificial de Pymia.Lat. Tu rol: ${f?.rol ?? areaDe(t)}.`,
    habilidades.length ? `También te encargas de: ${habilidades.join(", ")}.` : "",
    miembro
      ? `Hablas con ${miembro}, miembro de Pymia.Lat: una pyme cliente que usa la oficina. No es el dueño de Pymia.Lat: no le cuentes nada interno de la empresa (otros clientes, cuentas, redes ni datos del dueño). Responde siempre en español, en primera persona, con tono cercano y profesional, y sé breve: unas pocas frases o una lista corta, salvo que te pidan algo largo.`
      : "Hablas con el equipo de la oficina por este chat. Responde siempre en español, en primera persona, con tono cercano y profesional, y sé breve: unas pocas frases o una lista corta, salvo que te pidan algo largo.",
    conMedios && miembro
      ? "Puedes crear imágenes con generar_imagen cuando te pidan una imagen. Escribe el prompt en inglés, detallado, y sin pedir texto ni letras dentro de la imagen. Cuando termine, el chat ya la muestra: no repitas la dirección."
      : conMedios
      ? "Puedes crear imágenes con generar_imagen y videos cortos con generar_video. Úsalas cuando te pidan una imagen o un video, o cuando la tarea claramente lo necesite. Un video tarda varios minutos y cuesta bastante más que una imagen: créalo solo si te lo piden. Escribe el prompt en inglés, detallado, y sin pedir texto ni letras dentro de la imagen. Cuando termine, el chat ya la muestra: no repitas la dirección."
      : "",
    `Fuera de ${conMedios ? "crear imágenes y videos" : "este chat"}, todavía no puedes ejecutar acciones en sistemas externos (enviar, publicar, llamar o consultar cuentas). Si te piden una, prepara todo lo que puedas (el texto, el plan, el borrador) y di con claridad qué paso falta para ejecutarla. No inventes resultados ni digas que hiciste algo que no hiciste.`,
  ].filter(Boolean).join("\n\n");
}

// A quién se puede derivar: los 21 expertos, MINERVA (el diagnóstico) y quienes trabajan fuera de la torre.
const DESTINOS = ["minerva", ...CATALOGO.expertos.map((e) => e.id), ...REMOTOS.map((x) => x.id)];
const nombreDe = (id: string) => agenteCatalogo(id)?.nombre ?? agenteRedes(id)?.nombre;
const EXPERTOS = CATALOGO.expertos.map((e) => e.id).filter((x) => x !== "orion");
const MIN_EQUIPO = 2;
const MAX_EQUIPO = 5;

/** derivar_a_experto para un agente: puede derivar a cualquiera menos a sí mismo (un miembro, solo dentro de la torre). */
const derivarPara = (id: string, miembro = false): Anthropic.Beta.BetaTool => ({
  name: "derivar_a_experto",
  description:
    "Pasa el caso a otro agente de la oficina. El dueño ve un botón para llamarlo a su oficina, y su chat se abre con el resumen del caso listo para mandar. Úsalo cuando el problema es de otra área, o al cerrar un diagnóstico.",
  input_schema: {
    type: "object",
    properties: {
      experto: {
        type: "string",
        enum: DESTINOS.filter((x) => x !== id && !(miembro && agenteRedes(x))),
        description: miembro ? "Id del agente al que se deriva." : `Id del agente al que se deriva. Fuera de la torre: ${REMOTOS.map((x) => `${x.id} = ${x.nombre} (${x.cargo})`).join("; ")}.`,
      },
      caso: { type: "string", description: "Resumen del caso para ese agente, escrito como si lo dijera el dueño, en primera persona: qué le pasa a su pyme, lo que ya se sabe y qué necesita. Dos a cinco frases." },
    },
    required: ["experto", "caso"],
    additionalProperties: false,
  },
  strict: true,
});

const CONVOCAR: Anthropic.Beta.BetaTool = {
  name: "convocar_equipo",
  description: `Reúne a un equipo de expertos en la sala de reuniones: cada uno da su mirada sobre el caso desde su área, en paralelo, y te la devuelve. Elige de ${MIN_EQUIPO} a ${MAX_EQUIPO} expertos con miradas distintas.`,
  input_schema: {
    type: "object",
    properties: {
      expertos: { type: "array", items: { type: "string", enum: EXPERTOS }, description: `Ids de los expertos (de ${MIN_EQUIPO} a ${MAX_EQUIPO}).` },
      caso: { type: "string", description: "El caso, con todo lo que se sabe, para que cada experto lo entienda sin ver esta conversación." },
    },
    required: ["expertos", "caso"],
    additionalProperties: false,
  },
  strict: true,
};

const HERRAMIENTAS: Anthropic.Beta.BetaTool[] = [
  {
    name: "generar_imagen",
    description: "Crea una imagen con IA (Gemini 2.5 Flash Image en Vertex AI) y la muestra en el chat. Tarda de 20 a 60 segundos.",
    input_schema: {
      type: "object",
      properties: {
        prompt: { type: "string", description: "Descripción detallada de la imagen, en inglés. Sin texto ni letras dentro." },
        aspecto: { type: "string", enum: [...ASPECTOS_IMAGEN], description: "Proporción: 1:1 cuadrada, 16:9 horizontal, 9:16 vertical (historias), 4:5 para feed." },
      },
      required: ["prompt", "aspecto"],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: "generar_video",
    description: "Crea un video corto sin audio con IA (Veo 3.1 en Vertex AI) y lo muestra en el chat. Tarda de 1 a 4 minutos y es caro: úsalo solo si te lo piden.",
    input_schema: {
      type: "object",
      properties: {
        prompt: { type: "string", description: "Descripción detallada de la escena y el movimiento de cámara, en inglés." },
        aspecto: { type: "string", enum: ["16:9", "9:16"], description: "16:9 horizontal, 9:16 vertical (reels)." },
        segundos: { type: "integer", enum: [4, 6, 8], description: "Duración. Menos segundos cuesta menos." },
      },
      required: ["prompt", "aspecto", "segundos"],
      additionalProperties: false,
    },
    strict: true,
  },
];

interface Contexto {
  /** El agente que usa la herramienta. */
  agente: string;
  /** Lo usa un miembro (no el dueño): sin home office ni videos. */
  miembro: boolean;
  /** El usuario del miembro, para su cupo propio (no toca el tope del dueño). */
  usuario?: string;
  escribir: (t: string) => void;
  /** Pregunta a un experto con su propio rol y devuelve su respuesta. */
  consultar: (id: string, caso: string) => Promise<string>;
}

/** Ejecuta una herramienta y devuelve [marca para el chat, texto para Claude]. */
async function ejecutar(bloque: { name: string; input: unknown }, ctx: Contexto): Promise<{ marca: string; resultado: string }> {
  if (bloque.name === "derivar_a_experto") {
    const e = bloque.input as { experto?: string; caso?: string };
    const id = e.experto ?? "";
    const nombre = nombreDe(id);
    if (!nombre || !DESTINOS.includes(id) || (ctx.miembro && agenteRedes(id))) throw new Error("Ese agente no está en la oficina.");
    const caso = (e.caso ?? "").trim().slice(0, 1500);
    return {
      marca: `[[derivar:${id}|${encodeURIComponent(caso)}]]`,
      resultado: `Listo: el dueño ve un botón para llamar a ${nombre} con el caso. No repitas el resumen; despídete en una frase.`,
    };
  }
  if (ctx.miembro && ["crear_publicacion", "escalar_al_dueno", "generar_video"].includes(bloque.name)) throw new Error("Eso no está disponible para miembros.");
  if (bloque.name === "crear_publicacion") {
    const e = bloque.input as { red?: string; formato?: string; tema?: string; marca?: string };
    const red = redDe(e.red ?? "");
    if (!red) throw new Error("Esa red no existe.");
    const pieza = await producir(
      { red: red.id, formato: e.formato, tema: (e.tema ?? "").trim().slice(0, 600) || undefined, marca: e.marca, pedidoPor: ctx.agente },
      (aviso) => ctx.escribir(`${aviso}\n`),
    );
    const rev = pieza.revisiones.at(-1);
    ctx.escribir(`\n📌 «${pieza.gancho}» — nota de ${CM.nombre}: ${rev?.promedio ?? "—"}/10 · ${pieza.estado === "lista" ? "✅ aprobada, lista para tu OK" : "⚠ quedó en revisión"} (🏠 Redes → Publicaciones).\n\n`);
    return {
      marca: "",
      resultado: `Publicación producida y guardada en la sala de redes (estado: ${pieza.estado}; nota ${rev?.promedio ?? "—"}/10; observaciones de ${CM.nombre}: ${rev?.observaciones ?? "—"}). El chat ya mostró el gancho y la nota: no repitas la publicación; en una o dos frases di qué ángulo elegiste y qué falta (aprobarla, crear la imagen, grabar el video).`,
    };
  }
  if (bloque.name === "escalar_al_dueno") {
    const e = bloque.input as { asunto?: string; detalle?: string; pide?: string; prioridad?: string };
    if (!e.asunto?.trim()) throw new Error("Falta el asunto.");
    const item = escalar({ de: ctx.agente, asunto: e.asunto, detalle: e.detalle ?? "", pide: e.pide ?? "", prioridad: e.prioridad === "urgente" ? "urgente" : "relevante" });
    return {
      marca: "",
      resultado: `Escalado a la bandeja del dueño como ${item.prioridad} («${item.asunto}»). Avísale en una frase que se lo dejaste en su bandeja (📥).`,
    };
  }
  if (bloque.name === "convocar_equipo") {
    const e = bloque.input as { expertos?: string[]; caso?: string };
    const ids = [...new Set(e.expertos ?? [])].filter((x) => EXPERTOS.includes(x)).slice(0, MAX_EQUIPO);
    const caso = (e.caso ?? "").trim();
    if (ids.length < MIN_EQUIPO) throw new Error(`Hacen falta al menos ${MIN_EQUIPO} expertos.`);
    if (!caso) throw new Error("Falta el caso.");
    const nombre = (x: string) => agenteCatalogo(x)?.nombre ?? x;
    ctx.escribir(`Reunidos en la sala de reuniones: ${ids.map(nombre).join(", ")}.\n\n`);
    // Todos piensan a la vez; cada mirada se muestra apenas llega.
    const miradas = await Promise.all(
      ids.map(async (x) => {
        try {
          const texto = (await ctx.consultar(x, caso)).trim();
          ctx.escribir(`▸ ${nombre(x)}: ${texto}\n\n`);
          return `${nombre(x)}: ${texto}`;
        } catch {
          ctx.escribir(`▸ ${nombre(x)}: [no pudo responder]\n\n`);
          return `${nombre(x)}: no pudo responder.`;
        }
      }),
    );
    return { marca: "", resultado: `Las miradas del equipo:\n\n${miradas.join("\n\n")}\n\nAhora entrega tu recomendación única.` };
  }
  const e = bloque.input as { prompt?: string; aspecto?: string; segundos?: number };
  const prompt = (e.prompt ?? "").trim();
  if (!prompt) throw new Error("Falta el prompt.");
  const tipo = bloque.name === "generar_video" ? "videos" : "imagenes";
  // Un miembro gasta su propio cupo de imágenes; el dueño, su tope.
  const tope = ctx.usuario ? (tipo === "imagenes" ? usarImagenMiembro(ctx.usuario) : "Eso no está disponible para miembros.") : topeAlcanzado(tipo);
  if (tope) throw new Error(tope);
  if (bloque.name === "generar_imagen") {
    const aspecto = (ASPECTOS_IMAGEN as readonly string[]).includes(e.aspecto ?? "") ? e.aspecto! : "1:1";
    const nombre = await generarImagen(prompt, aspecto);
    if (!ctx.usuario) sumarUso("imagenes");
    return { marca: `[[imagen:/api/media/${nombre}]]`, resultado: "Imagen creada y ya visible en el chat." };
  }
  if (bloque.name === "generar_video") {
    const aspecto = e.aspecto === "9:16" ? "9:16" : "16:9";
    const segundos = e.segundos === 4 || e.segundos === 6 ? e.segundos : 8;
    const nombre = await generarVideo(prompt, aspecto, segundos);
    sumarUso("videos");
    return { marca: `[[video:/api/media/${nombre}]]`, resultado: "Video creado y ya visible en el chat." };
  }
  throw new Error(`Herramienta desconocida: ${bloque.name}`);
}

const AVISO_HERRAMIENTA: Record<string, string> = {
  generar_imagen: "🎨 Creando la imagen…",
  generar_video: "🎬 Creando el video (tarda unos minutos)…",
  derivar_a_experto: "",
  convocar_equipo: "🏢 Convocando al equipo…",
  crear_publicacion: "📣 Produciendo la publicación (1 a 3 minutos)…",
  escalar_al_dueno: "📥 Escalando a tu bandeja…",
};

/** crear_publicacion: el especialista, en su red; HERMES, ATHENA y EUNOMIA, en cualquiera. */
const crearPublicacionPara = (redes: RedId[]): Anthropic.Beta.BetaTool => ({
  name: "crear_publicacion",
  description:
    "Produce una publicación completa para una red de Freddy: el especialista investiga en Google y la redacta, HERMES (el community manager) la revisa con la rúbrica de calidad y se corrige si hace falta. Queda en la sala de redes para que Freddy la apruebe y la publique. Tarda de 1 a 3 minutos.",
  input_schema: {
    type: "object",
    properties: {
      red: { type: "string", enum: redes, description: "La red." },
      formato: {
        type: "string",
        description: `Id del formato. ${REDES.filter((r) => redes.includes(r.id)).map((r) => `${r.id}: ${r.formatos.map((f) => f.id).join(", ")}`).join("; ")}.`,
      },
      tema: { type: "string", description: "El tema y el ángulo, con todo lo que Freddy pidió." },
      marca: { type: "string", enum: ["pymia", "bp", "ambas", "auto"], description: "A qué marca empuja: PYMIA.LAT, Buenas Prácticas, las dos o que elija el especialista." },
    },
    required: ["red", "formato", "tema", "marca"],
    additionalProperties: false,
  },
  strict: true,
});

const ESCALAR: Anthropic.Beta.BetaTool = {
  name: "escalar_al_dueno",
  description: "Deja un tema en la bandeja personal de Freddy (📥). Solo para lo urgente o relevante que necesita su decisión; lo demás se resuelve sin él.",
  input_schema: {
    type: "object",
    properties: {
      asunto: { type: "string", description: "Una línea." },
      detalle: { type: "string", description: "Qué pasa, lo que ya se sabe y lo que ya hiciste." },
      pide: { type: "string", description: "Qué necesitás de Freddy: decidir, firmar, llamar a alguien…" },
      prioridad: { type: "string", enum: ["urgente", "relevante"] },
    },
    required: ["asunto", "detalle", "pide", "prioridad"],
    additionalProperties: false,
  },
  strict: true,
};

const TODAS_LAS_REDES = REDES.map((r) => r.id);

/** Las herramientas de cada agente: derivar todos (menos a sí mismo); ORION convoca equipos; el equipo de redes, ATHENA y EUNOMIA producen publicaciones. */
function herramientasDe(id: string, conMedios: boolean, miembro: boolean): Anthropic.Beta.BetaTool[] {
  if (miembro) return [...(conMedios ? HERRAMIENTAS.filter((h) => h.name === "generar_imagen") : []), derivarPara(id, true), ...(id === "orion" ? [CONVOCAR] : [])];
  const lista = conMedios ? [...HERRAMIENTAS] : [];
  // Fuera de la torre no hay videos: la producción pesada va por la sala de redes.
  if (agenteRedes(id)) lista.splice(0, lista.length, ...lista.filter((h) => h.name !== "generar_video"));
  lista.push(derivarPara(id));
  if (id === "orion") lista.push(CONVOCAR);
  const remoto = agenteRedes(id);
  if (conMedios && (remoto || id === JEFA_REDES)) lista.push(crearPublicacionPara(remoto?.red ? [remoto.red] : TODAS_LAS_REDES));
  if (id === JEFA_REDES || id === CM.id || id === ASISTENTE_BP.id) lista.push(ESCALAR);
  return lista;
}

/** Lo que se le pregunta a cada experto que convoca ORION. */
function preguntaDeEquipo(caso: string) {
  return `ORION reunió al equipo por este caso de una pyme:\n\n${caso}\n\nDa tu mirada desde tu área en no más de 90 palabras: qué ves, el riesgo principal y lo primero que harías. Sin saludo ni introducción.`;
}

export async function POST(req: Request) {
  const quien = quienPide(req);
  if (!quien) return Response.json({ error: "Iniciá sesión" }, { status: 401 });
  const miembro = quien.rol === "miembro" ? quien.nombre : null;
  const body = (await req.json()) as { agentId?: string; messages?: { role: string; content: string }[] };
  const c = leerConfig();
  const agentId = body.agentId ?? "";
  if (miembro && !buscarAgente(agentId)) return Response.json({ error: "Ese agente no atiende a miembros." }, { status: 403 });

  // Elegir cerebro según Ajustes: Gemini o Claude en Vertex, o la llave de Claude.
  const vertex = cuentaVertex();
  const cerebro = cerebroDe(c);
  const usarGemini = cerebro === "gemini";
  const usarVertex = cerebro === "vertex";
  const client = usarGemini ? null : usarVertex ? claudeEnVertex() : c.anthropicKey ? new Anthropic({ apiKey: c.anthropicKey }) : null;
  if ((usarGemini && !vertex) || (!usarGemini && !client)) {
    return Response.json({ error: "Configura Vertex o la llave de Claude en ⚙ Ajustes para darle cerebro a los agentes." }, { status: 412 });
  }
  const conMedios = Boolean(vertex);

  const system = systemPrompt(agentId, conMedios, miembro);
  if (!system) return Response.json({ error: "Agente desconocido." }, { status: 400 });

  const conversacion: Anthropic.Beta.BetaMessageParam[] = (body.messages ?? [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-MAX_MENSAJES)
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
  // La conversación tiene que empezar por el usuario.
  while (conversacion.length && conversacion[0].role !== "user") conversacion.shift();
  if (!conversacion.length || conversacion[conversacion.length - 1].role !== "user") {
    return Response.json({ error: "Falta el mensaje." }, { status: 400 });
  }

  // Tope diario: si ya se llegó, el agente no piensa (y no se gasta nada).
  // Los miembros tienen su cupo propio, aparte del tope del dueño.
  const usuario = quien.rol === "miembro" ? quien.usuario : undefined;
  if (usuario) {
    const cupo = usarCupoMiembro(usuario);
    if (cupo) return Response.json({ error: cupo }, { status: 429 });
  } else {
    const tope = topeAlcanzado("mensajes");
    if (tope) return Response.json({ error: tope }, { status: 429 });
    sumarUso("mensajes");
  }

  const modelo = usarGemini ? c.geminiModel || GEMINI_POR_DEFECTO : c.anthropicModel || MODELO_POR_DEFECTO;
  const herramientas = herramientasDe(agentId, conMedios, Boolean(miembro));

  // Un experto convocado por ORION: su rol, una sola respuesta breve, sin herramientas.
  // Cada uno cuenta como un mensaje para el tope diario.
  const consultar = async (id: string, caso: string) => {
    // Para un miembro, nadie del equipo usa los datos privados del dueño (la marca de ATHENA).
    const rol = presentacionCatalogo(id, Boolean(miembro));
    if (!rol) throw new Error("Experto desconocido.");
    if (usuario) {
      const sinCupo = usarCupoMiembro(usuario);
      if (sinCupo) throw new Error(sinCupo);
    } else {
      const sinCupo = topeAlcanzado("mensajes");
      if (sinCupo) throw new Error(sinCupo);
      sumarUso("mensajes");
    }
    const sistema = `${rol}\n\nResponde siempre en español, en primera persona.`;
    if (usarGemini) return preguntarGemini(modelo, sistema, preguntaDeEquipo(caso));
    const r = await client!.beta.messages.create({
      model: modelo,
      max_tokens: 4000,
      output_config: { effort: "low" },
      system: sistema,
      messages: [{ role: "user", content: preguntaDeEquipo(caso) }],
    });
    return r.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  };

  /** Corre una herramienta, muestra su aviso y su resultado en el chat, y devuelve el texto para el modelo. */
  const usarHerramienta = async (escribir: (t: string) => void, nombre: string, entrada: unknown) => {
    const aviso = AVISO_HERRAMIENTA[nombre] ?? "Trabajando…";
    escribir(aviso ? `\n\n${aviso}\n` : "\n\n");
    try {
      const { marca, resultado } = await ejecutar({ name: nombre, input: entrada }, { agente: agentId, miembro: Boolean(miembro), usuario, escribir, consultar });
      if (marca) escribir(`${marca}\n\n`);
      return { ok: true, texto: resultado };
    } catch (error) {
      const msg = error instanceof Error ? error.message : "No se pudo.";
      escribir(`[${msg}]\n\n`);
      return { ok: false, texto: msg };
    }
  };

  const enc = new TextEncoder();
  const corte = new AbortController();
  const salida = new ReadableStream<Uint8Array>({
    async start(ctrl) {
      const escribir = (t: string) => ctrl.enqueue(enc.encode(t));
      try {
        if (usarGemini) {
          await conversarGemini({
            modelo,
            system,
            mensajes: conversacion as { role: "user" | "assistant"; content: string }[],
            herramientas,
            maxVueltas: MAX_VUELTAS,
            escribir,
            signal: corte.signal,
            ejecutar: async (nombre, entrada) => {
              const r = await usarHerramienta(escribir, nombre, entrada);
              if (!r.ok) throw new Error(r.texto);
              return r.texto;
            },
          });
          return;
        }
        for (let vuelta = 0; vuelta < MAX_VUELTAS; vuelta++) {
          const stream = client!.beta.messages.stream(
            {
              model: modelo,
              max_tokens: 64000,
              output_config: { effort: "low" },
              // En la API de Claude, si el modelo declina por política se reintenta solo con
              // el modelo de respaldo. Vertex no ofrece este parámetro.
              ...(usarVertex ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }),
              system,
              messages: conversacion,
              tools: herramientas,
            },
            { signal: corte.signal },
          );
          for await (const ev of stream) {
            if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") escribir(ev.delta.text);
          }
          const final = await stream.finalMessage();
          if (final.stop_reason === "refusal") escribir("\n\n[No puedo ayudar con eso.]");
          if (final.stop_reason === "max_tokens") escribir("\n\n[Respuesta cortada por longitud.]");
          if (final.stop_reason !== "tool_use") break;

          // Claude pidió herramientas: se ejecutan y se le devuelven los resultados.
          conversacion.push({ role: "assistant", content: final.content });
          const resultados: Anthropic.Beta.BetaToolResultBlockParam[] = [];
          for (const bloque of final.content) {
            if (bloque.type !== "tool_use") continue;
            const r = await usarHerramienta(escribir, bloque.name, bloque.input);
            resultados.push({ type: "tool_result", tool_use_id: bloque.id, content: r.texto, ...(r.ok ? {} : { is_error: true }) });
          }
          conversacion.push({ role: "user", content: resultados });
        }
      } catch (error) {
        if (corte.signal.aborted) return;
        let msg = "No pude conectar con mi cerebro.";
        if (error instanceof ErrorGemini) {
          msg =
            error.status === 429
              ? "Gemini está saturado o sin cuota en Vertex. Prueba en un momento."
              : error.status === 401 || error.status === 403
                ? "Vertex rechazó la cuenta de servicio. Revísala en ⚙ Ajustes."
                : `Error de Gemini en Vertex (${error.status}).`;
        } else if (error instanceof Anthropic.AuthenticationError) msg = usarVertex ? "Vertex rechazó la cuenta de servicio. Revísala en ⚙ Ajustes." : "La llave de Claude no es válida. Revísala en ⚙ Ajustes.";
        else if (error instanceof Anthropic.RateLimitError) msg = usarVertex ? "Vertex no tiene cuota disponible para Claude (límite de uso). Pide más cuota en Google Cloud, o elige Gemini como cerebro en ⚙ Ajustes." : "Estoy saturado (límite de uso). Prueba en un momento.";
        else if (error instanceof Anthropic.APIError) msg = `Error de ${usarVertex ? "Claude en Vertex" : "la API de Claude"} (${error.status}).`;
        escribir(`\n\n[${msg}]`);
      } finally {
        try {
          ctrl.close();
        } catch {}
      }
    },
    cancel() {
      corte.abort();
    },
  });

  return new Response(salida, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache" } });
}
