import { cuentaVertex } from "@/lib/vertex";

/**
 * Gemini en Vertex AI como cerebro de los agentes: conversación en streaming
 * con las mismas herramientas que Claude (imágenes, videos, derivar, equipos).
 *
 * Gemini 3 firma sus llamadas a herramientas (thoughtSignature): el turno del
 * modelo se devuelve tal cual llegó, con las firmas, o la API lo rechaza.
 */

export interface Herramienta {
  name: string;
  description?: string;
  input_schema: unknown;
}

export interface MensajeChat {
  role: "user" | "assistant";
  content: string;
}

interface Parte {
  text?: string;
  thought?: boolean;
  functionCall?: { name: string; args?: Record<string, unknown> };
  functionResponse?: { name: string; response: Record<string, unknown> };
  thoughtSignature?: string;
}
interface Turno {
  role: "user" | "model";
  parts: Parte[];
}

export class ErrorGemini extends Error {
  constructor(
    public status: number,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

const MAX_SALIDA = 16_000;

/** El esquema JSON de las herramientas, en el subconjunto que acepta Gemini. */
function esquema(s: unknown): unknown {
  if (Array.isArray(s)) return s.map(esquema);
  if (!s || typeof s !== "object") return s;
  const fuera: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(s)) {
    if (k === "additionalProperties" || k === "strict") continue;
    // Gemini solo admite enum de textos: un enum de números se omite (la descripción lo dice).
    if (k === "enum" && Array.isArray(v) && v.some((x) => typeof x !== "string")) continue;
    fuera[k] = esquema(v);
  }
  return fuera;
}

function declarar(h: Herramienta[]) {
  return h.length ? [{ functionDeclarations: h.map((x) => ({ name: x.name, description: x.description, parameters: esquema(x.input_schema) })) }] : undefined;
}

async function llamar(modelo: string, metodo: string, cuerpo: unknown, signal?: AbortSignal) {
  const cuenta = cuentaVertex();
  if (!cuenta) throw new ErrorGemini(412, "Vertex no está configurado.");
  const { token } = await (await cuenta.auth.getClient()).getAccessToken();
  if (!token) throw new ErrorGemini(401, "Vertex no devolvió un token de acceso.");
  const url = `https://aiplatform.googleapis.com/v1/projects/${cuenta.project}/locations/global/publishers/google/models/${modelo}:${metodo}`;
  const r = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(cuerpo),
    signal,
  });
  if (!r.ok) {
    const j = (await r.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new ErrorGemini(r.status, j.error?.message ?? `Vertex respondió ${r.status}.`);
  }
  return r;
}

/** Una respuesta corta, sin herramientas ni streaming (los expertos que convoca ORION). */
export async function preguntarGemini(modelo: string, system: string, pregunta: string): Promise<string> {
  const r = await llamar(modelo, "generateContent", {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: [{ text: pregunta }] }],
    generationConfig: { maxOutputTokens: MAX_SALIDA },
  });
  const j = (await r.json()) as { candidates?: { content?: { parts?: Parte[] } }[] };
  return (j.candidates?.[0]?.content?.parts ?? [])
    .filter((p) => p.text && !p.thought)
    .map((p) => p.text)
    .join("");
}

/** Una respuesta en JSON con la forma que pide `schema` (sin herramientas). */
export async function jsonGemini<T>(modelo: string, system: string, pregunta: string, schema: unknown): Promise<T> {
  for (let intento = 0; intento < 2; intento++) {
    const r = await llamar(modelo, "generateContent", {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: pregunta }] }],
      generationConfig: { maxOutputTokens: MAX_SALIDA, responseMimeType: "application/json", responseSchema: esquema(schema) },
    });
    const j = (await r.json()) as { candidates?: { content?: { parts?: Parte[] }; finishReason?: string }[] };
    const c = j.candidates?.[0];
    if (c?.finishReason === "SAFETY" || c?.finishReason === "PROHIBITED_CONTENT") throw new ErrorGemini(422, "Gemini no quiso escribir sobre ese tema.");
    const texto = (c?.content?.parts ?? [])
      .filter((p) => p.text && !p.thought)
      .map((p) => p.text)
      .join("");
    try {
      return JSON.parse(texto) as T;
    } catch {
      // Cortado o mal formado: un reintento.
    }
  }
  throw new ErrorGemini(502, "Gemini devolvió una respuesta incompleta. Probá de nuevo.");
}

export interface Fuente {
  titulo: string;
  url: string;
}

/**
 * Una respuesta que se apoya en búsquedas de Google (grounding): devuelve el
 * texto y las páginas que consultó, para que el dueño pueda verificarlas.
 */
