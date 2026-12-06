import Anthropic from "@anthropic-ai/sdk";
import { leerConfig, MODELO_POR_DEFECTO } from "@/lib/config";
import { ASPECTOS_IMAGEN, claudeEnVertex, cuentaVertex, generarImagen, generarVideo } from "@/lib/vertex";
import { areaDe, buscarAgente } from "@/app/agentes-pymia/equipo";
import { FICHAS } from "@/app/agentes-pymia/fichas";
import { agenteCatalogo, CATALOGO, nombreArea } from "@/lib/catalogo";

/**
 * El cerebro de cada agente: Claude con el rol del agente como system prompt.
 * Piensa con Claude en Vertex AI (o con la llave de Claude, si se elige en Ajustes).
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
  const base = `Eres ${a.nombre}, ${a.cargo} en PYMIA.LAT HQ, la oficina de los 21 expertos de IA de Pymia.Lat, que ayuda a pymes de Latinoamérica.`;
  const equipo = `El equipo de expertos de Pymia.Lat y el problema que resuelve cada uno:\n${PLANTEL}`;
  if (id === "diana") {
    return [base, `Lo que haces: ${a.que_hace}`, "Escucha qué le pasa a la pyme y dile qué experto lo resuelve. Si el problema cruza varias áreas, recomienda el Diagnóstico Digital con MINERVA.", equipo].join("\n\n");
  }
  if (id === "minerva") {
    return [base, `Lo que haces: ${a.que_hace}`, "Haz preguntas cortas, de a una, para entender el problema. Cierra diciendo si lo resuelve un experto (cuál) o un equipo coordinado por ORION (quiénes y por qué).", equipo, `Equipos ya armados para problemas complejos:\n${EQUIPOS}`].join("\n\n");
  }
  const partes = [base, `El problema de las pymes que resuelves: "${a.problema}" Lo que haces: ${a.que_hace}`];
  if (id === "orion") {
    partes.push("Coordinas los equipos: cuando un problema es complejo, eliges a los expertos que aportan miradas distintas, das la mirada de cada uno y entregas una sola recomendación.", `Equipos ya armados:\n${EQUIPOS}`);
  } else {
    partes.push("Si te plantean algo de otra área, di qué experto del equipo lo resuelve. Si el problema es complejo y cruza varias áreas, recomienda que ORION arme un equipo.");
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
    presentacionCatalogo(id) ?? `Eres ${t.name}, del área de ${areaDe(t)} en PYMIA.LAT HQ, la agencia de inteligencia artificial de Pymia.Lat. Tu rol: ${f?.rol ?? areaDe(t)}.`,
    habilidades.length ? `También te encargas de: ${habilidades.join(", ")}.` : "",
    "Hablas con el equipo de la oficina por este chat. Responde siempre en español, en primera persona, con tono cercano y profesional, y sé breve: unas pocas frases o una lista corta, salvo que te pidan algo largo.",
    conMedios
      ? "Puedes crear imágenes con generar_imagen y videos cortos con generar_video. Úsalas cuando te pidan una imagen o un video, o cuando la tarea claramente lo necesite. Un video tarda varios minutos y cuesta bastante más que una imagen: créalo solo si te lo piden. Escribe el prompt en inglés, detallado, y sin pedir texto ni letras dentro de la imagen. Cuando termine, el chat ya la muestra: no repitas la dirección."
      : "",
    `Fuera de ${conMedios ? "crear imágenes y videos" : "este chat"}, todavía no puedes ejecutar acciones en sistemas externos (enviar, publicar, llamar o consultar cuentas). Si te piden una, prepara todo lo que puedas (el texto, el plan, el borrador) y di con claridad qué paso falta para ejecutarla. No inventes resultados ni digas que hiciste algo que no hiciste.`,
  ].filter(Boolean).join("\n\n");
}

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

/** Ejecuta una herramienta y devuelve [marca para el chat, texto para Claude]. */
async function ejecutar(bloque: Anthropic.Beta.BetaToolUseBlock): Promise<{ marca: string; resultado: string }> {
  const e = bloque.input as { prompt?: string; aspecto?: string; segundos?: number };
  const prompt = (e.prompt ?? "").trim();
  if (!prompt) throw new Error("Falta el prompt.");
  if (bloque.name === "generar_imagen") {
    const aspecto = (ASPECTOS_IMAGEN as readonly string[]).includes(e.aspecto ?? "") ? e.aspecto! : "1:1";
    const nombre = await generarImagen(prompt, aspecto);
    return { marca: `[[imagen:/api/media/${nombre}]]`, resultado: "Imagen creada y ya visible en el chat." };
  }
  if (bloque.name === "generar_video") {
    const aspecto = e.aspecto === "9:16" ? "9:16" : "16:9";
    const segundos = e.segundos === 4 || e.segundos === 6 ? e.segundos : 8;
    const nombre = await generarVideo(prompt, aspecto, segundos);
    return { marca: `[[video:/api/media/${nombre}]]`, resultado: "Video creado y ya visible en el chat." };
  }
  throw new Error(`Herramienta desconocida: ${bloque.name}`);
}

