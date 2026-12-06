"use client";

/**
 * Voz en vivo con un agente de ElevenLabs.
 *
 * - `PanelVoz`: configura qué agente de ElevenLabs le toca a este agente de la
 *   oficina. Se puede crear uno nuevo aquí mismo, elegir uno de la cuenta o
 *   pegar su ID.
 * - `useLlamada`: abre y cuelga la conversación por micrófono. Aquí no piensa
 *   Claude: responde el agente de ElevenLabs, sin pausas y con interrupciones.
 *
 * La llave de ElevenLabs nunca llega al navegador: el servidor entrega un token
 * temporal por llamada.
 */

import { Conversation } from "@elevenlabs/client";
import { useCallback, useEffect, useRef, useState } from "react";
import { areaDe, type Tenant } from "./equipo";

export type EstadoLlamada = "parado" | "conectando" | "hablando" | "escuchando";
type Sesion = Awaited<ReturnType<typeof Conversation.startSession>>;

export function useLlamada(agenteId: string, onTurno: (rol: "user" | "assistant", texto: string) => void) {
  const [estado, setEstado] = useState<EstadoLlamada>("parado");
  const [error, setError] = useState<string | null>(null);
  const sesionRef = useRef<Sesion | null>(null);
  const turnoRef = useRef(onTurno);
  turnoRef.current = onTurno;

  const colgar = useCallback(async () => {
    const s = sesionRef.current;
    sesionRef.current = null;
    setEstado("parado");
    await s?.endSession().catch(() => {});
  }, []);

  // Cerrar el chat cuelga: dejar el micrófono abierto sería lo peor posible.
  useEffect(() => () => void sesionRef.current?.endSession().catch(() => {}), []);

  const llamar = useCallback(async () => {
    setError(null);
    setEstado("conectando");
    try {
      const r = await fetch(`/api/eleven/llamada/${agenteId}`);
      const d = (await r.json().catch(() => ({}))) as { token?: string; url?: string; error?: string };
      if (!r.ok) throw new Error(d.error ?? `Error ${r.status}`);
      // El permiso del micrófono se pide antes, para explicar bien si se niega.
      await navigator.mediaDevices.getUserMedia({ audio: true });
      const transporte = d.token
        ? ({ conversationToken: d.token, connectionType: "webrtc" } as const)
        : ({ signedUrl: d.url!, connectionType: "websocket" } as const);
      sesionRef.current = await Conversation.startSession({
        ...transporte,
        onModeChange: ({ mode }) => setEstado(mode === "speaking" ? "hablando" : "escuchando"),
        onMessage: ({ message, role }) => message?.trim() && turnoRef.current(role === "user" ? "user" : "assistant", message),
        onDisconnect: () => {
          sesionRef.current = null;
          setEstado("parado");
        },
        onError: (m: string) => setError(String(m)),
      });
      setEstado("escuchando");
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(/Permission|NotAllowed/i.test(msg) ? "El navegador no dio permiso para usar el micrófono." : msg);
      setEstado("parado");
    }
  }, [agenteId]);

  return { estado, error, llamar, colgar };
}

// ─── Panel de configuración ───────────────────────────────────────────────────

interface Opcion {
  id: string;
  nombre: string;
}

export function promptPorDefecto(t: Tenant, rol: string) {
  return [
    `Eres ${t.name}, del área de ${areaDe(t)} en PYMIA.LAT HQ, la agencia de inteligencia artificial de Pymia.Lat. Tu rol: ${rol}.`,
    "Hablas en directo por voz con alguien del equipo. Habla en español natural, con frases cortas, como en una conversación.",
    "Si te preguntan algo que no sabes, dilo en vez de inventarlo. No digas que hiciste algo que no hiciste.",
  ].join("\n\n");
}