export async function investigarGemini(modelo: string, system: string, pregunta: string): Promise<{ texto: string; fuentes: Fuente[]; busquedas: string[] }> {
  const r = await llamar(modelo, "generateContent", {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: [{ text: pregunta }] }],
    tools: [{ googleSearch: {} }],
    generationConfig: { maxOutputTokens: MAX_SALIDA },
  });
  const j = (await r.json()) as {
    candidates?: {
      content?: { parts?: Parte[] };
      finishReason?: string;
      groundingMetadata?: { webSearchQueries?: string[]; groundingChunks?: { web?: { title?: string; uri?: string } }[] };
    }[];
  };
  const c = j.candidates?.[0];
  if (c?.finishReason === "SAFETY" || c?.finishReason === "PROHIBITED_CONTENT") throw new ErrorGemini(422, "Gemini no quiso escribir sobre ese tema.");
  const texto = (c?.content?.parts ?? [])
    .filter((p) => p.text && !p.thought)
    .map((p) => p.text)
    .join("");
  const vistas = new Set<string>();
  const fuentes: Fuente[] = [];
  for (const ch of c?.groundingMetadata?.groundingChunks ?? []) {
    const url = ch.web?.uri;
    if (!url || vistas.has(url)) continue;
    vistas.add(url);
    fuentes.push({ titulo: ch.web?.title || url, url });
  }
  return { texto, fuentes, busquedas: c?.groundingMetadata?.webSearchQueries ?? [] };
}

/**
 * Conversación completa: escribe el texto a medida que llega, ejecuta las
 * herramientas que pida el modelo y le devuelve los resultados, hasta que
 * responde sin pedir más (o se acaban las vueltas).
 */
export async function conversarGemini(op: {
  modelo: string;
  system: string;
  mensajes: MensajeChat[];
  herramientas: Herramienta[];
  maxVueltas: number;
  /** Tope de tokens de cada respuesta (por defecto, 16.000). */
  maxSalida?: number;
  /** Cuánto piensa antes de responder ("low" responde en la mitad del tiempo; sin valor, el nivel por defecto del modelo). */
  pensar?: "low" | "medium" | "high";
  escribir: (t: string) => void;
  ejecutar: (nombre: string, entrada: Record<string, unknown>) => Promise<string>;
  signal?: AbortSignal;
}) {
  const contents: Turno[] = op.mensajes.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
  const tools = declarar(op.herramientas);

  for (let vuelta = 0; vuelta < op.maxVueltas; vuelta++) {
    const r = await llamar(
      op.modelo,
      "streamGenerateContent?alt=sse",
      { systemInstruction: { parts: [{ text: op.system }] }, contents, ...(tools ? { tools } : {}), generationConfig: { maxOutputTokens: op.maxSalida ?? MAX_SALIDA, ...(op.pensar ? { thinkingConfig: { thinkingLevel: op.pensar } } : {}) } },
      op.signal,
    );
    // El turno del modelo, tal cual llega (texto, llamadas y firmas).
    const partes: Parte[] = [];
    let fin = "";
    const lector = r.body!.getReader();
    const dec = new TextDecoder();
    let resto = "";
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      resto += dec.decode(value, { stream: true });
      const lineas = resto.split("\n");
      resto = lineas.pop() ?? "";
      for (const linea of lineas) {
        if (!linea.startsWith("data:")) continue;
        let ev: { candidates?: { content?: { parts?: Parte[] }; finishReason?: string }[] };
        try {
          ev = JSON.parse(linea.slice(5));
        } catch {
          continue;
        }
        const c = ev.candidates?.[0];
        if (c?.finishReason) fin = c.finishReason;
        for (const p of c?.content?.parts ?? []) {
          partes.push(p);
          if (p.text && !p.thought) op.escribir(p.text);
        }
      }
    }

    if (fin === "SAFETY" || fin === "PROHIBITED_CONTENT" || fin === "RECITATION") op.escribir("\n\n[No puedo ayudar con eso.]");
    if (fin === "MAX_TOKENS") op.escribir("\n\n[Respuesta cortada por longitud.]");
    const llamadas = partes.filter((p) => p.functionCall);
    if (!llamadas.length) return;

    contents.push({ role: "model", parts: partes });
    const respuestas: Parte[] = [];
    for (const p of llamadas) {
      const { name, args } = p.functionCall!;
      try {
        respuestas.push({ functionResponse: { name, response: { resultado: await op.ejecutar(name, args ?? {}) } } });
      } catch (e) {
        respuestas.push({ functionResponse: { name, response: { error: e instanceof Error ? e.message : "No se pudo." } } });
      }
    }
    contents.push({ role: "user", parts: respuestas });
  }
}
