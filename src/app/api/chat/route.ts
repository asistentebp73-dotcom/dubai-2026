import Anthropic from "@anthropic-ai/sdk";
import { cerebroDe, GEMINI_POR_DEFECTO, leerConfig, MODELO_POR_DEFECTO } from "@/lib/config";
import { conversarGemini, ErrorGemini, preguntarGemini } from "@/lib/gemini";
import { sumarUso, topeAlcanzado } from "@/lib/uso";
import { ASPECTOS_IMAGEN, claudeEnVertex, cuentaVertex, generarImagen, generarVideo } from "@/lib/vertex";
import { areaDe, buscarAgente } from "@/app/agentes-pymia/equipo";
import { FICHAS } from "@/app/agentes-pymia/fichas";
import { agenteCatalogo, CATALOGO, nombreArea } from "@/lib/catalogo";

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
function presentacionCatalogo(id: string): string | null {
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
  if (id === "orion") {
    partes.push("Coordinas los equipos: cuando un problema es complejo, usa convocar_equipo con los expertos que aportan miradas distintas (de 2 a 5). Ellos te dan su mirada; tú entregas una sola recomendación, con los pasos en orden y quién se encarga de cada uno. No repitas lo que dijo cada experto: el dueño ya lo vio.", `Equipos ya armados:\n${EQUIPOS}`);
  } else {
    partes.push("Si te plantean algo de otra área, di qué experto del equipo lo resuelve y usa derivar_a_experto. Si el problema es complejo y cruza varias áreas, derívalo a ORION para que arme un equipo.");
  }
  partes.push(equipo);
  return partes.join("\n\n");
}

function systemPrompt(id: string, conMedios: boolean): string | null {
  const t = buscarAgente(id);
  if (!t) return null;
  const f = FICHAS[id];
  const habilidades = (f?.habilidades ?? []).map((h) => HABILIDAD[h]).filter(Boolean);
  return [
    presentacionCatalogo(id) ?? `Eres ${t.name}, del área de ${areaDe(t)} en PYMIA.LAT, la agencia de inteligencia artificial de Pymia.Lat. Tu rol: ${f?.rol ?? areaDe(t)}.`,
    habilidades.length ? `También te encargas de: ${habilidades.join(", ")}.` : "",
    "Hablas con el equipo de la oficina por este chat. Responde siempre en español, en primera persona, con tono cercano y profesional, y sé breve: unas pocas frases o una lista corta, salvo que te pidan algo largo.",
    conMedios
      ? "Puedes crear imágenes con generar_imagen y videos cortos con generar_video. Úsalas cuando te pidan una imagen o un video, o cuando la tarea claramente lo necesite. Un video tarda varios minutos y cuesta bastante más que una imagen: créalo solo si te lo piden. Escribe el prompt en inglés, detallado, y sin pedir texto ni letras dentro de la imagen. Cuando termine, el chat ya la muestra: no repitas la dirección."
      : "",
    `Fuera de ${conMedios ? "crear imágenes y videos" : "este chat"}, todavía no puedes ejecutar acciones en sistemas externos (enviar, publicar, llamar o consultar cuentas). Si te piden una, prepara todo lo que puedas (el texto, el plan, el borrador) y di con claridad qué paso falta para ejecutarla. No inventes resultados ni digas que hiciste algo que no hiciste.`,
  ].filter(Boolean).join("\n\n");
}

// A quién se puede derivar: los 21 expertos y MINERVA (el diagnóstico).
const DESTINOS = ["minerva", ...CATALOGO.expertos.map((e) => e.id)];
const EXPERTOS = CATALOGO.expertos.map((e) => e.id).filter((x) => x !== "orion");
const MIN_EQUIPO = 2;
const MAX_EQUIPO = 5;

