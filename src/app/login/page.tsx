import type { Metadata } from "next";
import { hayClave } from "@/lib/acceso";
import { FormLogin } from "./FormLogin";

export const metadata: Metadata = { title: "Entrar · PYMIA.LAT" };
export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ siguiente?: string }> }) {
  const { siguiente } = await searchParams;
  // Solo rutas propias: nada de mandar a otro sitio después de entrar.
  const destino = siguiente && siguiente.startsWith("/") && !siguiente.startsWith("//") ? siguiente : "/agentes-pymia";
  return (
    <main className="login">
      <div className="login__tarjeta">
        <h1 className="login__logo">
          PYM<span>IA</span>.LAT
        </h1>
        <p className="login__lema">La oficina de agentes de IA</p>
        {hayClave() ? (
          <FormLogin destino={destino} />
        ) : (
          <div className="login__aviso">
            <p>Todavía no hay contraseña.</p>
            <p>
              Creala en la computadora donde corre la oficina, desde la carpeta del proyecto:
            </p>
            <code>npm run clave</code>
            <p>Después recargá esta página.</p>
          </div>
        )}
        <a className="login__visita" href="/visita">
          ¿Venís a conocer la oficina? Visitala sin cuenta →
        </a>
      </div>
    </main>
  );
}
