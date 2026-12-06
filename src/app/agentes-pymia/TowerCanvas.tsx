"use client";

/**
 * PYMIA.LAT — la torre realista con el equipo de agentes.
 *
 * Fondo: el skyline de Dubái cubre la pantalla y la torre va al centro, a todo
 * el alto: arriba la oficina del dueño, debajo las cinco plantas del equipo, y a
 * la izquierda la columna de ascensores. Las coordenadas son fracciones de la
 * torre (0-1), así que la escena se ve igual a cualquier tamaño.
 *
 * Al hacer clic en un agente, camina al ascensor, sube a tu oficina y ahí se
 * abre el chat; al cerrarlo, vuelve a su piso.
 *
 * Lo vivo: cada subagente que lanza la sesión de Claude Code aparece en el
 * estudio mientras trabaja, con lo que está haciendo en su etiqueta.
 */

import { useEffect, useRef, useState } from "react";
import { useAgentData } from "./AgentDataContext";
import type { MultiAgentState } from "./AgentDataContext";
import { TEAM, ZONES, type Tenant } from "./equipo";
import { FICHAS } from "./fichas";
import { ChatModal } from "./ChatModal";
import { AjustesModal } from "./AjustesModal";

// ─── Geometría de la torre ─────────────────────────────────────────────────────
// public/pymia/torre-real.webp (1972×2630): seis plantas de 435 px, con la
// columna de ascensores (440 px) a la izquierda. Planta 0 = tu oficina.
const TORRE_W = 1972;
const TORRE_H = 2630;
const PISO_PX = 435;
const TAPA_PX = 20;
const FLOOR_Y = [0.154, 0.3194, 0.4848, 0.6502, 0.8156, 0.981]; // línea de pies de cada planta
const PISO_ALTO = PISO_PX / TORRE_H;
const SPRITE_ALTO = 0.56; // alto de una persona, en fracción del alto de una planta
const MARGEN_SUP = 0.09; // aire sobre la torre (fracción de la pantalla) para el cartel del techo
const BURJ_X = 0.586; // dónde está el Burj Khalifa en public/pymia/dubai-skyline.webp
// Ascensor izquierdo: centro de la puerta y el recorte con las puertas abiertas.
const ASC_X = 131 / TORRE_W;
const ASC_ABIERTO = { x: 24, w: 198 }; // parte de public/pymia/ascensor-abierto.webp que se usa (puerta izquierda)
const ASC_VISOR = { x: 105, y: 63, w: 50, h: 10 }; // visor sobre la puerta, relativo al techo de la planta
// Tu oficina: dónde se para el agente que llamaste, frente a tu escritorio.
const OFICINA = { piso: 0, x: 0.432 };
// El mostrador de recepción, en píxeles de la torre: se vuelve a dibujar
// encima de DIANA para que quede detrás.
const MOSTRADOR = { x: 686, y: 2465, w: 200, h: 102 };
const NOMBRE_PISO = ["5", "4", "3", "2", "1", "PB"];

const STATE_LABEL: Record<MultiAgentState, string> = {
  idle: "Trabajando",
  reading: "Leyendo",
  editing: "Editando",
  running: "Ejecutando",
  searching: "Buscando",
  thinking: "Pensando",
  waiting: "Esperando",
  spawning: "Delegando",
};

// ─── Estilo ────────────────────────────────────────────────────────────────────
const LABEL_BG = "rgba(7, 24, 40, 0.82)";
const LABEL_BORDER = "rgba(0, 229, 209, 0.55)";
const LABEL_NAME = "#e8f4ff";
const LABEL_TEXT = "#8fb3cf";
const LABEL_FONT = 0.062; // en fracción del alto de una planta
const FONT_FAMILY = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";

// ─── Marca: el logo de Pymia (PYM claro, IA turquesa, sobre azul noche) ────────
const LOGO = { fondo: "#071828", pym: "#e8f4ff", ia: "#00e5d1", lema: "#8fb3cf" };
const LOGO_FONT = "'Lato', 'Segoe UI', Arial, sans-serif";

