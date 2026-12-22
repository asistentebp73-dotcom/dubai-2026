"use client";

/**
 * La bandeja del dueño: lo único que le llega personalmente. EUNOMIA, HERMES
 * y ATHENA escalan acá lo urgente o relevante; lo demás lo resuelven ellos.
 */

import { useEffect, useRef, useState } from "react";
import { agenteRedes } from "@/lib/redes-equipo";
import { fechaCorta, pedir, type Escalado } from "./redes-cliente";
import { Leads } from "./Leads";

const NOMBRE: Record<string, string> = { athena: "ATHENA", diana: "DIANA", venus: "VENUS", seguridad: "🛡 SEGURIDAD" };

export function Bandeja({ onClose, onLlamar, onCambio }: { onClose: () => void; onLlamar: (id: string) => void; onCambio: (pendientes: number) => void }) {
  const [items, setItems] = useState<Escalado[] | null>(null);
  const [verResueltos, setVerResueltos] = useState(false);
  const [pestana, setPestana] = useState<"bandeja" | "leads">("bandeja");
  const [leadsNuevos, setLeadsNuevos] = useState<number | null>(null);
  const cambioRef = useRef(onCambio);
  cambioRef.current = onCambio;

  const poner = (xs: Escalado[]) => {
    setItems(xs);
    cambioRef.current(xs.filter((x) => !x.resuelto).length);
  };

  useEffect(() => {
    pedir<{ items: Escalado[] }>("/api/bandeja").then((r) => poner(r.items)).catch(() => setItems([]));
    pedir<{ items: { estado: string }[] }>("/api/leads").then((r) => setLeadsNuevos(r.items.filter((x) => x.estado === "nuevo").length)).catch(() => {});
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const resolver = async (id: string, resuelto: boolean) => poner((await pedir<{ items: Escalado[] }>("/api/bandeja", { method: "PATCH", body: JSON.stringify({ id, resuelto }) })).items);

  const visibles = (items ?? []).filter((x) => verResueltos || !x.resuelto).sort((a, b) => Number(Boolean(a.resuelto)) - Number(Boolean(b.resuelto)) || (a.prioridad === b.prioridad ? b.creado.localeCompare(a.creado) : a.prioridad === "urgente" ? -1 : 1));

  return (
    <div className="modal-fondo pixel-ui" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="chat-2077" role="dialog" aria-label="Tu bandeja">
        <div className="chat-2077__hud">
          <span>
            <b>▶ BANDEJA</b> // SOLO LO URGENTE O RELEVANTE
          </span>
          <span>LO DEMÁS LO RESUELVE TU EQUIPO</span>
        </div>
        <div className="chat-2077__header">
          <div>
            <div className="chat-2077__name">Tu bandeja</div>
            <div className="chat-2077__role">Lo que tus agentes no pueden decidir sin vos.</div>
          </div>
          <button className="chat-2077__close" onClick={onClose} aria-label="Cerrar">✕</button>
        </div>
        <div className="ajustes__lista">
          <div className="tabs-bandeja">
            <button className={pestana === "bandeja" ? "ajustes__primario" : "chat-2077__tool"} onClick={() => setPestana("bandeja")}>
              📥 PENDIENTES
            </button>
            <button className={pestana === "leads" ? "ajustes__primario" : "chat-2077__tool"} onClick={() => setPestana("leads")}>
              🧲 LEADS DE LA VISITA{leadsNuevos ? ` (${leadsNuevos})` : ""}
            </button>
          </div>
          {pestana === "leads" ? (
            <Leads onNuevos={setLeadsNuevos} />
          ) : (
          <>
          <label className="ho-linea ho-gris">
            <input type="checkbox" checked={verResueltos} onChange={(e) => setVerResueltos(e.target.checked)} /> Mostrar los resueltos
          </label>
          {items === null && <div className="ho-vacio">Cargando…</div>}
          {items && visibles.length === 0 && (
            <div className="ho-vacio">
              Nada pendiente. 🎉
              <br />
              <small>Cuando EUNOMIA, HERMES o ATHENA necesiten tu decisión, o DIANA y VENUS registren un lead, te lo dejan acá.</small>
            </div>
          )}
          {visibles.map((x) => {
            const de = agenteRedes(x.de)?.nombre ?? NOMBRE[x.de] ?? x.de.toUpperCase();
            return (
              <div key={x.id} className={`ho-escalado ho-escalado--${x.prioridad}${x.resuelto ? " ho-escalado--resuelto" : ""}`}>
                <div className="ho-escalado__cabeza">
                  <span className={`ho-prioridad ho-prioridad--${x.prioridad}`}>{x.prioridad === "urgente" ? "🔴 URGENTE" : "🟡 RELEVANTE"}</span>
                  <b>{x.asunto}</b>
                  <small>
                    {de} · {fechaCorta(x.creado)}
                  </small>
                </div>
                {x.detalle && <p>{x.detalle}</p>}
                {x.pide && (
                  <p className="ho-escalado__pide">
                    <b>Necesita de vos:</b> {x.pide}
                  </p>
                )}
                <div className="ajustes__acciones">
                  {(agenteRedes(x.de) || x.de === "athena") && (
                    <button className="chat-2077__tool" onClick={() => onLlamar(x.de)}>
                      {agenteRedes(x.de) ? "📹" : "🛗"} HABLAR CON {de}
                    </button>
                  )}
                  {x.resuelto ? (
                    <button className="chat-2077__tool" onClick={() => void resolver(x.id, false)}>REABRIR</button>
                  ) : (
                    <button className="ajustes__primario" onClick={() => void resolver(x.id, true)}>✓ RESUELTO</button>
                  )}
                </div>
              </div>
            );
          })}
          </>
          )}
        </div>
      </div>
    </div>
  );
}
