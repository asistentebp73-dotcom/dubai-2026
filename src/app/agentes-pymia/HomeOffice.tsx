"use client";

/**
 * El home office: el equipo de redes (HERMES y un especialista por red, que
 * reportan a ATHENA) y EUNOMIA, la asistente de Buenas Prácticas (cliente de
 * Pymia.Lat). Nadie está en la torre: se los llama por videollamada.
 *
 * Pestañas: Equipo, Plan de la semana, Publicaciones, Newsletters y Métricas
 * (con el informe semanal de HERMES y la lectura de ATHENA).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { ASISTENTE_BP, CM, EQUIPO_REDES, especialistaDe } from "@/lib/redes-equipo";
import { mdAHtml } from "./markdown";
import { ChipRed, RedesPublicaciones } from "./RedesPublicaciones";
import { RedesNewsletters } from "./RedesNewsletters";
import { COLOR_RED, fechaCorta, NOMBRE_MARCA, pedir, producirEnVivo, type EstadoRedes, type RedId } from "./redes-cliente";

type Pestana = "equipo" | "plan" | "publicaciones" | "newsletters" | "metricas";
const PESTANAS: [Pestana, string][] = [
  ["equipo", "👥 EQUIPO"],
  ["plan", "🗓 PLAN"],
  ["publicaciones", "📣 PUBLICACIONES"],
  ["newsletters", "📰 NEWSLETTERS"],
  ["metricas", "📈 MÉTRICAS"],
];

interface Trabajo {
  titulo: string;
  avisos: string[];
}

function Tile({ id, grande, estado, onLlamar }: { id: string; grande?: boolean; estado: EstadoRedes | null; onLlamar: (id: string) => void }) {
  const a = [...EQUIPO_REDES, ASISTENTE_BP].find((x) => x.id === id)!;
  const piezas = estado?.piezas.filter((p) => (a.red ? p.red === a.red : false)) ?? [];
  const listas = piezas.filter((p) => p.estado === "lista").length;
  const revision = piezas.filter((p) => p.estado === "revision").length;
  return (
    <button className={`ho-tile${grande ? " ho-tile--grande" : ""}`} onClick={() => onLlamar(id)} title={`Videollamada con ${a.nombre}`} style={a.red ? { ["--red" as string]: COLOR_RED[a.red] } : undefined}>
      <img src={a.foto} alt={`${a.nombre} en su casa`} />
      <span className="ho-tile__vivo">● EN LÍNEA</span>
      {a.red && (
        <span className="ho-tile__red">
          <ChipRed red={a.red} />
        </span>
      )}
      <span className="ho-tile__pie">
        <b>{a.nombre}</b>
        <small>{a.cargo}</small>
        {a.red && (
          <small className="ho-tile__cuenta">
            {listas ? `${listas} lista${listas > 1 ? "s" : ""} para tu OK` : "Sin pendientes"}
            {revision ? ` · ${revision} en revisión` : ""}
          </small>
        )}
      </span>
      <span className="ho-tile__llamar">📹 LLAMAR</span>
    </button>
  );
}

export function HomeOffice({ onClose, onLlamar }: { onClose: () => void; onLlamar: (id: string) => void }) {
  const [pestana, setPestana] = useState<Pestana>("equipo");
  const [estado, setEstado] = useState<EstadoRedes | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [trabajo, setTrabajo] = useState<Trabajo | null>(null);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [cola, setCola] = useState(false);
  const pararRef = useRef(false);

  const cerrarRef = useRef(onClose);
  cerrarRef.current = onClose;
  useEffect(() => {
    pedir<EstadoRedes>("/api/redes").then(setEstado).catch((e) => setError(e.message));
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && cerrarRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const recargar = useCallback(() => pedir<EstadoRedes>("/api/redes").then(setEstado), []);

  /** Una producción en vivo: muestra cada paso y abre la pieza al terminar. */
  const producir = useCallback(
    async (cuerpo: object, titulo: string) => {
      setError(null);
      setTrabajo({ titulo, avisos: [] });
      try {
        const pieza = await producirEnVivo(cuerpo, (aviso) => setTrabajo((t) => (t ? { ...t, avisos: [...t.avisos, aviso] } : t)));
        await recargar();
        setAbierta(pieza.id);
        setPestana("publicaciones");
      } catch (e) {
        setError(e instanceof Error ? e.message : "No se pudo.");
        throw e;
      } finally {
        setTrabajo(null);
      }
    },
    [recargar],
  );

  const accion = async (cuerpo: object, titulo: string, avisos: string[]) => {
    setError(null);
    setTrabajo({ titulo, avisos });
    try {
      setEstado(await pedir<EstadoRedes>("/api/redes", { method: "POST", body: JSON.stringify(cuerpo) }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo.");
    } finally {
      setTrabajo(null);
    }
  };

  const pendientes = estado?.plan?.ideas.filter((i) => !i.pieza) ?? [];
  const producirTodas = async () => {
    setCola(true);
    pararRef.current = false;
    for (const idea of pendientes) {
      if (pararRef.current) break;
      try {
        await producir({ accion: "idea", id: idea.id }, `${especialistaDe(idea.red).nombre} · ${idea.tema}`);
      } catch {
        break;
      }
    }
    setCola(false);
    setPestana("plan");
  };

  const listas = estado?.piezas.filter((p) => p.estado === "lista").length ?? 0;
  const uso = estado?.uso;

  return (
    <div className="modal-fondo pixel-ui" onMouseDown={(e) => e.target === e.currentTarget && !trabajo && onClose()}>
      <div className="chat-2077 ho" role="dialog" aria-label="Home office: equipo de redes">
        <div className="chat-2077__hud">
          <span>
            <b>▶ HOME OFFICE</b> // EQUIPO DE REDES · REPORTA A <b>ATHENA</b>
          </span>
          <span>
            HOY: <b>{uso?.hoy.mensajes ?? 0}</b>/{uso?.limites.mensajes || "∞"} MENSAJES · <b>{uso?.hoy.imagenes ?? 0}</b>/{uso?.limites.imagenes || "∞"} IMÁGENES
          </span>
        </div>
        <div className="chat-2077__header">
          <div>
            <div className="chat-2077__name">Home office</div>
            <div className="chat-2077__role">
              Tu equipo de redes trabaja desde su casa. {listas ? `Tenés ${listas} publicación${listas > 1 ? "es" : ""} lista${listas > 1 ? "s" : ""} para tu OK.` : "Todo lo que llega a vos ya pasó por la revisión de HERMES."}
            </div>
          </div>
          <button className="chat-2077__close" onClick={onClose} aria-label="Cerrar" disabled={!!trabajo}>✕</button>
        </div>

        <div className="ho-pestanas" role="tablist">
          {PESTANAS.map(([id, nombre]) => (
            <button key={id} role="tab" aria-selected={pestana === id} className={pestana === id ? "ho-pestana--on" : ""} onClick={() => setPestana(id)}>
              {nombre}
              {id === "publicaciones" && listas > 0 && <i className="ho-globo">{listas}</i>}
            </button>
          ))}
        </div>

        {trabajo && (
          <div className="ho-trabajo" aria-live="polite">
            <div className="ho-trabajo__titulo">
              <span className="ho-trabajo__punto" /> {trabajo.titulo}
              {cola && (
                <button className="chat-2077__tool" onClick={() => (pararRef.current = true)}>
                  PARAR DESPUÉS DE ESTA
                </button>
              )}
            </div>
            {trabajo.avisos.slice(-4).map((a, i) => (
              <div key={i} className="ho-trabajo__paso">{a}</div>
            ))}
          </div>
        )}
        {error && <div className="ho-error">✕ {error}</div>}
        {estado && !estado.vertex && <div className="ho-error">El equipo trabaja con Gemini en Vertex: configurá la cuenta de servicio en ⚙ Ajustes.</div>}

        <div className="ajustes__lista">
          {!estado && !error && <div className="ho-vacio">Conectando con el equipo…</div>}

          {estado && pestana === "equipo" && (
            <>
              <div className="ho-org">
                <div className="ho-jefa">
                  <img src="/pymia/gente/athena.webp" alt="" />
                  <span>
                    <b>ATHENA</b>
                    <small>Directora de marketing · en la torre (piso 2)</small>
                    <small>Fija la estrategia y recibe el informe semanal de HERMES.</small>
                  </span>
                </div>
                <div className="ho-linea-org" aria-hidden />
                <Tile id={CM.id} grande estado={estado} onLlamar={onLlamar} />
                <div className="ho-linea-org" aria-hidden />
                <div className="ho-grilla">
                  {EQUIPO_REDES.filter((x) => x.red).map((x) => (
                    <Tile key={x.id} id={x.id} estado={estado} onLlamar={onLlamar} />
                  ))}
                </div>
              </div>

              <div className="ajustes__seccion ho-cliente">
                <div className="ajustes__titulo">
                  <span>🤝 Cliente de Pymia.Lat: Buenas Prácticas</span>
                  <small>Consultora · cliente interno</small>
                </div>
                <div className="ho-cliente__cuerpo">
                  <Tile id={ASISTENTE_BP.id} estado={estado} onLlamar={onLlamar} />
                  <div className="ajustes__ayuda">
                    <p>
                      <b>EUNOMIA</b> es tu asistente personal en la consultora y el nexo con Pymia.Lat. Atiende por vos lo que se puede tercerizar: lo resuelve, se lo encarga a un experto de la torre o le pide contenido al equipo de redes.
                    </p>
                    <p>
                      A vos te llega solo lo <b>urgente</b> (plazos regulatorios, clientes en riesgo, plata, firmas del día) o <b>relevante</b> (oportunidades nuevas, propuestas, tu imagen pública), en la 📥 BANDEJA.
                    </p>
                    <button className="ajustes__primario" onClick={() => onLlamar(ASISTENTE_BP.id)}>📹 HABLAR CON EUNOMIA</button>
                  </div>
                </div>
              </div>
            </>
          )}

          {estado && pestana === "plan" && (
            <div className="ho-pub">
              <div className="ajustes__seccion">
                <div className="ajustes__titulo">
                  <span>🗓 Plan de la semana</span>
                  <small>{estado.plan ? `${fechaCorta(estado.plan.desde)} al ${fechaCorta(estado.plan.hasta)}` : "Sin plan"}</small>
                </div>
                <div className="ajustes__ayuda">
                  HERMES arma la semana con un hilo conductor: {Object.entries(estado.ritmo).map(([r, n]) => `${n} en ${estado.redes.find((x) => x.id === r)?.nombre}`).join(", ")}. Cada pieza es nativa de su red. Después producís las que quieras: cada una la investiga y escribe su especialista y la revisa HERMES.
                </div>
                {estado.plan?.enfoque && <p className="ho-enfoque">«{estado.plan.enfoque}»</p>}
                <div className="ajustes__acciones">
                  <button className="ajustes__primario" disabled={!!trabajo || !estado.vertex} onClick={() => void accion({ accion: "plan" }, "HERMES arma el plan de la semana", ["🗓 Revisa tus pilares, tus newsletters y lo ya publicado…"])}>
                    {estado.plan ? "REHACER EL PLAN" : "ARMAR EL PLAN DE ESTA SEMANA"}
                  </button>
                  {pendientes.length > 0 && (
                    <button className="chat-2077__tool" disabled={!!trabajo} onClick={() => void producirTodas()} title="Una por una; podés parar cuando quieras">
                      ▶ PRODUCIR LAS {pendientes.length} PENDIENTES
                    </button>
                  )}
                  <small className="ho-gris">Armar el plan usa 1 mensaje; cada pieza, de 4 a 10 (incluye el chequeo de datos).</small>
                </div>
              </div>
              {estado.plan?.ideas.map((i) => {
                const pieza = i.pieza ? estado.piezas.find((p) => p.id === i.pieza) : undefined;
                const red = estado.redes.find((r) => r.id === i.red);
                return (
                  <div key={i.id} className="ho-idea">
                    <span className="ho-idea__dia">{fechaCorta(i.fecha)}</span>
                    <ChipRed red={i.red as RedId} />
                    <span className="ho-idea__info">
                      <b>{i.tema}</b>
                      <small>
                        {red?.formatos.find((f) => f.id === i.formato)?.nombre} · {NOMBRE_MARCA[i.marca] ?? i.marca} · {especialistaDe(i.red).nombre} — {i.porQue}
                      </small>
                    </span>
                    {pieza ? (
                      <button
                        className="chat-2077__tool ho-ok"
                        onClick={() => {
                          setAbierta(pieza.id);
                          setPestana("publicaciones");
                        }}
                      >
                        VER ({pieza.revisiones.at(-1)?.promedio.toFixed(1) ?? "—"})
                      </button>
                    ) : (
                      <button className="chat-2077__tool" disabled={!!trabajo} onClick={() => void producir({ accion: "idea", id: i.id }, `${especialistaDe(i.red).nombre} · ${i.tema}`).catch(() => {})}>
                        PRODUCIR
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {estado && pestana === "publicaciones" && (
            <RedesPublicaciones estado={estado} onEstado={setEstado} abierta={abierta} setAbierta={setAbierta} producir={(c, t) => producir(c, t).catch(() => {})} trabajando={!!trabajo} />
          )}

          {estado && pestana === "newsletters" && <RedesNewsletters criterios={estado.criterios} notaMinima={estado.notaMinima} trabajando={!!trabajo} setTrabajo={setTrabajo} />}

          {estado && pestana === "metricas" && <Metricas estado={estado} onEstado={setEstado} accion={accion} trabajando={!!trabajo} />}
        </div>
      </div>
    </div>
  );
}

function Metricas({ estado, onEstado, accion, trabajando }: { estado: EstadoRedes; onEstado: (e: EstadoRedes) => void; accion: (c: object, t: string, a: string[]) => Promise<void>; trabajando: boolean }) {
  const [seg, setSeg] = useState<Partial<Record<RedId, string>>>({});
  const [cuentas, setCuentas] = useState<Partial<Record<RedId, string>>>(() => Object.fromEntries(estado.redes.map((r) => [r.id, estado.marca?.cuentas?.[r.id]?.url ?? ""])));
  const [aviso, setAviso] = useState<string | null>(null);
  const informe = estado.informes[0];

  const guardarSeguidores = async (red: RedId) => {
    const n = Number(seg[red]);
    if (!Number.isFinite(n) || n < 0) return;
    onEstado(await pedir<EstadoRedes>("/api/redes", { method: "POST", body: JSON.stringify({ accion: "metrica", red, seguidores: n, fecha: new Date().toISOString().slice(0, 10) }) }));
    setSeg((s) => ({ ...s, [red]: "" }));
  };

  return (
    <div className="ho-pub">
      <div className="ajustes__seccion">
        <div className="ajustes__titulo">
          <span>📈 Crecimiento por red</span>
          <small>Cargá los seguidores una vez por semana</small>
        </div>
        <div className="ajustes__ayuda">Las redes no le dan estos números al equipo sin conectar cada cuenta, así que por ahora los cargás vos (lo ves en tu perfil). Con eso HERMES mide qué funciona.</div>
        <div className="ho-metricas">
          <div className="ho-metricas__fila ho-metricas__cabeza">
            <span>Red</span>
            <span>Tu cuenta</span>
            <span>Seguidores</span>
            <span>Hoy</span>
          </div>
          {estado.redes.map((r) => {
            const ms = estado.metricas.filter((m) => m.red === r.id);
            const ult = ms.at(-1);
            const ant = ms.at(-2);
            const delta = ult && ant ? ult.seguidores - ant.seguidores : null;
            return (
              <div key={r.id} className="ho-metricas__fila">
                <span>
                  <ChipRed red={r.id} /> {r.nombre}
                </span>
                <input value={cuentas[r.id] ?? ""} placeholder="https://… (sin cargar)" onChange={(e) => setCuentas((c) => ({ ...c, [r.id]: e.target.value }))} />
                <span>
                  {ult ? (
                    <>
                      <b>{ult.seguidores.toLocaleString("es-AR")}</b> <small>{fechaCorta(ult.fecha)}</small>
                      {delta !== null && <small className={delta >= 0 ? "ho-bien" : "ho-mal"}> {delta >= 0 ? "▲" : "▼"} {Math.abs(delta)}</small>}
                    </>
                  ) : (
                    <small className="ho-gris">—</small>
                  )}
                </span>
                <span className="ho-linea">
                  <input type="number" min={0} value={seg[r.id] ?? ""} placeholder="n.º" onChange={(e) => setSeg((s) => ({ ...s, [r.id]: e.target.value }))} onKeyDown={(e) => e.key === "Enter" && void guardarSeguidores(r.id)} />
                  <button className="chat-2077__tool" disabled={!seg[r.id]} onClick={() => void guardarSeguidores(r.id)}>OK</button>
                </span>
              </div>
            );
          })}
        </div>
        <div className="ajustes__acciones">
          <button
            className="chat-2077__tool"
            onClick={async () => {
              onEstado(await pedir<EstadoRedes>("/api/redes", { method: "POST", body: JSON.stringify({ accion: "marca", cuentas: Object.fromEntries(Object.entries(cuentas).map(([k, v]) => [k, { url: v }])) }) }));
              setAviso("Cuentas guardadas.");
              setTimeout(() => setAviso(null), 2500);
            }}
          >
            💾 GUARDAR CUENTAS
          </button>
          {aviso && <span className="ajustes__estado ajustes__estado--ok">✓ {aviso}</span>}
        </div>
      </div>

      <div className="ajustes__seccion">
        <div className="ajustes__titulo">
          <span>📝 Informe semanal</span>
          <small>{informe ? `Último: ${fechaCorta(informe.creado)}` : "Todavía no hay"}</small>
        </div>
        <div className="ajustes__ayuda">HERMES le informa a ATHENA qué se hizo, con qué calidad y cuánto creció cada red; ATHENA te deja tres recomendaciones y, si hace falta, la decisión que te toca.</div>
        <div className="ajustes__acciones">
          <button className="ajustes__primario" disabled={trabajando || !estado.vertex} onClick={() => void accion({ accion: "informe" }, "HERMES escribe el informe para ATHENA", ["📝 HERMES junta lo de la semana…", "🎯 Después ATHENA lo lee y te escribe su lectura."])}>
            PEDIR EL INFORME DE ESTA SEMANA
          </button>
          <small className="ho-gris">2 mensajes</small>
        </div>
        {informe && (
          <div className="ho-informe">
            <div>
              <h4>HERMES → ATHENA</h4>
              <div className="ho-articulo" dangerouslySetInnerHTML={{ __html: mdAHtml(informe.hermes) }} />
            </div>
            <div className="ho-informe__athena">
              <h4>La lectura de ATHENA para vos</h4>
              <div className="ho-articulo" dangerouslySetInnerHTML={{ __html: mdAHtml(informe.athena) }} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
