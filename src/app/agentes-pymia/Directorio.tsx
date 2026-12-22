"use client";

/**
 * "¿A quién llamo?": el directorio de toda la oficina para cuando no te
 * acordás de los nombres. Buscás por rol, tema o problema ("impuestos",
 * "no me pagan", "instagram") y llamás al agente con un clic; el chat abre con
 * tu pedido ya escrito. Sin búsqueda, muestra el organigrama por área.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { CATALOGO, nombreArea } from "@/lib/catalogo";
import { ASISTENTE_BP, EQUIPO_REDES } from "@/lib/redes-equipo";
import { TEAM } from "./equipo";
import { Icono } from "./ChatModal";

interface Ficha {
  id: string;
  nombre: string;
  cargo: string;
  /** Grupo del organigrama. */
  grupo: string;
  donde: "Torre" | "Home office";
  problema?: string;
  que_hace: string;
  foto: string;
  /** Palabras con las que lo buscarías aunque no sean su cargo. */
  claves: string[];
}

// Cómo lo diría alguien que no se acuerda del cargo exacto.
const CLAVES: Record<string, string> = {
  diana: "recepcion recepcionista no se a quien derivar consulta general whatsapp atencion",
  minerva: "diagnostico diagnóstico evaluar empresa por donde empiezo analisis",
  orion: "estrategia prioridades plan general director gerente coordinar todo empezar por donde arranco",
  dedalo: "innovar innovacion nuevo negocio lanzar producto mercado expandir crecer idea emprender",
  pluto: "plata dinero caja flujo presupuesto rentabilidad ganancia credito prestamo financiamiento banco",
  atlas: "costo costos precio precios margen margenes ganamos ganar ganancia por producto cotizar presupuestar rentable lista de precios",
  clio: "impuesto impuestos afip arca iva ganancias monotributo contador contable contabilidad balance vencimientos fiscales",
  midas: "cobrar cobranza cobro factura facturar facturacion deuda deudores morosos me deben no me pagan cuentas a cobrar",
  venus: "vender vendo vendemos venta ventas cerrar clientes nuevos prospectos comercial vendedor propuesta",
  athena: "marketing marca linkedin difusion conocer posicionamiento redes jefa de redes comunicacion",
  helios: "google web pagina sitio seo presencia digital internet redes sociales anuncios",
  apollo: "posventa atencion al cliente reclamos seguimiento fidelizar perder clientes satisfaccion",
  kronos: "procesos productividad planillas excel ordenar organizar tareas eficiencia procedimientos",
  demeter: "stock inventario mercaderia vencimientos depositos faltantes sobrantes almacen",
  odiseo: "compras proveedores logistica envios entregas distribucion transporte comprar",
  hestia: "rrhh recursos humanos personal empleados contratar contratacion sueldos equipo despedir retener clima",
  quiron: "capacitacion capacitar curso cursos entrenar formacion aprender tecnologia ensenar computadora computadoras pc sistema sistemas herramientas usar digital",
  temis: "legal abogado contrato contratos firmar juicio demanda acuerdo convenio",
  hefesto: "habilitacion habilitaciones permisos municipio inspeccion anmat regulacion entes de control tramites",
  prova: "calidad iso 9001 errores auditoria auditorias bpf gmp buenas practicas no conformidades mejora continua",
  prometeo: "riesgos seguridad hackeo hacker ciberseguridad backup respaldo caida sistema continuidad",
  lumina: "datos indicadores kpi tablero dashboard numeros metricas reportes informes estadisticas",
  nexus: "automatizar automatizacion integrar conectar sistemas whatsapp api n8n bot copiar datos a mano",
  hermes: "community manager cm redes sociales plan de redes publicaciones calendario contenido coordinador",
  solon: "linkedin newsletter newsletters articulos posts carrusel radar ia dosis semanal sin codigo",
  iris: "instagram ig reels historias stories carrusel feed",
  talia: "tiktok videos verticales tendencias",
  caliope: "youtube shorts canal videos guion",
  hebe: "facebook fb grupos comunidad",
  eco: "x twitter hilos tuits",
  eunomia: "asistente personal consultora buenas practicas bp agenda clientes de la consultora delegar tercerizar secretaria",
};

