import { asignarVozAgente } from "@/lib/config";
import { eleven, respuestaError } from "@/lib/eleven";
import { buscarAgente } from "@/app/agentes-intrebu/equipo";

/** Elige la voz con la que 🔊 lee las respuestas de un agente (o la quita con ""). */
export async function POST(req: Request) {
  const { agenteId, voiceId } = (await req.json()) as { agenteId?: string; voiceId?: string };
  if (!agenteId || !buscarAgente(agenteId)) return Response.json({ error: "Agente desconocido." }, { status: 400 });
  const id = (voiceId ?? "").trim();
  if (!id) {
    asignarVozAgente(agenteId, "");
    return Response.json({ voiceId: null, nombre: null });
  }
  try {
    const v = await eleven<{ voice_id: string; name: string }>(`/v1/voices/${encodeURIComponent(id)}`);
    asignarVozAgente(agenteId, v.voice_id);
    return Response.json({ voiceId: v.voice_id, nombre: v.name });
  } catch (e) {
    return respuestaError(e);
  }
}
