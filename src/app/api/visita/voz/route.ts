import { usarVozVisita } from "@/lib/cupos";
import { ErrorVoz, leerConGemini, respuestaWav, tramoDeVisita } from "@/lib/voz";

/**
 * La voz de DIANA y VENUS en la visita. No recibe texto: lee, tramo por tramo,
 * la última respuesta que el chat de la visita le dio a este visitante
 * (src/lib/voz.ts), cada tramo una sola vez. Tope diario en src/lib/cupos.ts.
 */

export const maxDuration = 60;

const COOKIE_VISITA = "pymia_visita";

export async function POST(req: Request) {
  const visitante = (req.headers.get("cookie") ?? "")
    .split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith(`${COOKIE_VISITA}=`))
    ?.slice(COOKIE_VISITA.length + 1);
  if (!visitante || !/^[a-f0-9]{32}$/.test(visitante)) return Response.json({ error: "Sin visita." }, { status: 400 });

  let parte = 0;
  try {
    parte = Number(((await req.json()) as { parte?: unknown }).parte ?? 0);
  } catch {}
  const t = tramoDeVisita(visitante, parte);
  if (!t) return Response.json({ error: "No hay nada para leer." }, { status: 404 });
  // Si la voz se adelantó mientras el agente escribía, ya se contó en el cupo.
  if (parte === 0 && !t.listo) {
    const sinCupo = usarVozVisita();
    if (sinCupo) return Response.json({ error: sinCupo }, { status: 429 });
  }
  try {
    return respuestaWav(await (t.listo ?? leerConGemini(t.tramo, t.agente)), t.partes);
  } catch (e) {
    const st = e instanceof ErrorVoz ? e.status : 502;
    return Response.json({ error: e instanceof Error ? e.message : "No se pudo generar la voz." }, { status: st });
  }
}
