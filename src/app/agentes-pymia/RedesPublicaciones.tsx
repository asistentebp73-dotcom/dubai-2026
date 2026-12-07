"use client";

/**
 * Home office → Publicaciones: pedir una nueva, y revisar, editar, aprobar,
 * copiar y marcar como publicadas las que produjo el equipo.
 */

import { useEffect, useMemo, useState } from "react";
import { agenteRedes, especialistaDe } from "@/lib/redes-equipo";
import { copiar } from "./markdown";
import { COLOR_RED, fechaCorta, NOMBRE_ESTADO, NOMBRE_MARCA, pedir, SIGLA_RED, type EstadoRedes, type Pieza, type RedId, type Revision } from "./redes-cliente";
import type { Chequeo } from "@/lib/calidad";

export function ChipRed({ red }: { red: RedId }) {
  return (
    <span className="ho-red" style={{ color: COLOR_RED[red], borderColor: COLOR_RED[red] }}>
      {SIGLA_RED[red]}
    </span>
  );
}

export function VistaChequeo({ chequeo }: { chequeo?: Chequeo[] }) {
  if (!chequeo?.length) return null;
  const ok = chequeo.filter((c) => c.estado === "ok").length;
  return (
    <details className="ho-chequeo" open={ok < chequeo.length}>
      <summary>
        🔬 Chequeo de datos: {ok} de {chequeo.length} confirmados con fuente{ok < chequeo.length ? ` · ${chequeo.length - ok} para revisar` : ""}
      </summary>
      <ul>
        {chequeo.map((c, i) => (
          <li key={i} className={`ho-chequeo--${c.estado}`}>
            <b>{c.estado === "ok" ? "✔" : c.estado === "matizar" ? "≈" : "✘"}</b> {c.dato} <small>— {c.nota}</small>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function VistaRevision({ revisiones, criterios, notaMinima, chequeo }: { revisiones?: Revision[]; criterios: EstadoRedes["criterios"]; notaMinima: number; chequeo?: Chequeo[] }) {
  const r = revisiones?.at(-1);
  if (!r) return <div className="ho-nota ho-nota--sin">Sin revisión de HERMES (se llegó al tope diario).</div>;
  return (
    <>
    <VistaChequeo chequeo={chequeo} />
    <div className={`ho-revision ${r.aprobada ? "ho-revision--ok" : "ho-revision--mal"}`}>
      <div className="ho-revision__cabeza">
        <b className="ho-revision__nota">{r.promedio.toFixed(1)}</b>
        <span>
          {r.aprobada ? "✅ Aprobada por HERMES" : `⚠ No llegó al ${notaMinima}: quedó en revisión`}
          <small> · {revisiones!.length === 1 ? "salió aprobada de una" : `${revisiones!.length} rondas de revisión`}</small>
        </span>
      </div>
      <div className="ho-revision__barras">
        {criterios.map((c) => {
          const v = r.puntajes[c.id as keyof typeof r.puntajes] ?? 0;
          return (
            <div key={c.id} className="ho-barra" title={c.que}>
              <span>{c.nombre}</span>
              <i>
                <em style={{ width: `${v * 10}%` }} className={v < 7 ? "ho-barra--baja" : v >= 9 ? "ho-barra--alta" : ""} />
              </i>
              <b>{v}</b>
            </div>
          );
        })}
      </div>
      {r.observaciones && <p className="ho-revision__obs">«{r.observaciones}»</p>}
      {!r.aprobada && r.cambios.length > 0 && (
        <ul className="ho-revision__cambios">
          {r.cambios.map((c, i) => (
            <li key={i}>{c}</li>
          ))}
        </ul>
      )}
    </div>
    </>
  );
}

function textoCompleto(p: Pieza) {
  const tags = p.hashtags.length ? `\n\n${p.hashtags.map((h) => `#${h}`).join(" ")}` : "";
  return `${p.texto}${tags}`;
}

function Detalle({ p, estado, onEstado }: { p: Pieza; estado: EstadoRedes; onEstado: (e: EstadoRedes) => void }) {
  const red = estado.redes.find((r) => r.id === p.red)!;
  const formato = red.formatos.find((f) => f.id === p.formato);
  const [texto, setTexto] = useState(p.texto);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  useEffect(() => setTexto(p.texto), [p.texto]);

  const avisar = (t: string) => {
    setAviso(t);
    setTimeout(() => setAviso((a) => (a === t ? null : a)), 2500);
  };
  const cambiar = async (cambios: object, ok: string) => {
    try {
      onEstado(await pedir<EstadoRedes>("/api/redes", { method: "PATCH", body: JSON.stringify({ id: p.id, cambios }) }));
      avisar(ok);
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo.");
    }
  };
  const medio = async (tipo: "imagen" | "video") => {
    setOcupado(tipo);
    try {
      onEstado(await pedir<EstadoRedes>("/api/redes", { method: "POST", body: JSON.stringify({ accion: tipo, id: p.id }) }));
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo.");
    } finally {
      setOcupado(null);
    }
  };
  const abrir = () => {
    const url = red.publicar.replace("{texto}", encodeURIComponent(textoCompleto({ ...p, texto })));
    window.open(url, "_blank", "noopener");
  };
  const publicada = async () => {
    const url = window.prompt("¿Link de la publicación? (opcional, para el informe)", p.url ?? "") ?? undefined;
    await cambiar({ estado: "publicada", ...(url !== undefined ? { url } : {}) }, "Marcada como publicada.");
  };

  return (
    <div className="ho-detalle">
      <VistaRevision revisiones={p.revisiones} criterios={estado.criterios} notaMinima={estado.notaMinima} chequeo={p.chequeo} />

      {p.tituloVideo && (
        <div className="ho-campo">
          <span>Título del video</span>
          <div className="ho-linea">
            <b>{p.tituloVideo}</b>
            <button className="chat-2077__tool" onClick={() => void copiar(p.tituloVideo, false).then(() => avisar("Título copiado."))}>COPIAR</button>
          </div>
        </div>
      )}

      <div className="ho-campo">
        <span>{p.red === "x" && p.diapositivas.length ? "Primer post del hilo" : "Texto para publicar"} {p.red === "x" && <small>({texto.length}/280)</small>}</span>
        <textarea className="ho-texto" value={texto} onChange={(e) => setTexto(e.target.value)} rows={Math.min(18, Math.max(5, texto.split("\n").length + 1))} />
        {p.hashtags.length > 0 && <div className="ho-tags">{p.hashtags.map((h) => `#${h}`).join(" ")}</div>}
      </div>

      {p.diapositivas.length > 0 && (
        <div className="ho-campo">
          <span>{p.red === "x" ? "Resto del hilo" : "Diapositivas"} ({p.diapositivas.length})</span>
          <ol className="ho-diapos">
            {p.diapositivas.map((d, i) => (
              <li key={i}>
                <b>{d.titulo}</b>
                <p>{d.texto}</p>
              </li>
            ))}
          </ol>
        </div>
      )}

      {p.guion.length > 0 && (
        <div className="ho-campo">
          <span>Guion (para grabar con el celular)</span>
          <div className="ho-guion">
            {p.guion.map((e, i) => (
              <div key={i} className="ho-escena">
                <b>{e.tiempo}</b>
                <div>
                  <p>🎥 {e.visual}</p>
                  <p>🗣 «{e.voz}»</p>
                  {e.pantalla && <p>🔤 {e.pantalla}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="ho-campo">
        <span>Imagen {formato ? `(${formato.aspecto})` : ""}</span>
        <div className="ho-medios">
          {p.imagen ? (
            <a href={`/api/media/${p.imagen}`} target="_blank" rel="noreferrer" download>
              <img src={`/api/media/${p.imagen}`} alt="Imagen de la publicación" />
            </a>
          ) : (
            <small className="ho-gris">{p.imagenPrompt ? `Idea: ${p.imagenPrompt}` : ""}</small>
          )}
          {p.video && <video src={`/api/media/${p.video}`} controls playsInline />}
        </div>
        <div className="ajustes__acciones">
          <button className="chat-2077__tool" disabled={!!ocupado} onClick={() => void medio("imagen")}>
            {ocupado === "imagen" ? "CREANDO… (≈30 s)" : p.imagen ? "🎨 OTRA IMAGEN" : "🎨 CREAR IMAGEN"}
          </button>
          {formato?.video && (
            <button className="chat-2077__tool" disabled={!!ocupado} onClick={() => void medio("video")} title="Veo 3.1: un clip de apoyo de 6 s sin audio. Es lo más caro: cuenta para el tope de videos.">
              {ocupado === "video" ? "CREANDO… (1–4 min)" : "🎬 CLIP DE APOYO (caro)"}
            </button>
          )}
          {p.imagen && <a className="chat-2077__tool" href={`/api/media/${p.imagen}`} download>⬇ DESCARGAR</a>}
        </div>
      </div>

      {p.fuentes.length > 0 && (
        <details className="ho-fuentes">
          <summary>🔎 Fuentes que consultó {especialistaDe(p.red).nombre} ({p.fuentes.length}) — verificá antes de publicar</summary>
          <ul>
            {p.fuentes.map((f, i) => (
              <li key={i}>
                <a href={f.url} target="_blank" rel="noreferrer">{f.titulo}</a>
              </li>
            ))}
          </ul>
          <pre>{p.investigacion}</pre>
        </details>
      )}

      <div className="ho-acciones">
        <button className="ajustes__primario" onClick={() => void copiar(textoCompleto({ ...p, texto }), false).then((ok) => avisar(ok ? "Texto copiado." : "No se pudo copiar."))}>📋 COPIAR TEXTO</button>
        {p.diapositivas.length > 0 && (
          <button className="chat-2077__tool" onClick={() => void copiar(p.diapositivas.map((d, i) => `${i + 1}. ${d.titulo}\n${d.texto}`).join("\n\n"), false).then(() => avisar("Diapositivas copiadas."))}>
            📋 COPIAR {p.red === "x" ? "HILO" : "DIAPOSITIVAS"}
          </button>
        )}
        <button className="chat-2077__tool" onClick={abrir}>↗ ABRIR {red.nombre.toUpperCase()}</button>
        {texto !== p.texto && <button className="chat-2077__tool" onClick={() => void cambiar({ texto }, "Cambios guardados.")}>💾 GUARDAR CAMBIOS</button>}
        {(p.estado === "lista" || p.estado === "revision") && <button className="chat-2077__tool ho-ok" onClick={() => void cambiar({ estado: "aprobada" }, "Aprobada.")}>✓ APROBAR</button>}
        {p.estado !== "publicada" && <button className="chat-2077__tool ho-ok" onClick={() => void publicada()}>✔ YA LA PUBLIQUÉ</button>}
        {p.estado !== "descartada" && p.estado !== "publicada" && <button className="chat-2077__tool" onClick={() => void cambiar({ estado: "descartada" }, "Descartada.")}>DESCARTAR</button>}
        <button
          className="chat-2077__tool ho-peligro"
          onClick={async () => {
            if (!window.confirm("¿Borrar esta publicación?")) return;
            onEstado(await pedir<EstadoRedes>(`/api/redes?id=${p.id}`, { method: "DELETE" }));
          }}
        >
          BORRAR
        </button>
        {aviso && <span className="ajustes__estado ajustes__estado--ok">{aviso}</span>}
      </div>
    </div>
  );
}

export function RedesPublicaciones({
  estado,
  onEstado,
  abierta,
  setAbierta,
  producir,
  trabajando,
}: {
  estado: EstadoRedes;
  onEstado: (e: EstadoRedes) => void;
  abierta: string | null;
  setAbierta: (id: string | null) => void;
  producir: (cuerpo: object, titulo: string) => Promise<void>;
  trabajando: boolean;
}) {
  const [red, setRed] = useState<RedId>("linkedin");
  const [formato, setFormato] = useState("");
  const [marca, setMarca] = useState("auto");
  const [tema, setTema] = useState("");
  const [filtroRed, setFiltroRed] = useState<RedId | "">("");
  const [filtroEstado, setFiltroEstado] = useState("activas");

  const formatos = estado.redes.find((r) => r.id === red)?.formatos ?? [];
  useEffect(() => setFormato(formatos[0]?.id ?? ""), [red]); // eslint-disable-line react-hooks/exhaustive-deps

  const lista = useMemo(
    () =>
      estado.piezas.filter(
        (p) =>
          (!filtroRed || p.red === filtroRed) &&
          (filtroEstado === "todas" || (filtroEstado === "activas" ? p.estado !== "descartada" && p.estado !== "publicada" : p.estado === filtroEstado)),
      ),
    [estado.piezas, filtroRed, filtroEstado],
  );

  return (
    <div className="ho-pub">
      <div className="ajustes__seccion">
        <div className="ajustes__titulo">
          <span>📣 Pedir una publicación</span>
          <small>La investiga y escribe {especialistaDe(red).nombre}; la revisa HERMES</small>
        </div>
        <div className="ho-form">
          <label className="ajustes__campo">
            Red
            <select value={red} onChange={(e) => setRed(e.target.value as RedId)}>
              {estado.redes.map((r) => (
                <option key={r.id} value={r.id}>{r.nombre}</option>
              ))}
            </select>
          </label>
          <label className="ajustes__campo">
            Formato
            <select value={formato} onChange={(e) => setFormato(e.target.value)}>
              {formatos.map((f) => (
                <option key={f.id} value={f.id}>{f.nombre}</option>
              ))}
            </select>
          </label>
          <label className="ajustes__campo">
            Marca
            <select value={marca} onChange={(e) => setMarca(e.target.value)}>
              {["auto", "pymia", "bp", "ambas"].map((m) => (
                <option key={m} value={m}>{NOMBRE_MARCA[m]}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="ajustes__campo">
          Tema o idea (opcional: si lo dejás vacío, elige el especialista)
          <input value={tema} onChange={(e) => setTema(e.target.value)} placeholder="p. ej. qué aprendí de 30 años de auditorías GMP que sirve a cualquier pyme" />
        </label>
        <div className="ajustes__acciones">
          <button
            className="ajustes__primario"
            disabled={trabajando || !estado.vertex}
            onClick={() => void producir({ accion: "pieza", red, formato, marca, tema }, `${especialistaDe(red).nombre} · ${estado.redes.find((r) => r.id === red)?.nombre}`)}
          >
            PRODUCIR
          </button>
          <small className="ho-gris">De 1 a 3 minutos · usa de 4 a 10 mensajes del tope diario</small>
        </div>
      </div>

      <div className="ho-filtros">
        <select value={filtroRed} onChange={(e) => setFiltroRed(e.target.value as RedId | "")}>
          <option value="">Todas las redes</option>
          {estado.redes.map((r) => (
            <option key={r.id} value={r.id}>{r.nombre}</option>
          ))}
        </select>
        <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}>
          <option value="activas">Pendientes</option>
          <option value="lista">Listas para tu OK</option>
          <option value="aprobada">Aprobadas</option>
          <option value="publicada">Publicadas</option>
          <option value="descartada">Descartadas</option>
          <option value="todas">Todas</option>
        </select>
        <small className="ho-gris">{lista.length} publicaciones</small>
      </div>

      {lista.length === 0 && <div className="ho-vacio">Todavía no hay publicaciones acá. Pedí una arriba o armá el plan de la semana.</div>}
      {lista.map((p) => {
        const nota = p.revisiones.at(-1)?.promedio;
        const autor = agenteRedes(especialistaDe(p.red).id)?.nombre;
        const abiertaEsta = abierta === p.id;
        return (
          <div key={p.id} className={`ho-pieza${abiertaEsta ? " ho-pieza--abierta" : ""}`}>
            <button className="ho-pieza__fila" onClick={() => setAbierta(abiertaEsta ? null : p.id)}>
              {p.imagen ? <img src={`/api/media/${p.imagen}`} alt="" /> : <span className="ho-pieza__sin"><ChipRed red={p.red} /></span>}
              <span className="ho-pieza__info">
                <span className="ho-pieza__meta">
                  <ChipRed red={p.red} /> {estado.redes.find((r) => r.id === p.red)?.formatos.find((f) => f.id === p.formato)?.nombre} · {NOMBRE_MARCA[p.marca] ?? p.marca} · {autor} · {fechaCorta(p.paraFecha ?? p.creada)}
                </span>
                <span className="ho-pieza__gancho">{p.gancho || p.tema}</span>
              </span>
              <span className={`ho-estado ho-estado--${p.estado}`}>{NOMBRE_ESTADO[p.estado]}</span>
              {nota !== undefined && <span className={`ho-pieza__nota${nota >= estado.notaMinima ? "" : " ho-pieza__nota--baja"}`}>{nota.toFixed(1)}</span>}
            </button>
            {abiertaEsta && <Detalle p={p} estado={estado} onEstado={onEstado} />}
          </div>
        );
      })}
    </div>
  );
}
