import { leerConfig } from "./config";

/** Llamadas a la API de ElevenLabs con la llave guardada en Ajustes (solo servidor). */
export class ElevenError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function eleven<T>(ruta: string, init: RequestInit = {}): Promise<T> {
  const llave = leerConfig().elevenKey;
  if (!llave) throw new ElevenError("Configura la llave de ElevenLabs en ⚙ Ajustes.", 412);
  const r = await fetch(`https://api.elevenlabs.io${ruta}`, {
    ...init,
    headers: { "xi-api-key": llave, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const d = (j as { detail?: unknown }).detail;
    const msg =
      typeof d === "string" ? d
      : Array.isArray(d) ? d.map((x: { msg?: string }) => x.msg).filter(Boolean).join("; ")
      : (d as { message?: string })?.message;
    if (r.status === 401) throw new ElevenError("La llave de ElevenLabs no es válida o no tiene permiso para agentes.", 401);
    throw new ElevenError(msg || `ElevenLabs respondió ${r.status}.`, r.status);
  }
  return j as T;
}

export function respuestaError(e: unknown) {
  if (e instanceof ElevenError) return Response.json({ error: e.message }, { status: e.status >= 400 && e.status < 600 ? e.status : 502 });
  return Response.json({ error: "No se pudo conectar con ElevenLabs." }, { status: 502 });
}