const SIN_TILDES = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const VACIAS = new Set("que como para con los las del una uno por mis mi me no sin mas muy hay tengo quiero necesito quien ayuda algo sobre esto este esta son ser hacer hace tema temas el la lo de en y o a al se le es un dos tres cuatro cinco dia dias mes meses ano anos semana semanas hoy ayer desde todo todos nada mucho poco cuando donde porque pero ya tambien otra otro cosa cosas".split(" "));

function palabras(s: string): string[] {
  return SIN_TILDES(s).split(/[^a-z0-9ñ]+/).filter(Boolean);
}

/**
 * ¿La palabra buscada coincide con esta? 1 = igual o plural ("impuesto"/"impuestos"),
 * 0.5 = de la misma familia ("cobrar"/"cobranza"), 0 = no.
 */
function parecida(t: string, w: string): number {
  if (t === w) return 1;
  if (t.length < 3 || w.length < 3) return 0;
  if (w.startsWith(t) || (t.startsWith(w) && w.length >= 4)) return Math.abs(t.length - w.length) <= 2 ? 1 : 0.5;
  let i = 0;
  while (i < t.length && i < w.length && t[i] === w[i]) i++;
  return i >= 7 ? 0.5 : i >= 5 ? 0.3 : 0;
}
const coincide = (t: string, ws: string[]) => Math.max(0, ...ws.map((w) => parecida(t, w)));

function fichas(soloTorre = false): Ficha[] {
  const enTorre = new Set(TEAM.map((t) => t.id));
  const torre: Ficha[] = [...CATALOGO.puerta, ...CATALOGO.expertos]
    .filter((a) => enTorre.has(a.id))
    .map((a) => ({
      id: a.id,
      nombre: a.nombre,
      cargo: a.cargo,
      grupo: a.area ? nombreArea(a.area) : "Recepción",
      donde: "Torre",
      problema: a.problema,
      que_hace: a.que_hace,
      foto: `/pymia/gente/${a.id}.webp`,
      claves: palabras(CLAVES[a.id] ?? ""),
    }));
  const casa: Ficha[] = [...EQUIPO_REDES, ASISTENTE_BP].map((a) => ({
    id: a.id,
    nombre: a.nombre,
    cargo: a.cargo,
    grupo: a.id === ASISTENTE_BP.id ? "Buenas Prácticas" : "Redes sociales",
    donde: "Home office",
    que_hace: a.que_hace,
    foto: a.foto,
    claves: palabras(CLAVES[a.id] ?? ""),
  }));
  return soloTorre ? torre : [...torre, ...casa];
}

/** En la visita solo atienden estos dos; el resto es para miembros. */
export const ATIENDEN_VISITA = ["diana", "venus"];

/** Cuánto suma una palabra para este agente, por el mejor lugar donde aparece. */
function valor(f: Ficha, t: string): number {
  const nombre = palabras(f.nombre);
  const cargo = palabras(`${f.cargo} ${f.grupo}`);
  const texto = palabras(`${f.problema ?? ""} ${f.que_hace}`);
  return Math.max(12 * coincide(t, nombre), 7 * coincide(t, cargo), 6 * coincide(t, f.claves), 2 * coincide(t, texto));
}

/**
 * Una palabra que nombra a muchos ("cliente") dice poco; una que apunta a uno
 * solo ("paga", "afip") decide: cada palabra pesa menos cuantos más agentes toca.
 */
