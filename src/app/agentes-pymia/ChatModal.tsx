"use client";

/**
 * El chat con un agente, con el aspecto "2077" del chat de AgentesIA.
 * El cerebro es Claude (/api/chat), la voz ElevenLabs (/api/tts) y el dictado
 * el reconocimiento de voz del navegador. El historial vive en este navegador.
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { areaDe, TEAM, type Tenant } from "./equipo";
import { FICHAS } from "./fichas";
import { PanelVoz, useLlamada } from "./VozEnVivo";
import { agenteRedes, ASISTENTE_BP, CM } from "@/lib/redes-equipo";

/** Atajos de quienes trabajan en el home office. */
function chipsRemoto(id: string): string[] {
  if (id === ASISTENTE_BP.id)
    return ["Te paso un tema de la consultora para que lo resuelvas", "¿Qué me escalarías y qué resolvés sola?", "Pedile al equipo de redes un post de Buenas Prácticas", "¿Qué experto de Pymia.Lat le sirve a la consultora?"];
  if (id === CM.id) return ["¿Cómo viene la semana en redes?", "Proponeme el enfoque de esta semana", "¿Qué red está floja y por qué?", "Pedí una publicación puente entre PYMIA y Buenas Prácticas"];
  return ["Proponeme 3 ideas para esta semana", "Producí una publicación sobre lo que está pasando", "¿Qué está funcionando hoy en tu red?", "Revisemos mi cuenta"];
}

export type ModoOficina = "dueno" | "miembro" | "visita";

/** Lo que dicen DIANA y VENUS al recibir a una visita, y sus atajos. */
const VISITA: Record<string, { saludo: string; chips: string[] }> = {
  diana: {
    saludo: "¡Hola! Soy DIANA, la recepcionista de PYMIA.LAT. Bienvenido a nuestras oficinas en Dubái 🏙️. En esta torre trabajan 21 expertos de inteligencia artificial que ayudan a pymes de Latinoamérica. ¿A qué se dedica tu empresa?",
    chips: ["¿Qué hace Pymia.Lat?", "¿Qué experto me ayudaría a vender más?", "¿Cuánto cuesta?", "¿Cómo me hago miembro?"],
  },
  venus: {
    saludo: "¡Hola! Soy VENUS, de ventas. Contame qué te gustaría resolver en tu empresa y te digo qué servicio te conviene, sin vueltas.",
    chips: ["¿Qué servicio me conviene?", "¿Qué incluye el Diagnóstico Digital?", "Quiero que me contacten", "¿Cómo es la membresía?"],
  },
};

interface Mensaje {
  role: "user" | "assistant";
  content: string;
  at: number;
  error?: boolean;
  /** Turno de una llamada de voz en vivo (ElevenLabs), no del chat escrito. */
  voz?: boolean;
}

// Un atajo por habilidad, para arrancar con un clic.
const POR_HABILIDAD: [string, string][] = [
  ["recepcion", "Qué WhatsApps y llamadas han llegado hoy"],
  ["revisaInstagram", "Revisa los comentarios y DMs de Instagram"],
  ["publicaInstagram", "Prepara un reel de la oficina para Instagram"],
  ["prospecta", "Busca 5 clínicas dentales en Miami"],
  ["crm", "Cómo va el pipeline del CRM esta semana"],
  ["agenda", "Qué tenemos en la agenda esta semana"],
  ["diagramas", "Dibuja el flujo del proceso de ventas"],
  ["documentos", "Hazme un PDF con el resumen del día"],
  ["lovable", "Arma un mockup de landing para un restaurante"],
  ["correo", "Redacta un correo de seguimiento a un cliente"],
  ["web", "Publica una propuesta web de ejemplo"],
  ["newsletter", "Prepara la próxima edición de la newsletter"],
  ["linkedin", "Escribe un post para promocionar la newsletter"],
];
const GENERICOS = ["Qué puedes hacer por mí", "Resume lo que hiciste hoy"];
const MAX_CHIPS = 4;
const MAX_ADJUNTO = 100_000;

