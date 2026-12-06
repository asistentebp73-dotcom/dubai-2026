"use client";

/**
 * Ajustes → quién piensa por los agentes (Gemini o Claude) y el tope de uso
 * por día, con lo que ya se usó hoy.
 */

import { useEffect, useState } from "react";

export interface EstadoCerebro {
  cerebro: string;
  vertex: { archivo: string | null };
  anthropic: { llave: string | null };
  gemini: { modelo: string; modelos: string[] };
  limites: Limites;
  usoHoy: Limites;
}
interface Limites {
  mensajes: number;
  imagenes: number;
  videos: number;
}

const NOMBRE_GEMINI: Record<string, string> = {
  "gemini-3.8-flash": "Gemini 3.8 Flash — rápido y barato (recomendado)",
  "gemini-3.5-flash-lite": "Gemini 3.5 Flash-Lite — el más barato",
  "gemini-4-hydrogen": "Gemini 4 Hydrogen — el más capaz, más caro",
};

const TOPES: { k: keyof Limites; nombre: string; ayuda: string }[] = [
  { k: "mensajes", nombre: "Mensajes", ayuda: "respuestas de los agentes (cada experto que convoca ORION cuenta uno)" },
  { k: "imagenes", nombre: "Imágenes", ayuda: "unos US$0,04 cada una" },
  { k: "videos", nombre: "Videos", ayuda: "los más caros: dejalo bajo" },
];

export function CerebroYLimites({ estado, onEstado }: { estado: EstadoCerebro | null; onEstado: (e: EstadoCerebro) => void }) {
  const [cerebro, setCerebro] = useState("");
  const [gemini, setGemini] = useState("");
  const [topes, setTopes] = useState<Record<keyof Limites, string>>({ mensajes: "", imagenes: "", videos: "" });
  const [aviso, setAviso] = useState<{ donde: "cerebro" | "topes"; ok: boolean; texto: string } | null>(null);

  useEffect(() => {
    if (!estado) return;
    setCerebro(estado.cerebro);
    setGemini(estado.gemini.modelo);
    setTopes({ mensajes: String(estado.limites.mensajes), imagenes: String(estado.limites.imagenes), videos: String(estado.limites.videos) });
  }, [estado]);

  const hayVertex = Boolean(estado?.vertex.archivo);
  const opciones = [
    { id: "gemini", titulo: "Gemini en Vertex", detalle: "Usa tus créditos de Google Cloud. Recomendado para probar.", ok: hayVertex, falta: "Falta la cuenta de servicio de Vertex." },
    { id: "vertex", titulo: "Claude en Vertex", detalle: "Necesita la cuota de Claude aprobada por Google.", ok: hayVertex, falta: "Falta la cuenta de servicio de Vertex." },
    { id: "anthropic", titulo: "Claude con llave propia", detalle: "Se factura en tu cuenta de Claude.", ok: Boolean(estado?.anthropic.llave), falta: "Primero guardá la llave de Claude, más abajo." },
  ];

  const enviar = async (cuerpo: object, donde: "cerebro" | "topes", texto: string) => {
    setAviso(null);
    try {
      const r = await fetch("/api/config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "No se pudo guardar.");
      onEstado(j);
      setAviso({ donde, ok: true, texto });
    } catch (e) {
      setAviso({ donde, ok: false, texto: e instanceof Error ? e.message : "No se pudo guardar." });
    }
  };

  const etiqueta = (donde: "cerebro" | "topes") =>
    aviso?.donde === donde && <span className={`ajustes__estado ${aviso.ok ? "ajustes__estado--ok" : "ajustes__estado--mal"}`}>{aviso.ok ? "✓" : "✕"} {aviso.texto}</span>;

  return (
    <>
      <div className="ajustes__seccion">
        <div className="ajustes__titulo">
          <span>🧠 Cerebro de los agentes</span>
          <small>Ahora: {opciones.find((o) => o.id === estado?.cerebro)?.titulo ?? "—"}</small>
        </div>
        <div className="ajustes__ayuda">Quién piensa y responde en el chat. Podés cambiarlo cuando quieras; las conversaciones se mantienen.</div>
        <div className="cerebro__opciones" role="radiogroup" aria-label="Cerebro">
          {opciones.map((o) => (
            <label key={o.id} className={`cerebro__opcion${cerebro === o.id ? " cerebro__opcion--on" : ""}${o.ok ? "" : " cerebro__opcion--off"}`}>
              <input type="radio" name="cerebro" value={o.id} checked={cerebro === o.id} disabled={!o.ok} onChange={() => setCerebro(o.id)} />
              <span>
                <b>{o.titulo}</b>
                <small>{o.ok ? o.detalle : o.falta}</small>
              </span>
            </label>
          ))}
        </div>
        {cerebro === "gemini" && (
          <label className="ajustes__campo">
            Modelo de Gemini
            <select value={gemini} onChange={(e) => setGemini(e.target.value)}>
              {(estado?.gemini.modelos ?? []).map((m) => (
                <option key={m} value={m}>{NOMBRE_GEMINI[m] ?? m}</option>
              ))}
            </select>
          </label>
        )}
        <div className="ajustes__acciones">
          <button className="ajustes__primario" disabled={!cerebro} onClick={() => void enviar({ cerebro, geminiModel: gemini }, "cerebro", "Guardado.")}>GUARDAR</button>
          {etiqueta("cerebro")}
        </div>
      </div>

      <div className="ajustes__seccion">
        <div className="ajustes__titulo">
          <span>⏱ Límite diario</span>
          <small>Vuelve a cero cada día</small>
        </div>
        <div className="ajustes__ayuda">Un freno para no gastar de más: al llegar al tope, los agentes dejan de responder (o de crear imágenes y videos) hasta mañana. 0 = sin tope.</div>
        {TOPES.map(({ k, nombre, ayuda }) => {
          const usado = estado?.usoHoy[k] ?? 0;
          const tope = estado?.limites[k] ?? 0;
          const pct = tope ? Math.min(100, (usado / tope) * 100) : 0;
          return (
            <div key={k} className="tope">
              <label className="ajustes__campo tope__campo">
                <span>
                  {nombre} por día <small>· {ayuda}</small>
                </span>
                <input type="number" min={0} max={10000} step={1} inputMode="numeric" value={topes[k]} onChange={(e) => setTopes((t) => ({ ...t, [k]: e.target.value }))} />
              </label>
              <div className="tope__uso">
                <div className="tope__barra"><i style={{ width: `${pct}%` }} className={pct >= 100 ? "tope__lleno" : ""} /></div>
                <small>Hoy: {usado}{tope ? ` de ${tope}` : " (sin tope)"}</small>
              </div>
            </div>
          );
        })}
        <div className="ajustes__acciones">
          <button
            className="ajustes__primario"
            onClick={() =>
              void enviar({ limites: { mensajes: Number(topes.mensajes) || 0, imagenes: Number(topes.imagenes) || 0, videos: Number(topes.videos) || 0 } }, "topes", "Topes guardados.")
            }
          >
            GUARDAR
          </button>
          {etiqueta("topes")}
        </div>
      </div>
    </>
  );
}
