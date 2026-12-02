"use client";

/**
 * En Ajustes → ElevenLabs: la voz y el agente de voz en vivo de cada agente
 * de la oficina, en una sola tabla. Cada cambio se guarda al momento.
 */

import { useEffect, useState } from "react";
import { areaDe, TEAM } from "./equipo";

interface Opcion {
  id: string;
  nombre: string;
}
type Estado = { ok: boolean; texto: string } | "guardando";

export function VocesEquipo({
  hayLlave,
  vocesIni,
  agentesIni,
  onCrear,
}: {
  hayLlave: boolean;
  vocesIni: Record<string, string>;
  agentesIni: Record<string, string>;
  onCrear: (agenteId: string) => void;
}) {
  const [voces, setVoces] = useState<Opcion[] | null>(null);
  const [agentes, setAgentes] = useState<Opcion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [vozDe, setVozDe] = useState(vocesIni);
  const [agenteDe, setAgenteDe] = useState(agentesIni);
  const [estado, setEstado] = useState<Record<string, Estado>>({});

  useEffect(() => setVozDe(vocesIni), [vocesIni]);
  useEffect(() => setAgenteDe(agentesIni), [agentesIni]);

  useEffect(() => {
    if (!hayLlave) return;
    const cargar = async (url: string, campo: string) => {
      const r = await fetch(url);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? `Error ${r.status}`);
      return j[campo] as Opcion[];
    };
    Promise.all([cargar("/api/eleven/voces", "voces"), cargar("/api/eleven/agentes", "agentes")])
      .then(([v, a]) => {
        setVoces(v);
        setAgentes(a);
        setError(null);
      })
      .catch((e) => setError(e.message));
  }, [hayLlave]);

  const guardar = async (agenteId: string, tipo: "voz" | "agente", valor: string) => {
    const clave = `${agenteId}:${tipo}`;
    setEstado((s) => ({ ...s, [clave]: "guardando" }));
    const [url, cuerpo] =
      tipo === "voz"
        ? ["/api/eleven/voz-agente", { agenteId, voiceId: valor }]
        : ["/api/eleven/asignar", { agenteId, elevenAgentId: valor }];
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      setEstado((s) => ({ ...s, [clave]: { ok: false, texto: j.error ?? `Error ${r.status}` } }));
      return;
    }
    if (tipo === "voz") setVozDe((m) => ({ ...m, [agenteId]: valor }));
    else setAgenteDe((m) => ({ ...m, [agenteId]: valor }));
    setEstado((s) => ({ ...s, [clave]: { ok: true, texto: valor ? "Guardado" : "Quitado" } }));
  };

  const marca = (clave: string) => {
    const e = estado[clave];
    if (!e) return null;
    if (e === "guardando") return <span className="voces__marca">…</span>;
    return <span className={`voces__marca ${e.ok ? "voces__marca--ok" : "voces__marca--mal"}`} title={e.texto}>{e.ok ? "✓" : "✕"}</span>;
  };

  return (
    <div className="ajustes__seccion">
      <div className="ajustes__titulo">
        <span>👥 Voz de cada agente</span>
        <small>ElevenLabs</small>
      </div>
      <div className="ajustes__ayuda">
        <b>Voz (🔊):</b> con la que lee sus respuestas del chat. <b>Agente en vivo (📞):</b> el agente de ElevenLabs con el que hablas por micrófono; elige uno de tu cuenta o pulsa CREAR para hacerlo desde aquí.
      </div>
      {!hayLlave && <div className="ajustes__estado ajustes__estado--espera">Primero guarda la llave de ElevenLabs aquí arriba.</div>}
      {error && <div className="ajustes__estado ajustes__estado--mal">✕ {error}</div>}
      {hayLlave && !error && (
        <div className="voces">
          <div className="voces__fila voces__fila--cabecera">
            <span>Agente</span>
            <span>Voz (🔊)</span>
            <span>Agente en vivo (📞)</span>
            <span />
          </div>
          {TEAM.map((t) => {
            const vozActual = vozDe[t.id] ?? "";
            const agActual = agenteDe[t.id] ?? "";
            const vozDesconocida = vozActual && voces && !voces.some((v) => v.id === vozActual);
            const agDesconocido = agActual && agentes && !agentes.some((a) => a.id === agActual);
            return (
              <div key={t.id} className="voces__fila">
                <span className="voces__nombre">
                  {t.name} <small>{areaDe(t)}</small>
                </span>
                <span className="voces__celda">
                  <select value={vozActual} disabled={!voces} onChange={(e) => void guardar(t.id, "voz", e.target.value)}>
                    <option value="">{voces ? "Voz por defecto" : "Cargando…"}</option>
                    {vozDesconocida && <option value={vozActual}>{vozActual} (no está en la cuenta)</option>}
                    {voces?.map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>)}
                  </select>
                  {marca(`${t.id}:voz`)}
                </span>
                <span className="voces__celda">
                  <select value={agActual} disabled={!agentes} onChange={(e) => void guardar(t.id, "agente", e.target.value)}>
                    <option value="">{agentes ? "— Ninguno —" : "Cargando…"}</option>
                    {agDesconocido && <option value={agActual}>{agActual} (no está en la cuenta)</option>}
                    {agentes?.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                  </select>
                  {marca(`${t.id}:agente`)}
                </span>
                <button className="chat-2077__tool" onClick={() => onCrear(t.id)} title={`Crear en ElevenLabs el agente de voz de ${t.name}`}>
                  CREAR
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
