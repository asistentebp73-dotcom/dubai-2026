import { asignarAgenteVoz } from "@/lib/config";
import { eleven, respuestaError } from "@/lib/eleven";
import { buscarAgente } from "@/app/agentes-pymia/equipo";

/**
 * Crea en ElevenLabs el agente de voz de un agente de la oficina y se lo
 * asigna. El prompt, el saludo y la voz vienen del panel del chat.
 */
export async function POST(req: Request) {
  const b = (await req.json()) as { agenteId?: string; voiceId?: string; primerMensaje?: string; prompt?: string };
  const t = buscarAgente(b.agenteId ?? "");
  if (!t) return Response.json({ error: "Agente desconocido." }, { status: 400 });
  const prompt = (b.prompt ?? "").trim();
  if (!prompt) return Response.json({ error: "Faltan las instrucciones del agente." }, { status: 400 });
  if (!b.voiceId) return Response.json({ error: "Elige una voz." }, { status: 400 });

  try {
    const creado = await eleven<{ agent_id: string }>("/v1/convai/agents/create", {
      method: "POST",
      body: JSON.stringify({
        name: `${t.name} · PYMIA.LAT HQ`,
        tags: ["pymia-hq"],
        conversation_config: {
          agent: {
            first_message: (b.primerMensaje ?? "").trim(),
            language: "es",
            prompt: { prompt },
          },
          // Flash v2.5: multilingüe y de baja latencia, el indicado para conversar en español.
          tts: { voice_id: b.voiceId, model_id: "eleven_flash_v2_5" },
        },
      }),
    });
    asignarAgenteVoz(t.id, creado.agent_id);
    return Response.json({ elevenAgentId: creado.agent_id, nombre: `${t.name} · PYMIA.LAT HQ` });
  } catch (e) {
    return respuestaError(e);
  }
}
