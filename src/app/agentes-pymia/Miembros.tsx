"use client";

/**
 * Ajustes → Miembros: el dueño da de alta a quien pagó la membresía (usuario y
 * contraseña), la da de baja o le cambia la contraseña. Un miembro entra por
 * /login con su usuario y habla con los 21 expertos; no ve nada del dueño.
 */

import { useEffect, useState } from "react";
import type { MiembroPublico } from "@/lib/miembros";
import { fechaCorta, pedir } from "./redes-cliente";

/** Una contraseña al azar, fácil de dictar (sin 0/O ni 1/l). */
function claveAlAzar() {
  const letras = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const r = crypto.getRandomValues(new Uint32Array(14));
  return Array.from(r, (n) => letras[n % letras.length]).join("");
}

export function Miembros() {
  const [items, setItems] = useState<MiembroPublico[] | null>(null);
  const [usuario, setUsuario] = useState("");
  const [nombre, setNombre] = useState("");
  const [error, setError] = useState<string | null>(null);
  /** La contraseña recién creada, para copiarla una sola vez. */
  const [recien, setRecien] = useState<{ usuario: string; clave: string } | null>(null);

  useEffect(() => {
    pedir<{ items: MiembroPublico[] }>("/api/miembros").then((r) => setItems(r.items)).catch(() => setItems([]));
  }, []);

  const accion = async (cuerpo: object) => {
    setError(null);
    try {
      setItems((await pedir<{ items: MiembroPublico[] }>("/api/miembros", { method: "POST", body: JSON.stringify(cuerpo) })).items);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo.");
      return false;
    }
  };

  const crear = async () => {
    const clave = claveAlAzar();
    const u = usuario.trim().toLowerCase();
    if (await accion({ accion: "crear", usuario: u, nombre, clave })) {
      setRecien({ usuario: u, clave });
      setUsuario("");
      setNombre("");
    }
  };

  const nuevaClave = async (u: string) => {
    const clave = claveAlAzar();
    if (await accion({ accion: "clave", usuario: u, clave })) setRecien({ usuario: u, clave });
  };

  return (
    <div className="ajustes__seccion">
      <div className="ajustes__titulo">
        <span>👥 Miembros</span>
        <small>{items ? `${items.filter((m) => m.activo).length} activos` : ""}</small>
      </div>
      <p className="ajustes__ayuda">
        Quien tiene membresía entra por oficina.pymia.lat con su usuario y habla con los 21 expertos (hasta 30 mensajes y 3 imágenes por día cada uno, con un cupo propio que no toca tu tope). No ve tus ajustes,
        tu bandeja, tus leads ni el home office. El cobro va por fuera.
      </p>
      <div className="ho-linea">
        <input className="ho-input" placeholder="usuario (p. ej. ferreteria-lopez)" value={usuario} onChange={(e) => setUsuario(e.target.value)} spellCheck={false} autoCapitalize="none" />
        <input className="ho-input" placeholder="nombre o empresa" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <button className="ajustes__primario" disabled={usuario.trim().length < 3} onClick={() => void crear()}>
          + DAR DE ALTA
        </button>
      </div>
      {error && <p className="ajustes__ayuda" style={{ color: "#ffb3c7" }}>{error}</p>}
      {recien && (
        <p className="ajustes__ayuda">
          Pasale estos datos a <b>{recien.usuario}</b> (la contraseña no se vuelve a mostrar): usuario <span className="miembro__clave">{recien.usuario}</span> · contraseña{" "}
          <span className="miembro__clave">{recien.clave}</span>{" "}
          <button className="chat-2077__tool" onClick={() => void navigator.clipboard?.writeText(`Usuario: ${recien.usuario}\nContraseña: ${recien.clave}\nEntrá en https://oficina.pymia.lat/login`)}>
            COPIAR
          </button>
        </p>
      )}
      {items?.map((m) => (
        <div key={m.usuario} className={`miembro${m.activo ? "" : " miembro--baja"}`}>
          <span>
            <b>{m.nombre}</b> <small className="ho-gris">· {m.usuario} · desde {fechaCorta(m.creado)}{m.activo ? "" : " · DE BAJA"}</small>
          </span>
          <span className="ajustes__acciones">
            <button className="chat-2077__tool" onClick={() => void nuevaClave(m.usuario)}>NUEVA CONTRASEÑA</button>
            <button className="chat-2077__tool" onClick={() => void accion({ accion: "activo", usuario: m.usuario, activo: !m.activo })}>
              {m.activo ? "DAR DE BAJA" : "REACTIVAR"}
            </button>
            {!m.activo && (
              <button className="chat-2077__tool" onClick={() => confirm(`¿Borrar a ${m.usuario} para siempre?`) && void accion({ accion: "borrar", usuario: m.usuario })}>
                BORRAR
              </button>
            )}
          </span>
        </div>
      ))}
    </div>
  );
}
