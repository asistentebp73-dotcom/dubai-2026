import { leerConfig, VOZ_POR_DEFECTO } from "@/lib/config";
import { FICHAS } from "@/app/agentes-intrebu/fichas";

/**
 * La voz de los agentes: ElevenLabs lee la respuesta con la voz de cada uno
 * (la de su ficha) o, si no tiene, con la voz por defecto de los ajustes.
 */
const MAX_CARACTERES = 2500;

export async function POST(req: Request) {
  const { agentId, text } = (await req.json()) as { agentId?: string; text?: string };
  const c = leerConfig();
  if (!c.elevenKey) return Response.json({ error: "Configura la llave de ElevenLabs en ⚙ Ajustes." }, { status: 412 });
  const texto = (text ?? "").replace(/\[[^\]]*\]/g, "").trim().slice(0, MAX_CARACTERES);
  if (!texto) return Response.json({ error: "No hay texto." }, { status: 400 });

  const voces = [FICHAS[agentId ?? ""]?.vozId, c.elevenVoz, VOZ_POR_DEFECTO].filter((v): v is string => Boolean(v));
  // La voz de la ficha puede no existir en esta cuenta: se prueba la siguiente.
  for (const voz of [...new Set(voces)]) {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voz)}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": c.elevenKey, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({ text: texto, model_id: "eleven_multilingual_v2" }),
    });
    if (r.ok) return new Response(r.body, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
    if (r.status === 401) return Response.json({ error: "La llave de ElevenLabs no es válida." }, { status: 401 });
    if (r.status !== 404 && r.status !== 400) return Response.json({ error: `ElevenLabs respondió ${r.status}.` }, { status: 502 });
  }
  return Response.json({ error: "Ninguna voz disponible en esta cuenta." }, { status: 404 });
}
