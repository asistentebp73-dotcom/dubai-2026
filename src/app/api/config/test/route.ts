import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { leerConfig, MODELO_POR_DEFECTO } from "@/lib/config";

/**
 * Prueba una llave sin gastar créditos: cada servicio tiene una lectura barata
 * que solo responde 200 con una llave válida. Si el cuerpo trae `llave`, se
 * prueba esa (para validar antes de guardar); si no, la guardada.
 */
type Servicio = "anthropic" | "eleven" | "composio";
type Resultado = { ok: boolean; mensaje: string };

async function probarAnthropic(llave: string, modelo: string): Promise<Resultado> {
  const client = new Anthropic({ apiKey: llave, maxRetries: 0, timeout: 15_000 });
  try {
    const m = await client.models.retrieve(modelo);
    return { ok: true, mensaje: `Conectado. Cerebro: ${m.display_name}` };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) return { ok: false, mensaje: "La llave no es válida (401)." };
    if (error instanceof Anthropic.PermissionDeniedError) return { ok: false, mensaje: "La llave no tiene permiso para este modelo (403)." };
    if (error instanceof Anthropic.NotFoundError) return { ok: false, mensaje: `La llave funciona, pero el modelo ${modelo} no está disponible para ella.` };
    if (error instanceof Anthropic.RateLimitError) return { ok: false, mensaje: "Límite de uso alcanzado (429). Prueba en un momento." };
    if (error instanceof Anthropic.APIError) return { ok: false, mensaje: `Error de la API (${error.status}).` };
    return { ok: false, mensaje: "No se pudo conectar con Anthropic." };
  }
}

async function probarEleven(llave: string, voz?: string): Promise<Resultado> {
  const h = { "xi-api-key": llave };
  const r = await fetch("https://api.elevenlabs.io/v1/user/subscription", { headers: h });
  let detalle = "";
  if (r.ok) {
    const s = (await r.json()) as { tier?: string; character_count?: number; character_limit?: number };
    if (s.character_limit) detalle = ` Plan ${s.tier ?? "?"}: ${s.character_count ?? 0} de ${s.character_limit} caracteres usados.`;
  } else if (r.status === 401) {
    // Una llave con permisos acotados puede no leer la cuenta pero sí las voces.
    const v = await fetch("https://api.elevenlabs.io/v1/voices", { headers: h });
    if (!v.ok) return { ok: false, mensaje: `La llave no es válida (${v.status}).` };
  } else {
    return { ok: false, mensaje: `ElevenLabs respondió ${r.status}.` };
  }
  if (voz) {
    const v = await fetch(`https://api.elevenlabs.io/v1/voices/${encodeURIComponent(voz)}`, { headers: h });
    if (!v.ok) return { ok: false, mensaje: `La llave funciona, pero la voz ${voz} no existe en esta cuenta.` };
    const j = (await v.json()) as { name?: string };
    detalle += ` Voz: ${j.name ?? voz}.`;
  }
  return { ok: true, mensaje: `Conectado.${detalle}` };
}

async function probarComposio(llave: string): Promise<Resultado> {
  const r = await fetch("https://backend.composio.dev/api/v3/connected_accounts?limit=50", { headers: { "x-api-key": llave } });
  if (r.status === 401 || r.status === 403) return { ok: false, mensaje: `La llave no es válida (${r.status}).` };
  if (!r.ok) return { ok: false, mensaje: `Composio respondió ${r.status}.` };
  const j = (await r.json()) as { items?: unknown[]; total_items?: number };
  const n = j.total_items ?? j.items?.length ?? 0;
  return { ok: true, mensaje: `Conectado. ${n} cuenta${n === 1 ? "" : "s"} conectada${n === 1 ? "" : "s"}.` };
}

export async function POST(req: Request) {
  const body = (await req.json()) as { servicio?: Servicio; llave?: string; modelo?: string; voz?: string };
  const c = leerConfig();
  const llaveDe: Record<Servicio, string | undefined> = { anthropic: c.anthropicKey, eleven: c.elevenKey, composio: c.composioKey };
  if (!body.servicio || !(body.servicio in llaveDe)) return NextResponse.json({ ok: false, mensaje: "Servicio desconocido." }, { status: 400 });
  const llave = body.llave?.trim() || llaveDe[body.servicio];
  if (!llave) return NextResponse.json({ ok: false, mensaje: "Falta la llave." });

  try {
    let res: Resultado;
    if (body.servicio === "anthropic") res = await probarAnthropic(llave, body.modelo?.trim() || c.anthropicModel || MODELO_POR_DEFECTO);
    else if (body.servicio === "eleven") res = await probarEleven(llave, body.voz?.trim() ?? c.elevenVoz);
    else res = await probarComposio(llave);
    return NextResponse.json(res);
  } catch {
    return NextResponse.json({ ok: false, mensaje: "No se pudo conectar con el servicio." });
  }
}