function puntuar(todas: Ficha[], terminos: string[]): Map<string, number> {
  const total = new Map<string, number>(todas.map((f) => [f.id, 0]));
  for (const t of terminos) {
    const valores = todas.map((f) => valor(f, t));
    const cuantos = valores.filter((v) => v > 0).length;
    if (!cuantos) continue;
    const peso = 1 / Math.sqrt(cuantos);
    todas.forEach((f, i) => total.set(f.id, total.get(f.id)! + valores[i] * peso));
  }
  return total;
}

const ORDEN_GRUPOS = ["Recepción", ...CATALOGO.areas.map((a) => a.nombre), "Redes sociales", "Buenas Prácticas"];

export function Directorio({
  onClose,
  onLlamar,
  modo = "dueno",
}: {
  onClose: () => void;
  onLlamar: (id: string, caso: string) => void;
  /** Un miembro o una visita solo ven la torre; en la visita, solo DIANA y VENUS atienden. */
  modo?: "dueno" | "miembro" | "visita";
}) {
  const visita = modo === "visita";
  const todas = useMemo(() => fichas(modo !== "dueno"), [modo]);
  const [busca, setBusca] = useState("");
  const entrada = useRef<HTMLInputElement>(null);

  useEffect(() => {
    entrada.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const terminos = useMemo(() => {
    const ps = palabras(busca);
    // "x" sola es la red X; el resto de las palabras cortas o vacías no suma.
    return ps.length === 1 && ps[0] === "x" ? ["x"] : ps.filter((p) => p.length >= 3 && !VACIAS.has(p));
  }, [busca]);

  const resultados = useMemo(() => {
    if (!terminos.length) return [];
    const exacta = terminos.length === 1 && terminos[0] === "x";
    const puntos = puntuar(todas, terminos);
    const rs = todas
      .map((f) => ({ f, p: exacta ? (f.id === "eco" ? 10 : 0) : puntos.get(f.id)! }))
      // Una sola coincidencia suelta en la descripción no alcanza para sugerirlo.
      .filter((r) => r.p >= 2.5)
      .sort((a, b) => b.p - a.p);
    // Solo los que están a la altura del mejor: nada de relleno.
    return rs.filter((r) => r.p >= rs[0]?.p * 0.6).slice(0, 5);
  }, [todas, terminos]);

  // Un problema que toca varias áreas: el catálogo ya tiene equipos armados.
  const equipo = useMemo(() => {
    if (terminos.length < 2) return null;
    let mejor: { e: (typeof CATALOGO.equipos)[number]; p: number } | null = null;
    for (const e of CATALOGO.equipos) {
      const ws = palabras(e.problema);
      const p = terminos.filter((t) => coincide(t, ws) > 0).length;
      if (p >= 2 && (!mejor || p > mejor.p)) mejor = { e, p };
    }
    return mejor?.e ?? null;
  }, [terminos]);

  // Si escribiste un pedido (varias palabras), llega escrito al chat.
  const caso = palabras(busca).length >= 3 ? busca.trim() : "";
  const llamar = (id: string, texto = caso) => onLlamar(id, texto);
  const nombreDe = (id: string) => todas.find((f) => f.id === id)?.nombre ?? id.toUpperCase();

  const Tarjeta = ({ f, destacada }: { f: Ficha; destacada?: boolean }) => {
    const atiende = !visita || ATIENDEN_VISITA.includes(f.id);
    return (
      <button className={`dir-ficha${destacada ? " dir-ficha--mejor" : ""}`} onClick={() => llamar(f.id)} title={atiende ? `Hablar con ${f.nombre}` : `Ver a ${f.nombre}`}>
        <img src={f.foto} alt="" className={f.donde === "Torre" ? "dir-ficha__foto dir-ficha__foto--cuerpo" : "dir-ficha__foto"} />
        <span className="dir-ficha__info">
          <span className="dir-ficha__nombre">{f.nombre}</span>
          <span className="dir-ficha__cargo">{f.cargo}{f.donde === "Torre" ? "" : " · home office"}</span>
          <span className="dir-ficha__que">{f.problema ? `«${f.problema}»` : f.que_hace}</span>
        </span>
        <span className={`dir-ficha__llamar${atiende ? " dir-ficha__llamar--si" : ""}`}>{visita ? (atiende ? "Hablar" : "Solo miembros") : f.donde === "Torre" ? "Llamar" : "Videollamada"}</span>
      </button>
    );
  };

  return (
    <div className="modal-fondo pixel-ui" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="chat-2077 dir" role="dialog" aria-label="¿A quién llamo?">
        <div className="chat-2077__header dir-cabeza">
          <div>
            <p className="chat-2077__kicker">{visita ? `Nuestro equipo · ${todas.length} agentes` : `Directorio · ${todas.length} agentes · Ctrl+K`}</p>
            <h2 className="dir-titulo">{visita ? <>¿Quién hace <em>qué</em>?</> : <>¿A quién <em>llamo</em>?</>}</h2>
            <div className="chat-2077__role">{visita ? "Escribí lo que le pasa a tu empresa y te mostramos qué experto lo resuelve." : "Escribí el rol, el tema o directamente lo que te pasa."}</div>
          </div>
          <button className="chat-2077__close" onClick={onClose} aria-label="Cerrar"><Icono n="cerrar" /></button>
        </div>
        <div className="dir-busca">
          <input
            ref={entrada}
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && resultados[0]) llamar(resultados[0].f.id);
            }}
            placeholder="p. ej. impuestos · stock · instagram · un cliente no me paga"
            aria-label="Buscar agente por rol, tema o problema"
          />
          {busca && (
            <button className="chat-2077__tool" onClick={() => { setBusca(""); entrada.current?.focus(); }}>
              Borrar
            </button>
          )}
        </div>
        <div className="ajustes__lista dir-lista">
          {terminos.length > 0 && (
            <>
              {resultados.length > 0 ? (
                <>
                  <div className="dir-grupo">Te conviene llamar a{resultados.length > 1 ? " (Enter llama al primero)" : ""}</div>
                  {resultados.map((r, i) => (
                    <Tarjeta key={r.f.id} f={r.f} destacada={i === 0} />
                  ))}
                </>
              ) : (
                <div className="ho-vacio">No encontré a nadie para «{busca.trim()}».</div>
              )}
              {equipo && (
                <div className="dir-equipo">
                  <span>
                    Si toca varias áreas, hay un equipo armado para «{equipo.problema}»: lo coordina <b>{nombreDe(equipo.lider)}</b> con{" "}
                    {equipo.expertos.filter((x) => x !== equipo.lider).map(nombreDe).join(", ")}.
                  </span>
                  <button className="chat-2077__tool" onClick={() => llamar(visita ? "diana" : equipo.lider, `Necesito al equipo para «${equipo.problema}». ${caso}`.trim())}>
                    {visita ? "Consultar a DIANA" : `Llamar a ${nombreDe(equipo.lider)}`}
                  </button>
                </div>
              )}
              <div className="dir-equipo">
                <span>¿No es ninguno? DIANA, la recepcionista, entiende el caso y te deriva a quien corresponda.</span>
                <button className="chat-2077__tool" onClick={() => llamar("diana", caso || busca.trim())}>Preguntarle a DIANA</button>
              </div>
            </>
          )}
          {terminos.length === 0 &&
            ORDEN_GRUPOS.map((g) => {
              const del = todas.filter((f) => f.grupo === g);
              if (!del.length) return null;
              return (
                <div key={g}>
                  <div className="dir-grupo">
                    {g} <small>{del[0].donde === "Torre" ? "en la torre" : "home office"} · {del.length}</small>
                  </div>
                  <div className="dir-rejilla">
                    {del.map((f) => (
                      <Tarjeta key={f.id} f={f} />
                    ))}
                  </div>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}
