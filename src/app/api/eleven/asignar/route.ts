import { asignarAgenteVoz } from "@/lib/config";
import { eleven, respuestaError } from "@/lib/eleven";
import { buscarAgente } from "@/app/agentes-intrebu/equipo";

/** Asigna a un agente de la oficina un agente de ElevenLabs que ya existe (o lo quita con ""). */
export async function POST(req: Request) {
  const { agenteId, elevenAgentId } = (await req.json()) as { agenteId?: string; elevenAgentId?: string };
  if (!agenteId || !buscarAgente(agenteId)) return Response.json({ error: "Agente desconocido." }, { status: 400 });
  const id = (elevenAgentId ?? "").trim();
  if (!id) {
    asignarAgenteVoz(agenteId, "");
    return Response.json({ elevenAgentId: null, nombre: null });
  }
  try {
    // Se comprueba que exista en la cuenta antes de guardarlo.
    const a = await eleven<{ agent_id: string; name: string }>(`/v1/convai/agents/${encodeURIComponent(id)}`);
    asignarAgenteVoz(agenteId, a.agent_id);
    return Response.json({ elevenAgentId: a.agent_id, nombre: a.name });
  } catch (e) {
    return respuestaError(e);
  }
}