const NOMBRE_MODELO: Record<string, string> = {
  "claude-opus-5-5": "Claude Opus 5.5",
  "claude-sonnet-5-5": "Claude Sonnet 5.5",
  "claude-haiku-5-5": "Claude Haiku 5.5",
  "claude-fable-5-2": "Claude Fable 5.2",
  "gemini-3.8-flash": "Gemini 3.8 Flash",
  "gemini-3.5-flash-lite": "Gemini 3.5 Flash-Lite",
  "gemini-4-hydrogen": "Gemini 4 Hydrogen",
};

// Marcas que manda el servidor dentro del texto:
// - imágenes y videos que crean los agentes: [[imagen:url]] / [[video:url]];
// - un caso derivado a otro agente: [[derivar:id|caso]] (caso con encodeURIComponent).
// - en la visita, un lead registrado: [[lead]].
const MARCA = /\[\[(?:(imagen|video):(\/api\/media\/[\w.-]+)|derivar:([a-z]+)\|([^\]]*)|(lead))\]\]/g;

function sinMedios(texto: string) {
  return texto.replace(MARCA, "").trim();
}

function decodificar(s: string) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

function Contenido({ texto, onDerivar, modo }: { texto: string; onDerivar?: (id: string, caso: string) => void; modo: ModoOficina }) {
  const partes: ReactNode[] = [];
  let desde = 0;
  for (const m of texto.matchAll(MARCA)) {
    const i = m.index ?? 0;
    if (i > desde) partes.push(texto.slice(desde, i));
    const [, tipo, url, destino, caso, lead] = m;
    desde = i + m[0].length;
    if (lead) {
      if (modo === "visita") partes.push(<span key={i} className="chat-2077__lead">✅ Tus datos quedaron registrados: el equipo de Pymia.Lat te va a escribir.</span>);
      continue;
    }
    if (modo === "visita" && !destino) continue; // en la visita no hay medios
    if (destino) {
      const t = TEAM.find((x) => x.id === destino);
      const remoto = modo === "dueno" ? agenteRedes(destino) : undefined;
      if (modo === "visita") {
        if (t && VISITA[destino])
          partes.push(
            <button key={i} className="chat-2077__derivar" disabled={!onDerivar} onClick={() => onDerivar?.(destino, decodificar(caso))}>
              💬 Seguir con {t.name}
            </button>,
          );
        continue;
      }
      if (t || remoto)
        partes.push(
          <button key={i} className="chat-2077__derivar" disabled={!onDerivar} onClick={() => onDerivar?.(destino, decodificar(caso))}>
            {remoto ? `📹 Videollamada con ${remoto.nombre}` : `🛗 Llamar a ${t!.name} a tu oficina`}
          </button>,
        );
      continue;
    }
    partes.push(
      tipo === "imagen" ? (
        <a key={i} href={url} target="_blank" rel="noreferrer" className="chat-2077__medio">
          <img src={url} alt="Imagen creada por el agente" />
        </a>
      ) : (
        <video key={i} src={url} controls playsInline className="chat-2077__medio" />
      ),
    );
  }
  if (desde < texto.length) partes.push(texto.slice(desde));
  return <>{partes}</>;
}

function hora(ts: number) {
  return new Date(ts).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit", hour12: true }).toUpperCase();
}

function claveHistorial(id: string, modo: ModoOficina = "dueno") {
  return modo === "dueno" ? `pymia-chat:${id}` : `pymia-${modo}:${id}`;
}

// Tipos mínimos del dictado del navegador (Chrome/Safari los exponen con prefijo).
interface Reconocedor {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
}

