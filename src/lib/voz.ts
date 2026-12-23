import { cuentaVertex } from "@/lib/vertex";

/**
 * La voz de los agentes con Gemini TTS en Vertex (créditos de Google, no ElevenLabs).
 * La respuesta se parte en tramos cortos: el primero sale enseguida y, mientras
 * suena, el navegador ya pide el siguiente. Cada tramo vuelve como WAV.
 * Precio aproximado: US$ 10 por millón de tokens de audio (25 por segundo):
 * una respuesta de 30 s cuesta menos de un centavo.
 */

export const MODELO_VOZ = "gemini-2.5-flash-tts";
const MAX_TEXTO = 1500;

/** Mujeres de la oficina (por su figura); el resto, voz masculina. */
const MUJERES = new Set(["diana", "venus", "minerva", "athena", "clio", "demeter", "hestia", "temis", "prova", "lumina", "eunomia"]);
const PROPIAS: Record<string, string> = { diana: "Sulafat", venus: "Kore", minerva: "Erinome", athena: "Gacrux", orion: "Charon" };
const FEMENINAS = ["Despina", "Leda", "Vindemiatrix", "Callirrhoe", "Autonoe"];
const MASCULINAS = ["Orus", "Iapetus", "Schedar", "Alnilam", "Achird", "Sadaltager"];

function hash(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

export function vozDe(agente: string): string {
  if (PROPIAS[agente]) return PROPIAS[agente];
  const lista = MUJERES.has(agente) ? FEMENINAS : MASCULINAS;
  return lista[hash(agente) % lista.length];
}

/** Lo que no se lee: marcas del chat, enlaces largos, emojis y viñetas. */
export function textoParaLeer(texto: string): string {
  return texto
    .replace(/\[\[[^\]]*\]\]/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/https?:\/\/(?:www\.)?pymia\.lat\/?\S*/gi, "pymia punto lat")
    .replace(/https?:\/\/\S+/gi, "el enlace del chat")
    .replace(/[*_#`>]/g, "")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/\p{Extended_Pictographic}|\uFE0F/gu, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n")
    .trim()
    .slice(0, MAX_TEXTO);
}

/** Tramos por oraciones: el primero, una frase corta (cuanto más corto, antes empieza a sonar); los demás, de hasta ~260 caracteres. */
export function partirParaVoz(texto: string): string[] {
  const limpio = textoParaLeer(texto);
  if (!limpio) return [];
  const oraciones = limpio.match(/[^.!?¿¡\n]*[.!?\n]+|[^.!?\n]+$/g)?.map((s) => s.trim()).filter(Boolean) ?? [limpio];
  const partes: string[] = [];
  let actual = "";
  for (const o of oraciones) {
    const tope = partes.length === 0 ? 70 : 260;
    if (actual && (actual + " " + o).length > tope) {
      partes.push(actual);
      actual = o;
    } else actual = actual ? `${actual} ${o}` : o;
  }
  if (actual) partes.push(actual);
  return partes.slice(0, 8);
}

/** PCM de 16 bits a WAV (Gemini devuelve audio/L16 a 24 kHz, mono). */
function wav(pcm: Buffer, rate = 24000): Buffer {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write("WAVE", 8);
  h.write("fmt ", 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

export class ErrorVoz extends Error {
  constructor(public status: number, mensaje: string) {
    super(mensaje);
  }
}

/** Un tramo leído por la voz del agente, como WAV. */
export async function leerConGemini(tramo: string, agente: string): Promise<Buffer> {
  const cuenta = cuentaVertex();
  if (!cuenta) throw new ErrorVoz(503, "La voz no está disponible en este momento.");
  const { token } = await (await cuenta.auth.getClient()).getAccessToken();
  if (!token) throw new ErrorVoz(503, "La voz no está disponible en este momento.");
  const url = `https://aiplatform.googleapis.com/v1/projects/${cuenta.project}/locations/global/publishers/google/models/${MODELO_VOZ}:generateContent`;
  const r = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: `Leé en voz alta, con tono cálido, cercano y profesional, en español rioplatense, con voseo: ${tramo}` }] }],
      generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: vozDe(agente) } } } },
    }),
    signal: AbortSignal.timeout(45_000),
  });
  if (!r.ok) throw new ErrorVoz(r.status === 429 ? 429 : 502, r.status === 429 ? "La voz está ocupada. Probá de nuevo en un momento." : "No se pudo generar la voz.");
  const j = (await r.json()) as { candidates?: { content?: { parts?: { inlineData?: { mimeType?: string; data?: string } }[] } }[] };
  const dato = j.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
  if (!dato?.data) throw new ErrorVoz(502, "No se pudo generar la voz.");
  const rate = Number(/rate=(\d+)/.exec(dato.mimeType ?? "")?.[1] ?? 24000);
  return wav(Buffer.from(dato.data, "base64"), rate);
}

export function respuestaWav(audio: Buffer, partes: number): Response {
  return new Response(new Uint8Array(audio), { headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store", "X-Partes": String(partes) } });
}

/**
 * La última respuesta de cada visitante, para leerla en voz alta. La visita no
 * manda texto a la voz: solo puede escuchar lo que su agente le acaba de decir,
 * y cada tramo una sola vez. Así nadie usa la oficina como lector de textos gratis.
 */
interface Pendiente {
  agente: string;
  partes: string[];
  servidas: Set<number>;
  vence: number;
}
const g = globalThis as unknown as { __pymiaVozVisita?: Map<string, Pendiente> };
const pendientes = (g.__pymiaVozVisita ??= new Map());

export function guardarParaVoz(visitante: string, agente: string, texto: string) {
  const ahora = Date.now();
  if (pendientes.size > 2000) for (const [k, p] of pendientes) if (p.vence < ahora || pendientes.size > 1500) pendientes.delete(k);
  const partes = partirParaVoz(texto);
  if (partes.length) pendientes.set(visitante, { agente, partes, servidas: new Set(), vence: ahora + 10 * 60_000 });
  else pendientes.delete(visitante);
}

/** El tramo `parte` de la última respuesta del visitante (null si no hay o ya lo escuchó). */
export function tramoDeVisita(visitante: string, parte: number): { agente: string; tramo: string; partes: number } | null {
  const p = pendientes.get(visitante);
  if (!p || p.vence < Date.now() || !Number.isInteger(parte) || parte < 0 || parte >= p.partes.length || p.servidas.has(parte)) return null;
  p.servidas.add(parte);
  return { agente: p.agente, tramo: p.partes[parte], partes: p.partes.length };
}