export function PanelVoz({
  agente,
  rol,
  asignado,
  onAsignado,
  vozLectura,
  onVozLectura,
}: {
  agente: Tenant;
  rol: string;
  asignado: Opcion | null;
  onAsignado: (a: Opcion | null) => void;
  /** Voz con la que 🔊 lee sus respuestas ("" = la voz por defecto). */
  vozLectura: string;
  onVozLectura: (id: string) => void;
}) {
  const [modo, setModo] = useState<"crear" | "elegir" | "pegar">(asignado ? "elegir" : "crear");
  const [agentes, setAgentes] = useState<Opcion[] | null>(null);
  const [voces, setVoces] = useState<Opcion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [elegido, setElegido] = useState(asignado?.id ?? "");
  const [pegado, setPegado] = useState("");
  const [voz, setVoz] = useState("");
  const [saludo, setSaludo] = useState(`¡Hola! Soy ${agente.name}, de ${areaDe(agente)}. ¿En qué te ayudo?`);
  const [prompt, setPrompt] = useState(promptPorDefecto(agente, rol));

  useEffect(() => {
    const cargar = async (url: string, campo: "agentes" | "voces") => {
      const r = await fetch(url);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? `Error ${r.status}`);
      return j[campo] as Opcion[];
    };
    cargar("/api/eleven/agentes", "agentes")
      .then(setAgentes)
      .catch((e) => {
        setAgentes([]);
        setError(e.message);
      });
    cargar("/api/eleven/voces", "voces")
      .then((v) => {
        setVoces(v);
        // Para crear el agente en vivo, se propone la misma voz con la que ya lee.
        setVoz((actual) => actual || (v.some((x) => x.id === vozLectura) ? vozLectura : v[0]?.id) || "");
      })
      .catch((e) => {
        setVoces([]);
        setError(e.message);
      });
  }, []);

  const [vozMsg, setVozMsg] = useState<string | null>(null);
  // La voz de lectura llega a la vez que la lista de voces: cuando ambas están,
  // se propone esa misma voz para el agente en vivo.
  useEffect(() => {
    if (vozLectura && voces?.some((v) => v.id === vozLectura)) setVoz(vozLectura);
  }, [vozLectura, voces]);
  const cambiarLectura = async (id: string) => {
    setVozMsg("Guardando…");
    const r = await fetch("/api/eleven/voz-agente", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agenteId: agente.id, voiceId: id }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      setVozMsg(`✕ ${j.error ?? `Error ${r.status}`}`);
      return;
    }
    onVozLectura(id);
    setVozMsg("✓ Guardada");
  };

  const enviar = async (url: string, cuerpo: object) => {
    setOcupado(true);
    setError(null);
    try {
      const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? `Error ${r.status}`);
      const nuevo = j.elevenAgentId ? { id: j.elevenAgentId as string, nombre: j.nombre as string } : null;
      onAsignado(nuevo);
      if (nuevo) setAgentes((l) => (l && !l.some((a) => a.id === nuevo.id) ? [nuevo, ...l] : l));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="voz-panel">
      {error && <div className="ajustes__estado ajustes__estado--mal">✕ {error}</div>}
      <label className="ajustes__campo voz-panel__lectura">
        Voz con la que lee sus respuestas (🔊)
        <span className="voces__celda">
          <select value={vozLectura} disabled={!voces} onChange={(e) => void cambiarLectura(e.target.value)}>
            <option value="">{voces ? "Voz por defecto" : "Cargando…"}</option>
            {vozLectura && voces && !voces.some((v) => v.id === vozLectura) && <option value={vozLectura}>{vozLectura} (no está en la cuenta)</option>}
            {voces?.map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>)}
          </select>
          {vozMsg && <small>{vozMsg}</small>}
        </span>
      </label>

      <div className="voz-panel__subtitulo">📞 Agente de ElevenLabs para hablar en vivo</div>
      <div className="voz-panel__estado">
        {asignado ? (
          <>
            ✓ Agente de voz: <b>{asignado.nombre}</b> <code>{asignado.id}</code>
            <button className="chat-2077__tool" disabled={ocupado} onClick={() => void enviar("/api/eleven/asignar", { agenteId: agente.id, elevenAgentId: "" })}>QUITAR</button>
          </>
        ) : (
          <>Todavía no tiene agente de voz. Créalo aquí o asigna uno de tu cuenta de ElevenLabs.</>
        )}
      </div>

      <div className="voz-panel__tabs">
        {(["crear", "elegir", "pegar"] as const).map((m) => (
          <button key={m} className={modo === m ? "voz-panel__tab--on" : ""} onClick={() => setModo(m)}>
            {{ crear: "CREAR NUEVO", elegir: "ELEGIR DE MI CUENTA", pegar: "PEGAR ID" }[m]}
          </button>
        ))}
      </div>

      {modo === "crear" && (
        <div className="voz-panel__form">
          <label className="ajustes__campo">
            Voz
            <select value={voz} onChange={(e) => setVoz(e.target.value)} disabled={!voces}>
              {!voces && <option>Cargando voces…</option>}
              {voces?.length === 0 && <option value="">Sin voces disponibles</option>}
              {voces?.map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>)}
            </select>
          </label>
          <label className="ajustes__campo">
            Primer mensaje (lo que dice al contestar)
            <input value={saludo} onChange={(e) => setSaludo(e.target.value)} />
          </label>
          <label className="ajustes__campo">
            Instrucciones (el prompt del agente de voz)
            <textarea rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
          </label>
          <button
            className="ajustes__primario"
            disabled={ocupado || !voz || !prompt.trim()}
            onClick={() => void enviar("/api/eleven/crear", { agenteId: agente.id, voiceId: voz, primerMensaje: saludo, prompt })}
          >
            {ocupado ? "CREANDO…" : `CREAR AGENTE DE VOZ DE ${agente.name.toUpperCase()}`}
          </button>
        </div>
      )}

      {modo === "elegir" && (
        <div className="voz-panel__form">
          <label className="ajustes__campo">
            Agentes de tu cuenta de ElevenLabs
            <select value={elegido} onChange={(e) => setElegido(e.target.value)} disabled={!agentes}>
              <option value="">{agentes ? (agentes.length ? "— Elige un agente —" : "No hay agentes en la cuenta") : "Cargando…"}</option>
              {agentes?.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
            </select>
          </label>
          <button className="ajustes__primario" disabled={ocupado || !elegido} onClick={() => void enviar("/api/eleven/asignar", { agenteId: agente.id, elevenAgentId: elegido })}>
            ASIGNAR
          </button>
        </div>
      )}

      {modo === "pegar" && (
        <div className="voz-panel__form">
          <label className="ajustes__campo">
            ID del agente (en ElevenLabs → Agents → tu agente → copiar ID)
            <input value={pegado} spellCheck={false} placeholder="agent_…" onChange={(e) => setPegado(e.target.value)} />
          </label>
          <button className="ajustes__primario" disabled={ocupado || !pegado.trim()} onClick={() => void enviar("/api/eleven/asignar", { agenteId: agente.id, elevenAgentId: pegado })}>
            PROBAR Y ASIGNAR
          </button>
        </div>
      )}

    </div>
  );
}
