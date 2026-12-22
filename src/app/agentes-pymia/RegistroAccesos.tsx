"use client";

/**
 * Ajustes → Registro de accesos: quién entró, quién falló la contraseña,
 * bloqueos, cambios de miembros y leads. Lo escribe el servidor (src/lib/registro.ts).
 */

import { useEffect, useState } from "react";
import type { Evento } from "@/lib/registro";
import { pedir } from "./redes-cliente";

const TEXTO: Record<Evento["tipo"], string> = {
  entrada: "✅ Entró",
  fallo: "❌ Contraseña equivocada",
  bloqueo: "⛔ IP bloqueada 15 min",
  "bloqueo-general": "🚨 Login cerrado 15 min (muchos fallos)",
  salida: "↩ Salió",
  "miembro-alta": "👥 Alta de miembro",
  "miembro-baja": "👥 Baja de miembro",
  "miembro-reactivado": "👥 Miembro reactivado",
  "miembro-clave": "🔑 Contraseña nueva de miembro",
  "miembro-borrado": "🗑 Miembro borrado",
  lead: "🧲 Lead nuevo",
};

export function RegistroAccesos() {
  const [items, setItems] = useState<Evento[] | null>(null);
  const [ver, setVer] = useState(false);

  useEffect(() => {
    if (ver && items === null) pedir<{ items: Evento[] }>("/api/accesos").then((r) => setItems(r.items)).catch(() => setItems([]));
  }, [ver, items]);

  const fallos = (items ?? []).filter((e) => e.tipo === "fallo" || e.tipo.startsWith("bloqueo")).length;

  return (
    <div className="ajustes__seccion">
      <div className="ajustes__titulo">
        <span>🛡 Registro de accesos</span>
        <small>{items ? `últimos ${items.length}${fallos ? ` · ${fallos} fallos o bloqueos` : ""}` : ""}</small>
      </div>
      <p className="ajustes__ayuda">Quién entró a la oficina, los intentos fallidos y los cambios de miembros. Si ves entradas que no reconocés, cambiá la contraseña.</p>
      {!ver ? (
        <button className="chat-2077__tool" onClick={() => setVer(true)}>VER EL REGISTRO</button>
      ) : items === null ? (
        <p className="ajustes__ayuda">Cargando…</p>
      ) : items.length === 0 ? (
        <p className="ajustes__ayuda">Todavía no hay eventos.</p>
      ) : (
        <div className="registro">
          {items.map((e, i) => (
            <div key={i} className={`registro__fila${e.tipo === "fallo" || e.tipo.startsWith("bloqueo") ? " registro__fila--mal" : ""}`}>
              <span className="registro__fecha">{new Date(e.fecha).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
              <span>{TEXTO[e.tipo] ?? e.tipo}</span>
              <span className="ho-gris">
                {e.quien}
                {e.detalle ? ` · ${e.detalle}` : ""} · {e.ip}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
