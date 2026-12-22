"use client";

/**
 * Los leads de la visita pública: los registran DIANA y VENUS cuando un
 * visitante deja sus datos. El dueño los marca como contactados o descartados.
 */

import { useEffect, useState } from "react";
import type { EstadoLead, Lead } from "@/lib/leads";
import { fechaCorta, pedir } from "./redes-cliente";

type LeadVisible = Omit<Lead, "visitante">;

const INTERES: Record<string, string> = {
  evaluador: "Evaluador ADN",
  diagnostico: "Diagnóstico Digital",
  express: "Automatización Express",
  total: "Transformación Total",
  membresia: "Membresía",
  otro: "Otro",
};

export function Leads({ onNuevos }: { onNuevos?: (n: number) => void }) {
  const [items, setItems] = useState<LeadVisible[] | null>(null);
  const [verTodos, setVerTodos] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const poner = (xs: LeadVisible[]) => {
    setItems(xs);
    onNuevos?.(xs.filter((x) => x.estado === "nuevo").length);
  };

  useEffect(() => {
    pedir<{ items: LeadVisible[] }>("/api/leads").then((r) => poner(r.items)).catch((e: Error) => { setError(e.message); setItems([]); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const cambiar = async (id: string, estado: EstadoLead) => {
    try {
      poner((await pedir<{ items: LeadVisible[] }>("/api/leads", { method: "PATCH", body: JSON.stringify({ id, estado }) })).items);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo.");
    }
  };

  const visibles = (items ?? []).filter((x) => verTodos || x.estado === "nuevo");
  const enlace = (c: string) => (c.includes("@") ? `mailto:${c}` : `https://wa.me/${c.replace(/\D/g, "")}`);

  return (
    <>
      <label className="ho-linea ho-gris">
        <input type="checkbox" checked={verTodos} onChange={(e) => setVerTodos(e.target.checked)} /> Mostrar también los contactados y descartados
      </label>
      {error && <div className="ho-vacio">{error}</div>}
      {items === null && <div className="ho-vacio">Cargando…</div>}
      {items && visibles.length === 0 && (
        <div className="ho-vacio">
          Sin leads nuevos.
          <br />
          <small>Cuando alguien visite la oficina (oficina.pymia.lat/visita) y deje sus datos, aparece acá.</small>
        </div>
      )}
      {visibles.map((l) => (
        <div key={l.id} className={`lead lead--${l.estado}`}>
          <div className="lead__cabeza">
            <b>
              {l.nombre}
              {l.empresa ? ` · ${l.empresa}` : ""}
            </b>
            <small>
              {l.agente.toUpperCase()} · {fechaCorta(l.creado)} · {INTERES[l.interes] ?? l.interes}
            </small>
          </div>
          {l.resumen && <p>{l.resumen}</p>}
          <p className="lead__dato">
            <b>Contacto:</b>{" "}
            <a href={enlace(l.contacto)} target="_blank" rel="noreferrer">
              {l.contacto}
            </a>
            {l.rubro && (
              <>
                {" "}· <b>Rubro:</b> {l.rubro}
              </>
            )}
            {l.tamano && (
              <>
                {" "}· <b>Tamaño:</b> {l.tamano}
              </>
            )}
          </p>
          <div className="ajustes__acciones" style={{ marginTop: 8 }}>
            {l.estado !== "contactado" && (
              <button className="ajustes__primario" onClick={() => void cambiar(l.id, "contactado")}>
                ✓ CONTACTADO
              </button>
            )}
            {l.estado !== "descartado" && (
              <button className="chat-2077__tool" onClick={() => void cambiar(l.id, "descartado")}>
                DESCARTAR
              </button>
            )}
            {l.estado !== "nuevo" && (
              <button className="chat-2077__tool" onClick={() => void cambiar(l.id, "nuevo")}>
                VOLVER A NUEVO
              </button>
            )}
          </div>
        </div>
      ))}
    </>
  );
}