export function ChatModal({
  agente,
  avatar,
  abrirVoz,
  borrador,
  remoto,
  modo = "dueno",
  onClose,
  onDerivar,
}: {
  /** Quién usa la oficina: el dueño, un miembro o una visita (solo DIANA y VENUS, sin voz ni medios). */
  modo?: ModoOficina;
  agente: Tenant;
  avatar: string | null;
  abrirVoz?: boolean;
  /** Texto con el que arranca la caja de mensaje (el caso que derivó otro agente). */
  borrador?: string;
  /** Trabaja en el home office: videollamada, con su foto. */
  remoto?: boolean;
  onClose: () => void;
  onDerivar?: (id: string, caso: string) => void;
}) {
  const ficha = FICHAS[agente.id];
  const deCasa = remoto ? agenteRedes(agente.id) : undefined;
  const rol = deCasa?.cargo ?? ficha?.rol ?? areaDe(agente);
  const habilidades = ficha?.habilidades ?? [];
  // Agentes del catálogo: el primer atajo es el problema que resuelven, en palabras del dueño.
  const visita = modo === "visita";
  const dueno = modo === "dueno";
  const chips = visita
    ? (VISITA[agente.id]?.chips ?? [])
    : deCasa
    ? chipsRemoto(agente.id)
    : [...(ficha?.problema ? [ficha.problema] : []), ...POR_HABILIDAD.filter(([h]) => habilidades.includes(h)).map(([, t]) => t), ...GENERICOS].slice(0, MAX_CHIPS);

  const saludo = useCallback(
    (): Mensaje => ({
      role: "assistant",
      content: visita
        ? (VISITA[agente.id]?.saludo ?? `Hola, soy ${agente.name}.`)
        : deCasa ? `¡Hola, Freddy! Acá ${agente.name}, desde casa. ${deCasa.que_hace} ¿En qué te ayudo?` : `¡Hey! Soy ${agente.name}, ${rol}. Dime qué necesitas.`,
      at: Date.now(),
    }),
    [agente.name, rol, deCasa, visita],
  );

  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState(borrador ?? "");
  const [pensando, setPensando] = useState(false);
  const [modelo, setModelo] = useState<string>("");
  const [vozOn, setVozOn] = useState(false);
  const [dictando, setDictando] = useState(false);
  const [adjunto, setAdjunto] = useState<{ nombre: string; contenido: string } | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [panelVoz, setPanelVoz] = useState(Boolean(abrirVoz));
  const [agenteVoz, setAgenteVoz] = useState<{ id: string; nombre: string } | null>(null);
  const [vozLectura, setVozLectura] = useState("");
  /** En la visita: cuántos mensajes le quedan hoy. */
  const [restan, setRestan] = useState<number | null>(null);

  // Cada turno de la llamada en vivo queda escrito en el chat.
  const llamada = useLlamada(agente.id, (role, content) =>
    setMensajes((ms) => [...ms, { role, content, at: Date.now(), voz: true }]),
  );
  const enLlamada = llamada.estado !== "parado";

  const streamRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recRef = useRef<Reconocedor | null>(null);

  // Historial guardado en este navegador.
  useEffect(() => {
    try {
      const guardado = JSON.parse(localStorage.getItem(claveHistorial(agente.id, modo)) ?? "null") as Mensaje[] | null;
      setMensajes(guardado?.length ? guardado : [saludo()]);
    } catch {
      setMensajes([saludo()]);
    }
    textareaRef.current?.focus();
    if (visita) {
      fetch("/api/visita/chat")
        .then((r) => r.json())
        .then((j: { restan?: number }) => setRestan(j.restan ?? null))
        .catch(() => {});
      return;
    }
    if (!dueno) return;
    fetch("/api/config")
      .then((r) => r.json())
      .then((c) => {
        setModelo(c.modeloActivo ?? c.anthropic?.modelo ?? "");
        setVozLectura((c.vocesAgente?.[agente.id] as string | undefined) ?? "");
        const idVoz = c.agentesVoz?.[agente.id] as string | undefined;
        if (idVoz) setAgenteVoz({ id: idVoz, nombre: idVoz });
        // El nombre legible sale de la lista de la cuenta (si la llave lo permite).
        if (idVoz)
          fetch("/api/eleven/agentes")
            .then((r) => (r.ok ? r.json() : null))
            .then((j) => {
              const a = j?.agentes?.find((x: { id: string }) => x.id === idVoz);
              if (a) setAgenteVoz(a);
            })
            .catch(() => {});
      })
      .catch(() => {});
  }, [agente.id, saludo, visita, dueno, modo]);

  useEffect(() => {
    if (mensajes.length) localStorage.setItem(claveHistorial(agente.id, modo), JSON.stringify(mensajes.filter((m) => !m.error)));
    streamRef.current?.scrollTo({ top: streamRef.current.scrollHeight });
  }, [mensajes, agente.id, modo]);

  // Esc cierra; al cerrar se corta todo lo que esté sonando o pensando.
  // onClose va por ref: la torre se repinta con cada evento en vivo y una
  // función nueva en cada render volvería a correr esta limpieza a mitad de respuesta.
  const cerrarRef = useRef(onClose);
  cerrarRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && cerrarRef.current();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      abortRef.current?.abort();
      audioRef.current?.pause();
      recRef.current?.stop();
    };
  }, []);

  const hablar = useCallback(
    async (contenido: string) => {
      try {
        const r = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ agentId: agente.id, text: contenido }),
        });
        if (!r.ok) {
          const j = await r.json().catch(() => ({}));
          setAviso(j.error ?? "No se pudo generar la voz.");
          return;
        }
        const url = URL.createObjectURL(await r.blob());
        audioRef.current?.pause();
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => URL.revokeObjectURL(url);
        await audio.play();
      } catch {
        setAviso("No se pudo reproducir la voz.");
      }
    },
    [agente.id],
  );

  const enviar = useCallback(
    async (entrada?: string) => {
      const base = (entrada ?? texto).trim();
      if ((!base && !adjunto) || pensando) return;
      const contenido = adjunto ? `${base}\n\n--- Archivo adjunto: ${adjunto.nombre} ---\n${adjunto.contenido}` : base;
      const propio: Mensaje = { role: "user", content: contenido, at: Date.now() };
      const historia = [...mensajes.filter((m) => !m.error), propio];
      setMensajes([...historia, { role: "assistant", content: "", at: Date.now() }]);
      setTexto("");
      setAdjunto(null);
      setAviso(null);
      setPensando(true);

      const ctrl = new AbortController();
      abortRef.current = ctrl;
      let acumulado = "";
      try {
        const r = await fetch(visita ? "/api/visita/chat" : "/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ agentId: agente.id, messages: historia.map(({ role, content }) => ({ role, content })) }),
          signal: ctrl.signal,
        });
        if (!r.ok || !r.body) {
          const j = await r.json().catch(() => ({}));
          if (r.status === 429 && visita) setRestan(0);
          throw new Error(j.error ?? `Error ${r.status}`);
        }
        if (visita) setRestan((n) => (n === null ? n : Math.max(0, n - 1)));
        const lector = r.body.getReader();
        const dec = new TextDecoder();
        for (;;) {
          const { done, value } = await lector.read();
          if (done) break;
          acumulado += dec.decode(value, { stream: true });
          const parcial = acumulado;
          setMensajes((ms) => [...ms.slice(0, -1), { ...ms[ms.length - 1], content: parcial }]);
        }
        if (vozOn && sinMedios(acumulado)) void hablar(sinMedios(acumulado));
      } catch (e) {
        if (ctrl.signal.aborted) return;
        const msg = e instanceof Error ? e.message : "No se pudo conectar.";
        setMensajes((ms) => [...ms.slice(0, -1), { role: "assistant", content: msg, at: Date.now(), error: true }]);
      } finally {
        setPensando(false);
        abortRef.current = null;
      }
    },
    [texto, adjunto, pensando, mensajes, agente.id, vozOn, hablar, visita],
  );

  const purgar = () => {
    abortRef.current?.abort();
    audioRef.current?.pause();
    localStorage.removeItem(claveHistorial(agente.id));
    setMensajes([saludo()]);
    setPensando(false);
  };

  const dictar = () => {
    if (dictando) {
      recRef.current?.stop();
      return;
    }
    const w = window as unknown as { SpeechRecognition?: new () => Reconocedor; webkitSpeechRecognition?: new () => Reconocedor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) {
      setAviso("Este navegador no permite dictar. Prueba con Chrome.");
      return;
    }
    const rec = new Ctor();
    rec.lang = "es-ES";
    rec.interimResults = true;
    rec.continuous = false;
    const previo = texto ? `${texto} ` : "";
    rec.onresult = (e) => {
      let dicho = "";
      for (let i = 0; i < e.results.length; i++) dicho += e.results[i][0].transcript;
      setTexto(previo + dicho);
    };
    rec.onend = () => setDictando(false);
    rec.onerror = () => {
      setDictando(false);
      setAviso("No se pudo usar el micrófono.");
    };
    recRef.current = rec;
    setDictando(true);
    rec.start();
  };

  const adjuntar = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_ADJUNTO) {
      setAviso("El archivo es muy grande (máximo 100 KB de texto).");
      return;
    }
    const contenido = await f.text();
    setAdjunto({ nombre: f.name, contenido });
  };

  const ultimo = mensajes[mensajes.length - 1];

  return (
    <div className="modal-fondo pixel-ui" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="chat-2077" role="dialog" aria-label={`Chat con ${agente.name}`}>
        <div className="chat-2077__hud">
          {visita ? (
            <>
              <span>
                <b>▶ VISITA</b> // OFICINAS DE PYMIA.LAT EN DUBÁI
              </span>
              <span>{restan !== null && <>MENSAJES DE HOY: <b>{restan}</b></>}</span>
            </>
          ) : (
            <>
              <span>
                <b>{deCasa ? "📹 VIDEOLLAMADA" : "▶ ENLACE"}</b> // {deCasa ? "HOME OFFICE" : areaDe(agente).toUpperCase()}
                {dueno && (
                  <>
                    {" "}· MODELO: <b>{NOMBRE_MODELO[modelo] ?? (modelo || "—")}</b>
                  </>
                )}
              </span>
              <span>
                HABILIDADES: <b>{habilidades.length}</b>
                {dueno && (
                  <>
                    {" "}· VOZ: <b>{enLlamada ? "EN VIVO" : vozOn ? "SÍ" : "NO"}</b>
                  </>
                )}
              </span>
            </>
          )}
        </div>

        <div className="chat-2077__header">
          <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
            <div className={`chat-2077__avatar${deCasa ? " chat-2077__avatar--foto" : ""}`}>{avatar && <img src={avatar} alt="" />}</div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span className="chat-2077__name">{agente.name}</span>
                <span className="chat-2077__badge">{areaDe(agente)}</span>
              </div>
              <div className="chat-2077__role">{rol}</div>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
            <div className={`chat-2077__pulse${pensando ? " chat-2077__pulse--vivo" : ""}`} aria-hidden>
              <span /><span /><span /><span /><span />
            </div>
            {dueno && agenteVoz && (
              <button
                className={`chat-2077__tool chat-2077__llamar${enLlamada ? " chat-2077__llamar--on" : ""}`}
                disabled={llamada.estado === "conectando"}
                onClick={() => void (enLlamada ? llamada.colgar() : llamada.llamar())}
                title={enLlamada ? "Colgar" : `Hablar en vivo con ${agente.name} (ElevenLabs)`}
              >
                {llamada.estado === "conectando" ? "CONECTANDO…" : enLlamada ? "■ COLGAR" : "📞 LLAMAR"}
              </button>
            )}
            {dueno && (
              <button
                className={`chat-2077__tool${panelVoz ? " chat-2077__tool--on" : ""}`}
                onClick={() => setPanelVoz((v) => !v)}
                title="Configurar el agente de voz de ElevenLabs"
              >
                ⚙ VOZ
              </button>
            )}
            <button className="chat-2077__tool" onClick={purgar} title="Borrar la conversación">PURGAR</button>
            <button className="chat-2077__close" onClick={onClose} aria-label="Cerrar">✕</button>
          </div>
        </div>

        {dueno && panelVoz && (
          <PanelVoz
            agente={agente}
            rol={rol}
            asignado={agenteVoz}
            onAsignado={(a) => {
              setAgenteVoz(a);
              if (!a) void llamada.colgar();
            }}
            vozLectura={vozLectura}
            onVozLectura={setVozLectura}
          />
        )}
        {enLlamada && (
          <div className="voz-barra">
            <span className={`voz-barra__punto voz-barra__punto--${llamada.estado}`} />
            {{ conectando: "Conectando…", hablando: `${agente.name} está hablando`, escuchando: "Te escucha… habla cuando quieras" }[llamada.estado as "conectando" | "hablando" | "escuchando"]}
            <span className="voz-barra__via">vía {agenteVoz?.nombre}</span>
          </div>
        )}
        {llamada.error && <div className="chat-2077__adjunto" style={{ color: "#ffb3c7" }}>📞 {llamada.error}</div>}
        <div className="chat-2077__stream" ref={streamRef}>
          {mensajes.map((m, i) => {
            const yo = m.role === "user";
            const clase = `chat-2077__msg${yo ? " chat-2077__msg--yo" : ""}${m.error ? " chat-2077__msg--error" : ""}`;
            const escribiendo = pensando && m === ultimo && !yo;
            return (
              <div key={i} className={clase}>
                <div className="chat-2077__meta">
                  <b>{yo ? (visita ? "VOS" : "TÚ") : agente.name.toUpperCase()}</b> · {hora(m.at)}{m.voz ? " · 📞 VOZ" : ""}
                </div>
                <div className="chat-2077__packet">
                  <Contenido texto={m.content} onDerivar={pensando ? undefined : onDerivar} modo={modo} />
                  {escribiendo && <span className="chat-2077__cursor" />}
                </div>
              </div>
            );
          })}
        </div>

        {aviso && <div className="chat-2077__adjunto" style={{ color: "#ffb3c7" }}>{aviso}</div>}
        {adjunto && (
          <div className="chat-2077__adjunto">
            📎 {adjunto.nombre}
            <button onClick={() => setAdjunto(null)} aria-label="Quitar adjunto">✕</button>
          </div>
        )}

        <div className="chat-2077__chips">
          {chips.map((c) => (
            <button key={c} disabled={pensando} onClick={() => void enviar(c)}>⚡ {c}</button>
          ))}
        </div>

        <div className="chat-2077__input">
          <button className="chat-2077__modo chat-2077__modo--on" title="Chat de texto" onClick={() => textareaRef.current?.focus()}>💬</button>
          <button className={`chat-2077__modo${dictando ? " chat-2077__modo--rec" : ""}`} title="Dictar por voz" onClick={dictar}>🎤</button>
          {dueno && (
          <button
            className={`chat-2077__modo${vozOn ? " chat-2077__modo--on" : ""}`}
            title={vozOn ? "Respuestas con voz: activado" : "Leer las respuestas en voz alta (ElevenLabs)"}
            onClick={() => {
              setVozOn((v) => !v);
              if (vozOn) audioRef.current?.pause();
            }}
          >
            🔊
          </button>
          )}
          {!visita && <button className="chat-2077__clip" title="Adjuntar un archivo de texto" onClick={() => fileRef.current?.click()}>📎</button>}
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.md,.csv,.json,.html,.xml,text/*"
            hidden
            onChange={(e) => {
              void adjuntar(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <span className="chat-2077__prompt" aria-hidden>›</span>
          <textarea
            ref={textareaRef}
            className="chat-2077__textarea"
            rows={1}
            placeholder={visita ? `Escribile a ${agente.name} — Enter para enviar` : `Escribe a ${agente.name} — Enter para enviar`}
            maxLength={visita ? 1000 : undefined}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void enviar();
              }
            }}
          />
          <button className="chat-2077__send" disabled={pensando || (!texto.trim() && !adjunto) || restan === 0} onClick={() => void enviar()}>
            ENVIAR ↵
          </button>
        </div>
        {visita && (
          <div className="chat-2077__legal">
            Si dejás tus datos, el equipo de Pymia.Lat los usa solo para contactarte (
            <a href="https://pymia.lat/privacidad" target="_blank" rel="noreferrer">
              privacidad
            </a>
            ). Para hablar con los 21 expertos hace falta ser miembro.
          </div>
        )}
      </div>
    </div>
  );
}
