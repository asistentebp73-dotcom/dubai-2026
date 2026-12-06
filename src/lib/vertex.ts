import fs from "fs";
import path from "path";
import crypto from "crypto";
import { GoogleAuth } from "google-auth-library";
import { AnthropicVertex } from "@anthropic-ai/vertex-sdk";
import { leerConfig } from "@/lib/config";

/**
 * Vertex AI (Google Cloud): el cerebro de la oficina (Claude en Vertex) y la
 * fábrica de imágenes (Gemini 2.5 Flash Image, "Nano Banana") y videos (Veo 3.1).
 *
 * La cuenta de servicio se lee desde la ruta guardada en Ajustes (`vertexKeyFile`):
 * el archivo de la llave nunca se copia al proyecto.
 */

export const REGION_CLAUDE_POR_DEFECTO = "global";
const MODELO_IMAGEN = "gemini-2.5-flash-image";
const MODELO_VIDEO = "veo-3.1-fast-generate-001";
const REGION_VIDEO = "us-central1";

/** Carpeta de lo generado: fuera de git y de /public (lo sirve /api/media). */
export const DIR_GENERADOS = path.join(process.cwd(), ".data", "generados");

interface Cuenta {
  keyFile: string;
  project: string;
  auth: GoogleAuth;
}

let cache: Cuenta | null = null;

/** La cuenta de servicio de Vertex configurada, o null si no hay (o no existe el archivo). */
export function cuentaVertex(): Cuenta | null {
  const keyFile = leerConfig().vertexKeyFile;
  if (!keyFile || !fs.existsSync(keyFile)) return null;
  if (cache?.keyFile === keyFile) return cache;
  let project: string;
  try {
    project = (JSON.parse(fs.readFileSync(keyFile, "utf8")) as { project_id?: string }).project_id ?? "";
  } catch {
    return null;
  }
  if (!project) return null;
  const auth = new GoogleAuth({ keyFile, scopes: ["https://www.googleapis.com/auth/cloud-platform"] });
  cache = { keyFile, project, auth };
  return cache;
}

/** Cliente de Claude en Vertex (misma interfaz que el SDK de Anthropic). */
export function claudeEnVertex(): AnthropicVertex | null {
  const cuenta = cuentaVertex();
  if (!cuenta) return null;
  const region = leerConfig().vertexRegion || REGION_CLAUDE_POR_DEFECTO;
  return new AnthropicVertex({ projectId: cuenta.project, region, googleAuth: cuenta.auth });
}

async function cabeceras(cuenta: Cuenta) {
  const { token } = await (await cuenta.auth.getClient()).getAccessToken();
  if (!token) throw new Error("Vertex no devolvió un token de acceso.");
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

function urlModelo(cuenta: Cuenta, modelo: string, region: string) {
  const host = region === "global" ? "aiplatform.googleapis.com" : `${region}-aiplatform.googleapis.com`;
  return `https://${host}/v1/projects/${cuenta.project}/locations/${region}/publishers/google/models/${modelo}`;
}

function guardar(datosBase64: string, extension: "png" | "mp4"): string {
  fs.mkdirSync(DIR_GENERADOS, { recursive: true });
  const nombre = `${new Date().toISOString().slice(0, 10)}-${crypto.randomUUID().slice(0, 8)}.${extension}`;
  fs.writeFileSync(path.join(DIR_GENERADOS, nombre), Buffer.from(datosBase64, "base64"));
  return nombre;
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const ASPECTOS_IMAGEN = ["1:1", "16:9", "9:16", "4:5", "3:4", "4:3"] as const;

/** Genera una imagen y devuelve el nombre del archivo guardado en DIR_GENERADOS. */
export async function generarImagen(prompt: string, aspecto: string): Promise<string> {
  const cuenta = cuentaVertex();
  if (!cuenta) throw new Error("Vertex no está configurado.");
  const cuerpo = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: aspecto } },
  };
  for (let intento = 0; intento < 4; intento++) {
    const r = await fetch(`${urlModelo(cuenta, MODELO_IMAGEN, "global")}:generateContent`, {
      method: "POST",
      headers: await cabeceras(cuenta),
      body: JSON.stringify(cuerpo),
    });
    if (r.status === 429 || r.status === 503) {
      await espera(15_000 * (intento + 1));
      continue;
    }
    if (!r.ok) throw new Error(`Vertex respondió ${r.status} al generar la imagen.`);
    const j = (await r.json()) as { candidates?: { content?: { parts?: { inlineData?: { data: string } }[] } }[] };
    for (const c of j.candidates ?? []) {
      for (const p of c.content?.parts ?? []) if (p.inlineData?.data) return guardar(p.inlineData.data, "png");
    }
    throw new Error("Vertex no devolvió imagen (probablemente la filtró). Reformula el pedido.");
  }
  throw new Error("Vertex está saturado. Prueba en un momento.");
}

/** Genera un video corto (sin audio) y devuelve el nombre del archivo. Tarda de 1 a 4 minutos. */
export async function generarVideo(prompt: string, aspecto: "16:9" | "9:16", segundos: 4 | 6 | 8): Promise<string> {
  const cuenta = cuentaVertex();
  if (!cuenta) throw new Error("Vertex no está configurado.");
  const base = urlModelo(cuenta, MODELO_VIDEO, REGION_VIDEO);
  const cuerpo = {
    instances: [{ prompt }],
    parameters: {
      aspectRatio: aspecto,
      durationSeconds: segundos,
      sampleCount: 1,
      generateAudio: false,
      resolution: "720p",
      negativePrompt: "text, captions, watermark, logos, flicker",
    },
  };
  let operacion = "";
  for (let intento = 0; intento < 4 && !operacion; intento++) {
    const r = await fetch(`${base}:predictLongRunning`, { method: "POST", headers: await cabeceras(cuenta), body: JSON.stringify(cuerpo) });
    if (r.status === 429) {
      await espera(30_000 * (intento + 1));
      continue;
    }
    if (!r.ok) throw new Error(`Vertex respondió ${r.status} al iniciar el video.`);
    operacion = ((await r.json()) as { name: string }).name;
  }
  if (!operacion) throw new Error("Vertex está saturado. Prueba en un momento.");

  // Hasta 8 minutos de espera, consultando cada 10 segundos.
  for (let i = 0; i < 48; i++) {
    await espera(10_000);
    const r = await fetch(`${base}:fetchPredictOperation`, {
      method: "POST",
      headers: await cabeceras(cuenta),
      body: JSON.stringify({ operationName: operacion }),
    });
    if (!r.ok) continue;
    const j = (await r.json()) as { done?: boolean; error?: { message?: string }; response?: { videos?: { bytesBase64Encoded?: string }[] } };
    if (!j.done) continue;
    if (j.error) throw new Error(`Vertex no pudo generar el video: ${j.error.message ?? "error desconocido"}.`);
    const video = j.response?.videos?.[0]?.bytesBase64Encoded;
    if (!video) throw new Error("Vertex no devolvió video (probablemente lo filtró). Reformula el pedido.");
    return guardar(video, "mp4");
  }
  throw new Error("El video tardó demasiado. Prueba de nuevo más tarde.");
}
