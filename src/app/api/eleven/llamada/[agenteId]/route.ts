import { leerConfig } from "@/lib/config";
import { eleven, ElevenError, respuestaError } from "@/lib/eleven";

/**
 * Credencial temporal para hablar en vivo con el agente de ElevenLabs asignado.
 * La llave se queda en el servidor: el navegador solo recibe un token WebRTC
 * (o, si no hay, una URL firmada para WebSocket) que caduca en minutos.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ agenteId: string }> }) {
  const { agenteId } = await ctx.params;
  const elevenId = leerConfig().agentesVoz?.[agenteId];
  if (!elevenId) return Response.json({ error: "Este agente todavía no tiene agente de voz. Configúralo en ⚙ VOZ." }, { status: 400 });
  const q = `agent_id=${encodeURIComponent(elevenId)}`;
  try {
    try {
      const { token } = await eleven<{ token?: string }>(`/v1/convai/conversation/token?${q}`);
      if (token) return Response.json({ token });
    } catch (e) {
      if (e instanceof ElevenError && (e.status === 401 || e.status === 412)) throw e;
    }
    const { signed_url } = await eleven<{ signed_url?: string }>(`/v1/convai/conversation/get-signed-url?${q}`);
    if (!signed_url) throw new ElevenError("ElevenLabs no devolvió credencial para la llamada.", 502);
    return Response.json({ url: signed_url });
  } catch (e) {
    return respuestaError(e);
  }
}
