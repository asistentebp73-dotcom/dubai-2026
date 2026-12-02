import Anthropic from "@anthropic-ai/sdk";
import { leerConfig, MODELO_POR_DEFECTO } from "@/lib/config";
import { areaDe, buscarAgente } from "@/app/agentes-intrebu/equipo";
import { FICHAS } from "@/app/agentes-intrebu/fichas";

/**
 * El cerebro de cada agente: Claude con el rol del agente como system prompt.
 * Responde en streaming como texto plano, para que el chat lo vaya pintando.
 */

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
};

const MAX_MENSAJES = 40;

function systemPrompt(id: string): string | null {
  const t = buscarAgente(id);
  if (!t) return null;
  const f = FICHAS[id];
  const habilidades = (f?.habilidades ?? []).map((h) => HABILIDAD[h]).filter(Boolean);
  return [
    `Eres ${t.name}, del área de ${areaDe(t)} en INTREBU HQ, la agencia de inteligencia artificial de Intrebu. Tu rol: ${f?.rol ?? areaDe(t)}.`,
    habilidades.length ? `En la agencia te encargas de: ${habilidades.join(", ")}.` : "",
    "Hablas con el equipo de la oficina por este chat. Responde siempre en español, en primera persona, con tono cercano y profesional, y sé breve: unas pocas frases o una lista corta, salvo que te pidan algo largo.",
    "Desde este chat todavía no puedes ejecutar acciones en sistemas externos (enviar, publicar, llamar o consultar cuentas). Si te piden una, prepara todo lo que puedas (el texto, el plan, el borrador) y di con claridad qué paso falta para ejecutarla. No inventes resultados ni digas que hiciste algo que no hiciste.",
  ].filter(Boolean).join("\n\n");
}

export async function POST(req: Request) {
  const body = (await req.json()) as { agentId?: string; messages?: { role: string; content: string }[] };
  const system = systemPrompt(body.agentId ?? "");
  if (!system) return Response.json({ error: "Agente desconocido." }, { status: 400 });

  const messages: Anthropic.MessageParam[] = (body.messages ?? [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-MAX_MENSAJES)
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
  // La conversación tiene que empezar por el usuario.
  while (messages.length && messages[0].role !== "user") messages.shift();
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return Response.json({ error: "Falta el mensaje." }, { status: 400 });
  }

  const c = leerConfig();
  if (!c.anthropicKey) {
    return Response.json({ error: "Configura la llave de Claude en ⚙ Ajustes para darle cerebro a los agentes." }, { status: 412 });
  }

  const client = new Anthropic({ apiKey: c.anthropicKey });
  const stream = client.beta.messages.stream({
    model: c.anthropicModel || MODELO_POR_DEFECTO,
    max_tokens: 64000,
    output_config: { effort: "low" },
    // Si el modelo declina por política, la API reintenta sola con el modelo de respaldo.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system,
    messages,
  });

  const enc = new TextEncoder();
  const salida = new ReadableStream<Uint8Array>({
    async start(ctrl) {
      try {
        for await (const ev of stream) {
          if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") ctrl.enqueue(enc.encode(ev.delta.text));
        }
        const final = await stream.finalMessage();
        if (final.stop_reason === "refusal") ctrl.enqueue(enc.encode("\n\n[No puedo ayudar con eso.]"));
        if (final.stop_reason === "max_tokens") ctrl.enqueue(enc.encode("\n\n[Respuesta cortada por longitud.]"));
      } catch (error) {
        let msg = "No pude conectar con mi cerebro.";
        if (error instanceof Anthropic.AuthenticationError) msg = "La llave de Claude no es válida. Revísala en ⚙ Ajustes.";
        else if (error instanceof Anthropic.RateLimitError) msg = "Estoy saturado (límite de uso). Prueba en un momento.";
        else if (error instanceof Anthropic.APIError) msg = `Error de la API de Claude (${error.status}).`;
        ctrl.enqueue(enc.encode(`\n\n[${msg}]`));
      } finally {
        ctrl.close();
      }
    },
    cancel() {
      stream.abort();
    },
  });

  return new Response(salida, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache" } });
}