/** derivar_a_experto para un agente: puede derivar a cualquiera menos a sí mismo. */
const derivarPara = (id: string): Anthropic.Beta.BetaTool => ({
  name: "derivar_a_experto",
  description:
    "Pasa el caso a otro agente de la oficina. El dueño ve un botón para llamarlo a su oficina, y su chat se abre con el resumen del caso listo para mandar. Úsalo cuando el problema es de otra área, o al cerrar un diagnóstico.",
  input_schema: {
    type: "object",
    properties: {
      experto: { type: "string", enum: DESTINOS.filter((x) => x !== id), description: "Id del agente al que se deriva." },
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
  escribir: (t: string) => void;
  /** Pregunta a un experto con su propio rol y devuelve su respuesta. */
  consultar: (id: string, caso: string) => Promise<string>;
}

/** Ejecuta una herramienta y devuelve [marca para el chat, texto para Claude]. */
async function ejecutar(bloque: { name: string; input: unknown }, ctx: Contexto): Promise<{ marca: string; resultado: string }> {
  if (bloque.name === "derivar_a_experto") {
    const e = bloque.input as { experto?: string; caso?: string };
    const destino = agenteCatalogo(e.experto ?? "");
    if (!destino || !DESTINOS.includes(destino.id)) throw new Error("Ese agente no está en la oficina.");
    const caso = (e.caso ?? "").trim().slice(0, 1500);
    return {
      marca: `[[derivar:${destino.id}|${encodeURIComponent(caso)}]]`,
      resultado: `Listo: el dueño ve un botón para llamar a ${destino.nombre} con el caso. No repitas el resumen; despídete en una frase.`,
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
  const tope = topeAlcanzado(tipo);
  if (tope) throw new Error(tope);
  if (bloque.name === "generar_imagen") {
    const aspecto = (ASPECTOS_IMAGEN as readonly string[]).includes(e.aspecto ?? "") ? e.aspecto! : "1:1";
    const nombre = await generarImagen(prompt, aspecto);
    sumarUso("imagenes");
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
};

/** Las herramientas de cada agente: derivar todos (menos a sí mismo); ORION, además, convoca equipos. */
function herramientasDe(id: string, conMedios: boolean): Anthropic.Beta.BetaTool[] {
  const lista = conMedios ? [...HERRAMIENTAS] : [];
  lista.push(derivarPara(id));
  if (id === "orion") lista.push(CONVOCAR);
  return lista;
}

/** Lo que se le pregunta a cada experto que convoca ORION. */
function preguntaDeEquipo(caso: string) {
  return `ORION reunió al equipo por este caso de una pyme:\n\n${caso}\n\nDa tu mirada desde tu área en no más de 90 palabras: qué ves, el riesgo principal y lo primero que harías. Sin saludo ni introducción.`;
}

export async function POST(req: Request) {
  const body = (await req.json()) as { agentId?: string; messages?: { role: string; content: string }[] };
  const c = leerConfig();
  const agentId = body.agentId ?? "";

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

  const system = systemPrompt(agentId, conMedios);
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
  const tope = topeAlcanzado("mensajes");
  if (tope) return Response.json({ error: tope }, { status: 429 });
  sumarUso("mensajes");

  const modelo = usarGemini ? c.geminiModel || GEMINI_POR_DEFECTO : c.anthropicModel || MODELO_POR_DEFECTO;
  const herramientas = herramientasDe(agentId, conMedios);

  // Un experto convocado por ORION: su rol, una sola respuesta breve, sin herramientas.
  // Cada uno cuenta como un mensaje para el tope diario.
  const consultar = async (id: string, caso: string) => {
    const rol = presentacionCatalogo(id);
    if (!rol) throw new Error("Experto desconocido.");
    const sinCupo = topeAlcanzado("mensajes");
    if (sinCupo) throw new Error(sinCupo);
    sumarUso("mensajes");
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
      const { marca, resultado } = await ejecutar({ name: nombre, input: entrada }, { escribir, consultar });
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
