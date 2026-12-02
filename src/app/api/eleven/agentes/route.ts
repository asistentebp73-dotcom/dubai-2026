import { eleven, respuestaError } from "@/lib/eleven";

/** Los agentes de voz de la cuenta de ElevenLabs, para elegir uno. */
export async function GET() {
  try {
    const j = await eleven<{ agents: { agent_id: string; name: string }[] }>("/v1/convai/agents?page_size=100&sort_by=updated_at&sort_direction=desc");
    return Response.json({ agentes: j.agents.map((a) => ({ id: a.agent_id, nombre: a.name })) });
  } catch (e) {
    return respuestaError(e);
  }
}
