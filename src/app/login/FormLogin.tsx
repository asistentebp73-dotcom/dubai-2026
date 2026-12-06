"use client";

import { useState } from "react";

export function FormLogin({ destino }: { destino: string }) {
  const [clave, setClave] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [ver, setVer] = useState(false);

  const entrar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clave || enviando) return;
    setEnviando(true);
    setError(null);
    try {
      const r = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clave }),
      });
      if (r.ok) {
        window.location.assign(destino);
        return;
      }
      const d = (await r.json().catch(() => ({}))) as { error?: string };
      setError(d.error ?? "No se pudo entrar.");
      setClave("");
    } catch {
      setError("No hay conexión con la oficina.");
    }
    setEnviando(false);
  };

  return (
    <form className="login__form" onSubmit={entrar}>
      <label htmlFor="clave">Contraseña</label>
      <div className="login__campo">
        <input
          id="clave"
          type={ver ? "text" : "password"}
          autoComplete="current-password"
          autoFocus
          value={clave}
          onChange={(e) => setClave(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "login-error" : undefined}
        />
        <button type="button" className="login__ver" onClick={() => setVer((v) => !v)} aria-label={ver ? "Ocultar contraseña" : "Mostrar contraseña"}>
          {ver ? "Ocultar" : "Mostrar"}
        </button>
      </div>
      {error && (
        <p id="login-error" className="login__error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="login__entrar" disabled={!clave || enviando}>
        {enviando ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