/** Cartel con el logo, en píxeles del canvas. */
function cartel(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  op: { lema?: boolean; circulo?: boolean; marco?: string; brillo?: boolean } = {},
) {
  ctx.save();
  if (op.brillo) {
    ctx.shadowColor = "rgba(0, 229, 209, 0.55)";
    ctx.shadowBlur = h * 0.35;
  }
  ctx.fillStyle = LOGO.fondo;
  ctx.fillRect(x, y, w, h);
  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";
  if (op.circulo) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    const r = Math.min(w, h) * 0.26;
    ctx.fillStyle = LOGO.ia;
    ctx.beginPath();
    ctx.arc(x + w - r * 0.35, y + r * 0.35, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.font = `800 100px ${LOGO_FONT}`;
  const ancho = ctx.measureText("PYM").width + ctx.measureText("IA").width;
  const fs = Math.min((100 * w * 0.74) / ancho, h * (op.lema ? 0.5 : 0.68));
  ctx.font = `800 ${fs}px ${LOGO_FONT}`;
  const w1 = ctx.measureText("PYM").width;
  const x0 = x + (w - w1 - ctx.measureText("IA").width) / 2;
  const base = op.lema ? y + h * 0.56 : y + h / 2 + fs * 0.36;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = LOGO.pym;
  ctx.fillText("PYM", x0, base);
  ctx.fillStyle = LOGO.ia;
  ctx.fillText("IA", x0 + w1, base);
  if (op.lema) {
    ctx.font = `700 ${fs * 0.36}px ${LOGO_FONT}`;
    ctx.fillStyle = LOGO.lema;
    ctx.fillText("IA para PyMEs", x0 + fs * 0.04, base + fs * 0.55);
  }
  if (op.marco) {
    const lw = Math.max(1, Math.min(w, h) * 0.05);
    ctx.strokeStyle = op.marco;
    ctx.lineWidth = lw;
    ctx.strokeRect(x + lw / 2, y + lw / 2, w - lw, h - lw);
  }
  ctx.restore();
}

const WALK_SPEED = 0.03; // fracción del ancho de la torre por segundo
const PRISA = 3.6; // cuánto más rápido caminan cuando los llamás
const SUBIDA = 2.6; // plantas por segundo del ascensor

// ─── Estado de animación ───────────────────────────────────────────────────────
type Fase = "aAscensor" | "entrando" | "viajando" | "aDestino" | "llego";
interface Viaje {
  fase: Fase;
  destinoPiso: number;
  destinoX: number;
  reloj: number;
  /** De ida a tu oficina; si no, de vuelta a su piso. */
  ida: boolean;
  alLlegar?: () => void;
}
interface Actor {
  t: Tenant;
  x: number;
  piso: number;
  target: number;
  facing: 1 | -1;
  pauseLeft: number;
  clock: number;
  viaje?: Viaje;
}

function rand(a: number, b: number) {
  return a + Math.random() * (b - a);
}

function makeActor(t: Tenant, x?: number): Actor {
  const z = ZONES[t.zone];
  const start = t.seat ?? x ?? rand(z.from, z.to);
  return { t, x: start, piso: z.floor, target: start, facing: Math.random() < 0.5 ? 1 : -1, pauseLeft: rand(0.5, 6), clock: Math.random() * 10 };
}

/** Camina hacia `meta`; devuelve true al llegar. */
function caminar(a: Actor, meta: number, v: number): boolean {
  const d = meta - a.x;
  if (Math.abs(d) <= v) {
    a.x = meta;
    return true;
  }
  a.x += Math.sign(d) * v;
  a.facing = d > 0 ? 1 : -1;
  return false;
}

function step(a: Actor, dt: number) {
  a.clock += dt;
  if (a.viaje) return;
  if (a.t.seat !== undefined) return;
  const z = ZONES[a.t.zone];
  if (a.pauseLeft > 0) {
    a.pauseLeft -= dt;
    if (a.pauseLeft <= 0) a.target = rand(z.from, z.to);
    return;
  }
  if (caminar(a, a.target, WALK_SPEED * dt)) a.pauseLeft = rand(3, 9);
}

function hashId(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

export function TowerCanvas() {
  const { agents } = useAgentData();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef(agents);
  liveRef.current = agents;
  const [elegido, setElegido] = useState<{ agente: Tenant; avatar: string | null; abrirVoz?: boolean } | null>(null);
  const retratoRef = useRef<(t: Tenant) => string | null>(() => null);
  const volverRef = useRef<(id: string) => void>(() => {});
  const [ajustes, setAjustes] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const wrap = wrapRef.current!;
    const ctx = canvas.getContext("2d")!;

    const cargar = (src: string) => {
      const im = new Image();
      im.src = src;
      return im;
    };
    const torre = cargar("/pymia/torre-real.webp");
    const cielo = cargar("/pymia/dubai-skyline.webp");
    const ascAbierto = cargar("/pymia/ascensor-abierto.webp");
    // Una figura realista por agente (public/pymia/gente/<id>.webp, de cuerpo
    // entero y mirando hacia la izquierda); los subagentes usan dos genéricas.
    const figuras = new Map<string, HTMLImageElement>();
    const figura = (id: string) => {
      let im = figuras.get(id);
      if (!im) {
        im = cargar(`/pymia/gente/${id}.webp`);
        figuras.set(id, im);
      }
      return im;
    };
    const lista = (im: HTMLImageElement) => im.complete && im.naturalWidth > 0;

    const actors: Actor[] = TEAM.map((t) => makeActor(t));
    const subs = new Map<string, Actor>();

    // Ascensor: en qué planta está la cabina y hasta cuándo está abierta cada puerta.
    let cabina = 5;
    const puertaHasta = new Map<number, number>();
    let ahora = 0;
    const abrirPuerta = (piso: number, seg: number) => puertaHasta.set(piso, Math.max(puertaHasta.get(piso) ?? 0, ahora + seg));

    // El canvas ocupa toda la pantalla: el skyline la cubre y la torre va al centro.
    const resize = () => {
      const cssW = wrap.clientWidth;
      const cssH = wrap.clientHeight;
      const dpr = window.devicePixelRatio || 1;
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    // Zonas clicables del último cuadro, en píxeles del canvas (las de encima al final).
    let hits: { x: number; y: number; w: number; h: number; t: Tenant }[] = [];
    const clicable = (t: Tenant) => Boolean(FICHAS[t.id]);
    const enPunto = (e: MouseEvent) => {
      const r = canvas.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * canvas.width;
      const py = ((e.clientY - r.top) / r.height) * canvas.height;
      for (let i = hits.length - 1; i >= 0; i--) {
        const h = hits[i];
        if (px >= h.x && px <= h.x + h.w && py >= h.y && py <= h.y + h.h) return h.t;
      }
      return null;
    };
    // Retrato para la cabecera del chat: cabeza y hombros de su figura.
    const retrato = (t: Tenant): string | null => {
      const im = figura(t.id);
      if (!lista(im)) return null;
      const lado = im.naturalWidth * 0.8;
      const c = document.createElement("canvas");
      c.width = 160;
      c.height = 160;
      const x = c.getContext("2d")!;
      x.fillStyle = "#0b1a2a";
      x.fillRect(0, 0, 160, 160);
      x.drawImage(im, (im.naturalWidth - lado) / 2, 0, lado, lado, 0, 0, 160, 160);
      return c.toDataURL();
    };
    retratoRef.current = retrato;

    // Viajes en ascensor: a tu oficina cuando lo llamás, y de vuelta a su piso.
    const llamar = (a: Actor, alLlegar: () => void) => {
      if (a.viaje && a.viaje.fase === "llego" && a.viaje.ida) return alLlegar();
      if (a.viaje) return;
      a.viaje = { fase: "aAscensor", destinoPiso: OFICINA.piso, destinoX: OFICINA.x, reloj: 0, ida: true, alLlegar };
    };
    volverRef.current = (id: string) => {
      const a = actors.find((x) => x.t.id === id);
      if (!a || !a.viaje || !a.viaje.ida) return;
      const z = ZONES[a.t.zone];
      a.viaje = { fase: "aAscensor", destinoPiso: z.floor, destinoX: a.t.seat ?? rand(z.from, z.to), reloj: 0, ida: false };
    };
    const avanzarViaje = (a: Actor, dt: number) => {
      const v = a.viaje!;
      v.reloj += dt;
      const paso = WALK_SPEED * PRISA * dt;
      if (v.fase === "aAscensor") {
        if (caminar(a, ASC_X, paso)) {
          abrirPuerta(a.piso, 1.4);
          v.fase = "entrando";
          v.reloj = 0;
        }
      } else if (v.fase === "entrando") {
        // Espera a la cabina, entra y se cierran las puertas.
        cabina = a.piso;
        if (v.reloj > 0.9) {
          v.fase = "viajando";
          v.reloj = 0;
        }
      } else if (v.fase === "viajando") {
        const d = v.destinoPiso - cabina;
        const m = SUBIDA * dt;
        if (Math.abs(d) <= m) {
          cabina = v.destinoPiso;
          a.piso = v.destinoPiso;
          a.x = ASC_X;
          abrirPuerta(a.piso, 1.4);
          v.fase = "aDestino";
          v.reloj = 0;
        } else cabina += Math.sign(d) * m;
      } else if (v.fase === "aDestino") {
        if (v.reloj < 0.5) return; // sale cuando se abren las puertas
        if (caminar(a, v.destinoX, paso)) {
          if (v.ida) {
            v.fase = "llego";
            a.facing = -1;
            const cb = v.alLlegar;
            v.alLlegar = undefined;
            cb?.();
          } else {
            a.viaje = undefined;
            a.target = a.x;
            a.pauseLeft = rand(2, 6);
          }
        }
      }
    };
    const enCabina = (a: Actor) => a.viaje?.fase === "viajando" || (a.viaje?.fase === "entrando" && a.viaje.reloj > 0.45);

    // El agente bajo el mouse muestra su etiqueta completa (nombre y cargo).
    let encima: string | null = null;
    const onMove = (e: MouseEvent) => {
      const t = enPunto(e);
      encima = t?.id ?? null;
      canvas.style.cursor = t ? "pointer" : "default";
    };
    const onClick = (e: MouseEvent) => {
      const t = enPunto(e);
      if (!t) return;
      const a = actors.find((x) => x.t.id === t.id);
      if (!a) return setElegido({ agente: t, avatar: retrato(t) });
      llamar(a, () => setElegido({ agente: t, avatar: retrato(t) }));
    };
    canvas.addEventListener("mousemove", onMove);
    canvas.addEventListener("click", onClick);

    // Etiqueta: solo el nombre; con el mouse encima, también el cargo.
    const medirLabel = (name: string, status: string | null, fs: number) => {
      const pad = fs * 0.45;
      ctx.font = `600 ${fs}px ${FONT_FAMILY}`;
      let w = ctx.measureText(name).width;
      if (status) {
        ctx.font = `${fs * 0.92}px ${FONT_FAMILY}`;
        w = Math.max(w, ctx.measureText(status).width);
      }
      return { w: w + pad * 2, h: fs * (status ? 2.15 : 1.1) + pad * 1.6 };
    };
    const drawLabel = (cx: number, bottom: number, name: string, status: string | null, fs: number) => {
      const pad = fs * 0.45;
      const { w, h } = medirLabel(name, status, fs);
      const x = Math.round(cx - w / 2);
      const y = Math.round(bottom - h);
      ctx.fillStyle = LABEL_BG;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, fs * 0.35);
      ctx.fill();
      ctx.strokeStyle = LABEL_BORDER;
      ctx.lineWidth = Math.max(1, fs * 0.08);
      ctx.stroke();
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      ctx.font = `600 ${fs}px ${FONT_FAMILY}`;
      ctx.fillStyle = LABEL_NAME;
      ctx.fillText(name, x + pad, y + pad * 0.85);
      if (status) {
        ctx.font = `${fs * 0.92}px ${FONT_FAMILY}`;
        ctx.fillStyle = LABEL_TEXT;
        ctx.fillText(status, x + pad, y + pad * 0.85 + fs * 1.15);
      }
      return { x, y, w, h };
    };

    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      ahora += dt;

      // Sesión viva → subagentes en el estudio.
      const live = liveRef.current;
      for (const [id, e] of live) {
        if (e.role !== "sub" || subs.has(id)) continue;
        subs.set(id, makeActor({ id, name: e.agentType ? `Subagente ${e.agentType}` : "Subagente", status: STATE_LABEL[e.state], palette: 0, zone: "studio" }));
      }
      for (const [id, a] of subs) {
        const e = live.get(id);
        if (!e) subs.delete(id);
        else a.t = { ...a.t, status: STATE_LABEL[e.state] };
      }

      const all = [...actors, ...subs.values()];
      for (const a of all) {
        step(a, dt);
        if (a.viaje) avanzarViaje(a, dt);
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const W = canvas.width;
      const H = canvas.height;

      // La torre ocupa todo el alto (menos el aire para el cartel del techo),
      // centrada; en pantallas angostas se ajusta al ancho.
      const th = Math.min(H * (1 - MARGEN_SUP), (W * 0.98 * TORRE_H) / TORRE_W);
      const tw = (th * TORRE_W) / TORRE_H;
      const tx = (W - tw) / 2;
      const ty = H - th;
      const X = (f: number) => tx + f * tw;
      const Y = (f: number) => ty + f * th;
      const k = tw / TORRE_W; // píxeles de pantalla por píxel de la torre
      const piso = PISO_ALTO * th;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.fillStyle = "#0b0814";
      ctx.fillRect(0, 0, W, H);
      if (lista(cielo)) {
        // El skyline cubre la pantalla, un poco ampliado, con el Burj Khalifa
        // en el espacio libre a la derecha de la torre.
        const ch = Math.max(H * 1.12, (W / cielo.naturalWidth) * cielo.naturalHeight);
        const cw = (ch * cielo.naturalWidth) / cielo.naturalHeight;
        const libre = tx + tw + (W - tx - tw) / 2;
        const ox = Math.min(Math.max(BURJ_X * cw - libre, 0), cw - W);
        ctx.drawImage(cielo, -ox, H - ch, cw, ch);
      }
      if (lista(torre)) {
        ctx.save();
        ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
        ctx.shadowBlur = 40 * k;
        ctx.drawImage(torre, tx, ty, tw, th);
        ctx.restore();
      }

      // Ascensor: puertas abiertas donde toca y el visor con la planta de la cabina.
      for (let p = 0; p < NOMBRE_PISO.length; p++) {
        const techo = ty + (TAPA_PX + p * PISO_PX) * k;
        if ((puertaHasta.get(p) ?? 0) > ahora && lista(ascAbierto)) {
          const s = ascAbierto.naturalWidth / 440;
          ctx.drawImage(ascAbierto, (ASC_ABIERTO.x - 24) * s, 0, ASC_ABIERTO.w * s, ascAbierto.naturalHeight, tx + ASC_ABIERTO.x * k, techo, ASC_ABIERTO.w * k, ascAbierto.naturalHeight / s * k);
        }
        const v = ASC_VISOR;
        ctx.fillStyle = "#ffb347";
        ctx.font = `700 ${v.h * 1.05 * k}px ${FONT_FAMILY}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(NOMBRE_PISO[Math.round(cabina)], tx + (v.x + v.w / 2) * k, techo + (v.y + v.h / 2) * k);
      }

      // El cartel del techo, parado sobre la losa con dos patas.
      const cw0 = tw * 0.3;
      const chh = H * MARGEN_SUP * 0.62;
      const cx0 = tx + tw * 0.235 + (tw * 0.765 - cw0) / 2;
      const cy0 = ty - chh - H * MARGEN_SUP * 0.22;
      ctx.fillStyle = "#1b2130";
      ctx.fillRect(cx0 + cw0 * 0.2, cy0 + chh, 4 * k + 2, ty - cy0 - chh);
      ctx.fillRect(cx0 + cw0 * 0.8, cy0 + chh, 4 * k + 2, ty - cy0 - chh);
      cartel(ctx, cx0, cy0, cw0, chh, { lema: true, circulo: true, marco: "rgba(0, 229, 209, 0.75)", brillo: true });

      const sh = SPRITE_ALTO * piso;

      // Primero los cuerpos, después todas las etiquetas encima.
      const labels: [number, number, Tenant, string | null][] = [];
      const nuevos: typeof hits = [];
      const order = [...all].sort((p, q) => p.piso - q.piso || p.x - q.x);
      for (const a of order) {
        if (enCabina(a)) continue;
        const im = figura(subs.has(a.t.id) ? `generico${(hashId(a.t.id) % 2) + 1}` : a.t.id);
        const feet = Y(a.t.pies !== undefined && !a.viaje ? a.t.pies : FLOOR_Y[a.piso]);
        const cx = X(a.x);
        const andando = a.viaje ? a.viaje.fase === "aAscensor" || (a.viaje.fase === "aDestino" && a.viaje.reloj >= 0.5) : a.pauseLeft <= 0 && a.t.seat === undefined;
        const bob = andando ? Math.abs(Math.sin(a.clock * 7)) * sh * 0.012 : 0;
        const w = lista(im) ? (sh * im.naturalWidth) / im.naturalHeight : sh * 0.27;
        const top = feet - sh - bob;
        // Sombra en el piso.
        ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
        ctx.beginPath();
        ctx.ellipse(cx, feet, w * 0.42, sh * 0.028, 0, 0, Math.PI * 2);
        ctx.fill();
        if (lista(im)) {
          // La figura mira a la izquierda: al caminar a la derecha se espeja.
          if (a.facing > 0 && andando) {
            ctx.save();
            ctx.translate(cx + w / 2, top);
            ctx.scale(-1, 1);
            ctx.drawImage(im, 0, 0, w, sh);
            ctx.restore();
          } else {
            ctx.drawImage(im, cx - w / 2, top, w, sh);
          }
        }
        const estado = a.viaje ? (a.viaje.ida ? (a.viaje.fase === "llego" ? "En tu oficina" : "Va a tu oficina") : "Vuelve a su piso") : null;
        labels.push([cx, top - sh * 0.02, a.t, estado]);
        if (clicable(a.t)) nuevos.push({ x: cx - w * 0.4, y: top, w: w * 0.8, h: sh, t: a.t });
      }
      // Recepción: el mostrador se vuelve a dibujar delante de DIANA.
      if (lista(torre)) {
        const m = MOSTRADOR;
        ctx.drawImage(torre, m.x, m.y, m.w, m.h, tx + m.x * k, ty + m.y * k, m.w * k, m.h * k);
      }

      const fs = LABEL_FONT * piso;
      let arriba: (typeof labels)[number] | null = null;
      // Si dos etiquetas se pisan, la de la derecha sube un escalón (hasta dos, para no invadir el piso de arriba).
      const puestas: { x: number; y: number; w: number; h: number }[] = [];
      for (const l of labels) {
        if (l[2].id === encima) { arriba = l; continue; }
        const { w, h } = medirLabel(l[2].name, l[3], fs);
        let bottom = l[1];
        const x = l[0] - w / 2;
        for (let n = 0; n < 2; n++) {
          const y = bottom - h;
          const choca = puestas.some((q) => x < q.x + q.w + 2 && x + w + 2 > q.x && y < q.y + q.h + 2 && y + h + 2 > q.y);
          if (!choca) break;
          bottom -= h + fs * 0.25;
        }
        const caja = drawLabel(l[0], bottom, l[2].name, l[3], fs);
        puestas.push(caja);
        if (clicable(l[2])) nuevos.push({ ...caja, t: l[2] });
      }
      if (arriba) {
        const caja = drawLabel(arriba[0], arriba[1], arriba[2].name, arriba[3] ?? arriba[2].status, fs);
        if (clicable(arriba[2])) nuevos.push({ ...caja, t: arriba[2] });
      }
      hits = nuevos;

      // Rótulo, con los colores del logo: PYM + IA + ".LAT".
      const rs = Math.max(14, H * 0.024);
      ctx.font = `800 ${rs}px ${LOGO_FONT}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.letterSpacing = `${rs * 0.08}px`;
      const partes: [string, string][] = [["PYM", LOGO.pym], ["IA", LOGO.ia], [".LAT", LOGO.pym]];
      const total = partes.reduce((n, [t]) => n + ctx.measureText(t).width, 0);
      let rx = W - rs * 1.4 - total;
      for (const [t, color] of partes) {
        ctx.fillStyle = "rgba(7, 24, 40, 0.85)";
        ctx.fillText(t, rx + rs * 0.07, rs + rs * 0.07);
        ctx.fillStyle = color;
        ctx.fillText(t, rx, rs);
        rx += ctx.measureText(t).width;
      }
      ctx.letterSpacing = "0px";

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener("mousemove", onMove);
      canvas.removeEventListener("click", onClick);
    };
  }, []);

  const cerrarChat = () => {
    if (elegido) volverRef.current(elegido.agente.id);
    setElegido(null);
  };

  return (
    <div ref={wrapRef} style={{ position: "fixed", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "#0b0814" }}>
      <canvas ref={canvasRef} style={{ display: "block" }} />
      <button className="ajustes__boton pixel-ui" onClick={() => setAjustes(true)}>⚙ AJUSTES</button>
      <button
        className="ajustes__boton salir__boton pixel-ui"
        onClick={async () => {
          await fetch("/api/login", { method: "DELETE" }).catch(() => {});
          window.location.assign("/login");
        }}
      >
        SALIR
      </button>
      {elegido && (
        <ChatModal key={elegido.agente.id} agente={elegido.agente} avatar={elegido.avatar} abrirVoz={elegido.abrirVoz} onClose={cerrarChat} />
      )}
      {ajustes && (
        <AjustesModal
          onClose={() => setAjustes(false)}
          onCrearVoz={(id) => {
            // De Ajustes al chat del agente, con el panel de voz ya abierto.
            const t = TEAM.find((x) => x.id === id);
            if (!t) return;
            setAjustes(false);
            setElegido({ agente: t, avatar: retratoRef.current(t), abrirVoz: true });
          }}
        />
      )}
    </div>
  );
}
