import { buscarAgente } from "@/app/agentes-pymia/equipo";
import { quienPide } from "@/lib/acceso";
import { usarVozMiembro } from "@/lib/cupos";
import { ErrorVoz, leerConGemini, partirParaVoz, respuestaWav } from "@/lib/voz";

/**
 * La voz con Gemini para miembros (cupo propio, solo agentes de la torre) y para
 * el dueño cuando ElevenLabs no está o falla. Recibe la respuesta entera y el
 * número de tramo; devuelve ese tramo como WAV y en X-Partes cuántos hay.
 */

export const maxDuration = 60;

export async function POST(req: Request) {
  const quien = quienPide(req);
  if (!quien) return Response.json({ error: "Iniciá sesión" }, { status: 401 });

  let body: { agentId?: unknown; texto?: unknown; parte?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "Pedido inválido." }, { status: 400 });
  }
  const agente = String(body.agentId ?? "");
  if (quien.rol === "miembro" && !buscarAgente(agente)) return Response.json({ error: "Ese agente no atiende a miembros." }, { status: 403 });
  const partes = partirParaVoz(String(body.texto ?? ""));
  const parte = Number(body.parte ?? 0);
  if (!Number.isInteger(parte) || parte < 0 || parte >= partes.length) return Response.json({ error: "No hay nada para leer." }, { status: 404 });
  if (quien.rol === "miembro") {
    const sinCupo = usarVozMiembro(quien.usuario);
    if (sinCupo) return Response.json({ error: sinCupo }, { status: 429 });
  }
  try {
    return respuestaWav(await leerConGemini(partes[parte], agente), partes.length);
  } catch (e) {
    const st = e instanceof ErrorVoz ? e.status : 502;
    return Response.json({ error: e instanceof Error ? e.message : "No se pudo generar la voz." }, { status: st });
  }
}