const AVISO_HERRAMIENTA: Record<string, string> = {
  generar_imagen: "🎨 Creando la imagen…",
  generar_video: "🎬 Creando el video (tarda unos minutos)…",
};

export async function POST(req: Request) {
  const body = (await req.json()) as { agentId?: string; messages?: { role: string; content: string }[] };
  const c = leerConfig();

  // Elegir cerebro: Claude en Vertex si hay cuenta de servicio (salvo que en Ajustes se elija la llave).
  const vertex = cuentaVertex();
  const usarVertex = Boolean(vertex) && (c.cerebro ?? "vertex") === "vertex";
  const client = usarVertex ? claudeEnVertex() : c.anthropicKey ? new Anthropic({ apiKey: c.anthropicKey }) : null;
  if (!client) {
    return Response.json({ error: "Configura Vertex o la llave de Claude en ⚙ Ajustes para darle cerebro a los agentes." }, { status: 412 });
  }
  const conMedios = Boolean(vertex);

  const system = systemPrompt(body.agentId ?? "", conMedios);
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

  const modelo = c.anthropicModel || MODELO_POR_DEFECTO;
  const abrir = () =>
    client.beta.messages.stream({
      model: modelo,
      max_tokens: 64000,
      output_config: { effort: "low" },
      // En la API de Claude, si el modelo declina por política se reintenta solo con
      // el modelo de respaldo. Vertex no ofrece este parámetro.
      ...(usarVertex ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }),
      system,
      messages: conversacion,
      ...(conMedios ? { tools: HERRAMIENTAS } : {}),
    });

  const enc = new TextEncoder();
  let actual: ReturnType<typeof abrir> | null = null;
  const salida = new ReadableStream<Uint8Array>({
    async start(ctrl) {
      const escribir = (t: string) => ctrl.enqueue(enc.encode(t));
      try {
        for (let vuelta = 0; vuelta < MAX_VUELTAS; vuelta++) {
          const stream = abrir();
          actual = stream;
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
            escribir(`\n\n${AVISO_HERRAMIENTA[bloque.name] ?? "Trabajando…"}\n`);
            try {
              const { marca, resultado } = await ejecutar(bloque);
              escribir(`${marca}\n\n`);
              resultados.push({ type: "tool_result", tool_use_id: bloque.id, content: resultado });
            } catch (error) {
              const msg = error instanceof Error ? error.message : "No se pudo.";
              escribir(`[${msg}]\n\n`);
              resultados.push({ type: "tool_result", tool_use_id: bloque.id, content: msg, is_error: true });
            }
          }
          conversacion.push({ role: "user", content: resultados });
        }
      } catch (error) {
        let msg = "No pude conectar con mi cerebro.";
        if (error instanceof Anthropic.AuthenticationError) msg = usarVertex ? "Vertex rechazó la cuenta de servicio. Revísala en ⚙ Ajustes." : "La llave de Claude no es válida. Revísala en ⚙ Ajustes.";
        else if (error instanceof Anthropic.RateLimitError) msg = usarVertex ? "Vertex no tiene cuota disponible para Claude (límite de uso). Pide más cuota en Google Cloud o prueba en un momento." : "Estoy saturado (límite de uso). Prueba en un momento.";
        else if (error instanceof Anthropic.APIError) msg = `Error de ${usarVertex ? "Claude en Vertex" : "la API de Claude"} (${error.status}).`;
        escribir(`\n\n[${msg}]`);
      } finally {
        ctrl.close();
      }
    },
    cancel() {
      actual?.abort();
    },
  });

  return new Response(salida, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache" } });
}
