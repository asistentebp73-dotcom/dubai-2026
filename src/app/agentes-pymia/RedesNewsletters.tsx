"use client";

/**
 * Home office → Newsletters: los tres newsletters de LinkedIn que escribe
 * SOLÓN. Calendario, redactar una edición, revisarla, copiarla con formato al
 * editor de LinkedIn y marcarla como publicada.
 */

import { useEffect, useState } from "react";
import type { Calendario, Edicion } from "@/lib/newsletters";
import { copiar, mdAHtml } from "./markdown";
import { VistaRevision } from "./RedesPublicaciones";
import { fechaCorta, pedir, type EstadoRedes } from "./redes-cliente";

interface Newsletter {
  id: string;
  nombre: string;
  url: string;
  dia: number;
  descripcion: string;
  calendario: Calendario;
}
interface EstadoNl {
  newsletters: Newsletter[];
  ediciones: Edicion[];
}

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const EDITOR_LINKEDIN = "https://www.linkedin.com/article/new/";

function VistaEdicion({ e, criterios, notaMinima, onEstado }: { e: Edicion; criterios: EstadoRedes["criterios"]; notaMinima: number; onEstado: (s: EstadoNl) => void }) {
  const [editando, setEditando] = useState(false);
  const [cuerpo, setCuerpo] = useState(e.cuerpo);
  const [titulo, setTitulo] = useState(e.titulo);
  const [aviso, setAviso] = useState<string | null>(null);
  const [portada, setPortada] = useState(false);
  useEffect(() => {
    setCuerpo(e.cuerpo);
    setTitulo(e.titulo);
  }, [e.cuerpo, e.titulo]);
  const avisar = (t: string) => {
    setAviso(t);
    setTimeout(() => setAviso((a) => (a === t ? null : a)), 2500);
  };
  const cambiar = async (cambios: object, ok: string) => {
    try {
      onEstado(await pedir<EstadoNl>("/api/newsletters", { method: "PATCH", body: JSON.stringify({ id: e.id, cambios }) }));
      avisar(ok);
    } catch (x) {
      avisar(x instanceof Error ? x.message : "No se pudo.");
    }
  };

  return (
    <div className="ho-detalle">
      <VistaRevision revisiones={e.revisiones} criterios={criterios} notaMinima={notaMinima} chequeo={e.chequeo} />
      <div className="ho-campo">
        <span>Portada (16:9)</span>
        <div className="ho-medios">{e.imagen && <img src={`/api/media/${e.imagen}`} alt="Portada" />}</div>
        <div className="ajustes__acciones">
          <button
            className="chat-2077__tool"
            disabled={portada}
            onClick={async () => {
              setPortada(true);
              try {
                onEstado(await pedir<EstadoNl>("/api/newsletters", { method: "POST", body: JSON.stringify({ accion: "portada", id: e.id }) }));
              } catch (x) {
                avisar(x instanceof Error ? x.message : "No se pudo.");
              } finally {
                setPortada(false);
              }
            }}
          >
            {portada ? "CREANDO… (≈30 s)" : e.imagen ? "🎨 OTRA PORTADA" : "🎨 CREAR PORTADA"}
          </button>
          {e.imagen && <a className="chat-2077__tool" href={`/api/media/${e.imagen}`} download>⬇ DESCARGAR</a>}
        </div>
      </div>
      <div className="ho-campo">
        <span>Título</span>
        <div className="ho-linea">
          {editando ? <input className="ho-input" value={titulo} onChange={(x) => setTitulo(x.target.value)} /> : <b>{e.titulo}</b>}
          <button className="chat-2077__tool" onClick={() => void copiar(e.titulo, false).then(() => avisar("Título copiado."))}>COPIAR</button>
        </div>
        {e.subtitulo && (
          <div className="ho-linea">
            <small>{e.subtitulo}</small>
            <button className="chat-2077__tool" onClick={() => void copiar(e.subtitulo, false).then(() => avisar("Subtítulo copiado."))}>COPIAR</button>
          </div>
        )}
      </div>
      <div className="ho-campo">
        <span>Cuerpo</span>
        {editando ? (
          <textarea className="ho-texto" rows={22} value={cuerpo} onChange={(x) => setCuerpo(x.target.value)} />
        ) : (
          <div className="ho-articulo" dangerouslySetInnerHTML={{ __html: mdAHtml(e.cuerpo) }} />
        )}
      </div>
      {e.fuentes.length > 0 && (
        <details className="ho-fuentes">
          <summary>🔎 Páginas que consultó SOLÓN ({e.fuentes.length}) — verificá antes de publicar</summary>
          <ul>
            {e.fuentes.map((f, i) => (
              <li key={i}>
                <a href={f.url} target="_blank" rel="noreferrer">{f.titulo}</a>
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="ho-acciones">
        <button className="ajustes__primario" onClick={() => void copiar(e.cuerpo).then((ok) => avisar(ok ? "Cuerpo copiado con formato: pegalo en LinkedIn." : "No se pudo copiar."))}>📋 COPIAR CUERPO CON FORMATO</button>
        <a className="chat-2077__tool" href={EDITOR_LINKEDIN} target="_blank" rel="noreferrer">↗ ABRIR EDITOR DE LINKEDIN</a>
        {editando ? (
          <button className="chat-2077__tool" onClick={() => void cambiar({ cuerpo, titulo }, "Guardado.").then(() => setEditando(false))}>💾 GUARDAR</button>
        ) : (
          <button className="chat-2077__tool" onClick={() => setEditando(true)}>✏ EDITAR</button>
        )}
        {e.estado === "borrador" ? (
          <button
            className="chat-2077__tool ho-ok"
            onClick={() => {
              const url = window.prompt("¿Link de la edición publicada? (opcional)", "") ?? undefined;
              void cambiar({ estado: "publicada", ...(url ? { url } : {}) }, "Marcada como publicada.");
            }}
          >
            ✔ YA LA PUBLIQUÉ
          </button>
        ) : (
          <button className="chat-2077__tool" onClick={() => void cambiar({ estado: "borrador" }, "Volvió a borrador.")}>VOLVER A BORRADOR</button>
        )}
        <button
          className="chat-2077__tool ho-peligro"
          onClick={async () => {
            if (!window.confirm("¿Borrar esta edición?")) return;
            onEstado(await pedir<EstadoNl>(`/api/newsletters?id=${e.id}`, { method: "DELETE" }));
          }}
        >
          BORRAR
        </button>
        {aviso && <span className="ajustes__estado ajustes__estado--ok">{aviso}</span>}
      </div>
    </div>
  );
}

export function RedesNewsletters({ criterios, notaMinima, trabajando, setTrabajo }: { criterios: EstadoRedes["criterios"]; notaMinima: number; trabajando: boolean; setTrabajo: (t: { titulo: string; avisos: string[] } | null) => void }) {
  const [estado, setEstado] = useState<EstadoNl | null>(null);
  const [elegido, setElegido] = useState("");
  const [tema, setTema] = useState("");
  const [abierta, setAbierta] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    pedir<EstadoNl>("/api/newsletters")
      .then((s) => {
        setEstado(s);
        setElegido((x) => x || s.newsletters[0]?.id || "");
      })
      .catch((e) => setError(e.message));
  }, []);

  if (!estado) return <div className="ho-vacio">{error ?? "Cargando…"}</div>;
  if (!estado.newsletters.length) return <div className="ho-vacio">No hay newsletters configurados (.data/newsletters-perfiles.json).</div>;
  const nl = estado.newsletters.find((n) => n.id === elegido) ?? estado.newsletters[0];
  const eds = estado.ediciones.filter((e) => e.newsletter === nl.id);

  const redactar = async () => {
    setError(null);
    setTrabajo({ titulo: `SOLÓN · ${nl.nombre}`, avisos: ["🔎 SOLÓN investiga las noticias de la semana y escribe la edición…", "🧐 Después la revisa HERMES (y si hace falta, SOLÓN la corrige)."] });
    try {
      const s = await pedir<EstadoNl>("/api/newsletters", { method: "POST", body: JSON.stringify({ accion: "redactar", newsletter: nl.id, tema }) });
      setEstado(s);
      setTema("");
      setAbierta(s.ediciones.find((e) => e.newsletter === nl.id)?.id ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo.");
    } finally {
      setTrabajo(null);
    }
  };

  return (
    <div className="ho-pub">
      <div className="ho-nls">
        {estado.newsletters.map((n) => {
          const c = n.calendario;
          return (
            <button key={n.id} className={`ho-nl${n.id === nl.id ? " ho-nl--on" : ""}`} onClick={() => setElegido(n.id)}>
              <b>{n.nombre}</b>
              <small>Cada {DIAS[n.dia]}</small>
              <small className={c.atrasadas ? "ho-mal" : "ho-bien"}>{c.atrasadas ? `⚠ ${c.diasSin} días sin edición` : `✓ al día (${c.diasSin} días)`}</small>
              <small>Próxima: {fechaCorta(c.proxima)}</small>
            </button>
          );
        })}
      </div>

      <div className="ajustes__seccion">
        <div className="ajustes__titulo">
          <span>📰 {nl.nombre}</span>
          <small>
            <a href={nl.url} target="_blank" rel="noreferrer">ver en LinkedIn ↗</a>
          </small>
        </div>
        <div className="ajustes__ayuda">
          {nl.descripcion} · Última: «{nl.calendario.ultimaTitulo}» ({fechaCorta(nl.calendario.ultimaFecha)}).
        </div>
        <div className="ho-form">
          <label className="ajustes__campo">
            Día de publicación
            <select
              value={nl.dia}
              onChange={async (e) => setEstado(await pedir<EstadoNl>("/api/newsletters", { method: "POST", body: JSON.stringify({ accion: "dia", newsletter: nl.id, dia: Number(e.target.value) }) }))}
            >
              {DIAS.map((d, i) => (
                <option key={d} value={i}>{d}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="ajustes__campo">
          Tema o enfoque para esta edición (opcional)
          <input value={tema} onChange={(e) => setTema(e.target.value)} placeholder="Si lo dejás vacío, SOLÓN elige lo más importante de la semana" />
        </label>
        <div className="ajustes__acciones">
          <button className="ajustes__primario" disabled={trabajando} onClick={() => void redactar()}>✍ REDACTAR EDICIÓN</button>
          <small className="ho-gris">De 1 a 3 minutos · de 3 a 6 mensajes del tope diario</small>
          {error && <span className="ajustes__estado ajustes__estado--mal">✕ {error}</span>}
        </div>
      </div>

      {eds.length === 0 && <div className="ho-vacio">Todavía no hay ediciones de {nl.nombre} acá.</div>}
      {eds.map((e) => {
        const nota = e.revisiones?.at(-1)?.promedio;
        return (
          <div key={e.id} className={`ho-pieza${abierta === e.id ? " ho-pieza--abierta" : ""}`}>
            <button className="ho-pieza__fila" onClick={() => setAbierta(abierta === e.id ? null : e.id)}>
              {e.imagen ? <img src={`/api/media/${e.imagen}`} alt="" /> : <span className="ho-pieza__sin">📰</span>}
              <span className="ho-pieza__info">
                <span className="ho-pieza__meta">Para el {fechaCorta(e.paraFecha)}{e.tema ? ` · tema: ${e.tema}` : ""}</span>
                <span className="ho-pieza__gancho">{e.titulo}</span>
              </span>
              <span className={`ho-estado ho-estado--${e.estado === "publicada" ? "publicada" : "lista"}`}>{e.estado === "publicada" ? "Publicada" : "Borrador"}</span>
              {nota !== undefined && <span className={`ho-pieza__nota${nota >= notaMinima ? "" : " ho-pieza__nota--baja"}`}>{nota.toFixed(1)}</span>}
            </button>
            {abierta === e.id && <VistaEdicion e={e} criterios={criterios} notaMinima={notaMinima} onEstado={setEstado} />}
          </div>
        );
      })}
    </div>
  );
}
