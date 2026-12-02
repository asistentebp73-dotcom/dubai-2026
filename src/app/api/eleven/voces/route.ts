import { eleven, respuestaError } from "@/lib/eleven";

/** Las voces de la cuenta, para elegir con cuál habla un agente nuevo. */
export async function GET() {
  try {
    const j = await eleven<{ voices: { voice_id: string; name: string; category?: string; labels?: Record<string, string> }[] }>("/v1/voices");
    return Response.json({
      voces: j.voices.map((v) => ({
        id: v.voice_id,
        nombre: [v.name, v.labels?.accent, v.labels?.gender].filter(Boolean).join(" · "),
      })),
    });
  } catch (e) {
    return respuestaError(e);
  }
}
