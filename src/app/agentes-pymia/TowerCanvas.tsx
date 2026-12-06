"use client";

/**
 * PYMIA.LAT — la torre de cinco plantas con el equipo de agentes.
 *
 * Fondo: el skyline de Dubái cubre la pantalla y la torre realista va al centro,
 * a todo el alto. Las coordenadas son fracciones de la torre (0-1), así que la
 * escena se ve igual a cualquier tamaño.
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
// public/pymia/torre-real.webp: cinco plantas realistas apiladas (1508×2195).
// Las coordenadas de zonas y pisos son fracciones de esa imagen.
const TORRE_W = 1508;
const TORRE_H = 2195;
const FLOOR_Y = [0.1845, 0.3827, 0.5809, 0.779, 0.9772]; // línea de pies de cada planta
const PISO_ALTO = 435 / TORRE_H; // alto de una planta, en fracción de la torre
const SPRITE_ALTO = 0.55; // alto del personaje, en fracción del alto de una planta
const MARGEN_SUP = 0.09; // aire sobre la torre (fracción de la pantalla) para el cartel del techo
// Skyline de fondo (public/pymia/dubai-skyline.webp): dónde está el Burj Khalifa.
const BURJ_X = 0.586;
const FRAME_W = 16;
const FRAME_H = 32;
// El mostrador de recepción, en píxeles de la torre: se vuelve a dibujar
// encima de DIANA para que quede detrás.
const MOSTRADOR = { x: 222, y: 2030, w: 200, h: 102 };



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

const WALK_SPEED = 0.035; // fracción del ancho por segundo
const WALK_FPS = 6;
const TYPE_FPS = 3;

// ─── Estado de animación ───────────────────────────────────────────────────────
interface Actor {
  t: Tenant;
  x: number;
  target: number;
  facing: 1 | -1;
  pauseLeft: number;
  clock: number;
}

function rand(a: number, b: number) {
  return a + Math.random() * (b - a);
}

function makeActor(t: Tenant, x?: number): Actor {
  const z = ZONES[t.zone];
  const start = t.seat ?? x ?? rand(z.from, z.to);
  return { t, x: start, target: start, facing: Math.random() < 0.5 ? 1 : -1, pauseLeft: rand(0.5, 4), clock: Math.random() * 10 };
}

function step(a: Actor, dt: number) {
  a.clock += dt;
  if (a.t.seat !== undefined) return;
  const z = ZONES[a.t.zone];
  if (a.pauseLeft > 0) {
    a.pauseLeft -= dt;
    if (a.pauseLeft <= 0) a.target = rand(z.from, z.to);
    return;
  }
  const d = a.target - a.x;
  const move = WALK_SPEED * dt;
  if (Math.abs(d) <= move) {
    a.x = a.target;
    a.pauseLeft = rand(2, 7);
  } else {
    a.x += Math.sign(d) * move;
    a.facing = d > 0 ? 1 : -1;
  }
}

// Lámina con el tono ya girado, horneada una sola vez por (paleta, tono).
const sheetCache = new Map<string, HTMLCanvasElement>();
function sheetFor(images: HTMLImageElement[], palette: number, hue: number): HTMLCanvasElement | null {
  const img = images[palette];
  if (!img || !img.complete || !img.naturalWidth) return null;
  const key = `${palette}:${hue}`;
  let c = sheetCache.get(key);
  if (!c) {
    c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const cx = c.getContext("2d")!;
    if (hue) cx.filter = `hue-rotate(${hue}deg)`;
    cx.drawImage(img, 0, 0);
    sheetCache.set(key, c);
  }
  return c;
}

function hashPalette(id: string) {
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
  const [ajustes, setAjustes] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const wrap = wrapRef.current!;
    const ctx = canvas.getContext("2d")!;

    const torre = new Image();
    torre.src = "/pymia/torre-real.webp";
    const cielo = new Image();
    cielo.src = "/pymia/dubai-skyline.webp";
    const sheets = Array.from({ length: 6 }, (_, i) => {
      const im = new Image();
      im.src = `/pymia/chars/char_${i}.png`;
      return im;
    });

    const actors: Actor[] = TEAM.map((t) => makeActor(t));
    const subs = new Map<string, Actor>();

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
    // Retrato para la cabecera del chat: el cuadro de frente, con su tono.
    const retrato = (t: Tenant): string | null => {
      const sheet = sheetFor(sheets, t.palette, t.hue ?? 0);
      if (!sheet) return null;
      const fw = sheet.width / 7;
      const fh = sheet.height / 3;
      const c = document.createElement("canvas");
      c.width = fw;
      c.height = fh;
      c.getContext("2d")!.drawImage(sheet, fw, 0, fw, fh, 0, 0, fw, fh);
      return c.toDataURL();
    };
    retratoRef.current = retrato;
    // El agente bajo el mouse muestra su etiqueta completa (nombre y cargo).
    let encima: string | null = null;
    const onMove = (e: MouseEvent) => {
      const t = enPunto(e);
      encima = t?.id ?? null;
      canvas.style.cursor = t ? "pointer" : "default";
    };
    const onClick = (e: MouseEvent) => {
      const t = enPunto(e);
      if (t) setElegido({ agente: t, avatar: retrato(t) });
    };
    canvas.addEventListener("mousemove", onMove);
    canvas.addEventListener("click", onClick);

    // Etiqueta: solo el nombre; con el mouse encima, también el cargo.
    const drawLabel = (cx: number, bottom: number, name: string, status: string | null, fs: number) => {
      const pad = fs * 0.45;
      ctx.font = `600 ${fs}px ${FONT_FAMILY}`;
      let w = ctx.measureText(name).width;
      if (status) {
        ctx.font = `${fs * 0.92}px ${FONT_FAMILY}`;
        w = Math.max(w, ctx.measureText(status).width);
      }
      w += pad * 2;
      const h = fs * (status ? 2.15 : 1.1) + pad * 1.6;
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

      // Sesión viva → subagentes en el estudio.
      const live = liveRef.current;
      for (const [id, e] of live) {
        if (e.role !== "sub" || subs.has(id)) continue;
        const pal = hashPalette(id) % 6;
        subs.set(id, makeActor({ id, name: e.agentType ? `Subagente ${e.agentType}` : "Subagente", status: STATE_LABEL[e.state], palette: pal, hue: (hashPalette(id) >> 3) % 360, zone: "studio" }));
      }
      for (const [id, a] of subs) {
        const e = live.get(id);
        if (!e) subs.delete(id);
        else a.t = { ...a.t, status: STATE_LABEL[e.state] };
      }

      const all = [...actors, ...subs.values()];
      all.forEach((a) => step(a, dt));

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
      if (cielo.complete && cielo.naturalWidth) {
        // El skyline cubre la pantalla, un poco ampliado, con el Burj Khalifa
        // en el espacio libre a la derecha de la torre.
        const ch = Math.max(H * 1.12, (W / cielo.naturalWidth) * cielo.naturalHeight);
        const cw = (ch * cielo.naturalWidth) / cielo.naturalHeight;
        const libre = tx + tw + (W - tx - tw) / 2;
        const ox = Math.min(Math.max(BURJ_X * cw - libre, 0), cw - W);
        ctx.drawImage(cielo, -ox, H - ch, cw, ch);
      }
      if (torre.complete && torre.naturalWidth) {
        ctx.save();
        ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
        ctx.shadowBlur = 40 * k;
        ctx.drawImage(torre, tx, ty, tw, th);
        ctx.restore();
      }

      // Carteles del edificio, detrás de los agentes.
      // Techo: el cartel grande, parado sobre la losa con dos patas.
      const cw0 = tw * 0.34;
      const chh = H * MARGEN_SUP * 0.62;
      const cx0 = tx + (tw - cw0) / 2;
      const cy0 = ty - chh - H * MARGEN_SUP * 0.22;
      ctx.fillStyle = "#1b2130";
      ctx.fillRect(cx0 + cw0 * 0.2, cy0 + chh, 4 * k + 2, ty - cy0 - chh);
      ctx.fillRect(cx0 + cw0 * 0.8, cy0 + chh, 4 * k + 2, ty - cy0 - chh);
      cartel(ctx, cx0, cy0, cw0, chh, { lema: true, circulo: true, marco: "rgba(0, 229, 209, 0.75)", brillo: true });
      // Estudio: un cuadro con el logo en la pared izquierda.
      cartel(ctx, tx + 120 * k, ty + 960 * k, 110 * k, 150 * k, { lema: true, circulo: true, marco: "#d8c2a8" });
      // Sala de reuniones: en la viga, debajo de la sala.
      cartel(ctx, tx + 960 * k, ty + 1732 * k, 300 * k, 26 * k, { marco: "rgba(0, 229, 209, 0.7)", brillo: true });

      const sh = SPRITE_ALTO * piso;
      const sw = (sh * FRAME_W) / FRAME_H;

      // Primero los cuerpos, después todas las etiquetas encima.
      const labels: [number, number, Tenant][] = [];
      const nuevos: typeof hits = [];
      const order = [...all].sort((p, q) => ZONES[p.t.zone].floor - ZONES[q.t.zone].floor || p.x - q.x);
      for (const a of order) {
        const sheet = sheetFor(sheets, a.t.palette, a.t.hue ?? 0);
        const feet = Y(a.t.pies ?? FLOOR_Y[ZONES[a.t.zone].floor]);
        const cx = X(a.x);
        const left = Math.round(cx - sw / 2);
        const top = Math.round(feet - sh);
        if (sheet) {
          // Dos formatos de lámina: la clásica de 16×32, con el perfil
          // mirando a la derecha, y la de alta resolución de 64×128, que mira
          // a la izquierda y se ve mejor reducida con suavizado.
          const fw = sheet.width / 7;
          const fh = sheet.height / 3;
          const hiRes = fw > FRAME_W;
          ctx.imageSmoothingEnabled = hiRes;
          ctx.imageSmoothingQuality = "high";
          let row = 0;
          let col = 1;
          let flip = false;
          if (a.t.seat !== undefined) {
            row = a.t.front ? 0 : 1;
            col = 3 + (Math.floor(a.clock * TYPE_FPS) % 2);
          } else if (a.pauseLeft <= 0) {
            row = 2;
            col = [0, 1, 2, 1][Math.floor(a.clock * WALK_FPS) % 4];
            flip = hiRes ? a.facing > 0 : a.facing < 0;
          }
          if (flip) {
            ctx.save();
            ctx.translate(left + sw, top);
            ctx.scale(-1, 1);
            ctx.drawImage(sheet, col * fw, row * fh, fw, fh, 0, 0, sw, sh);
            ctx.restore();
          } else {
            ctx.drawImage(sheet, col * fw, row * fh, fw, fh, left, top, sw, sh);
          }
        }
        labels.push([cx, top + sh * 0.1, a.t]);
        if (clicable(a.t)) nuevos.push({ x: left + sw * 0.15, y: top + sh * 0.08, w: sw * 0.7, h: sh * 0.92, t: a.t });
      }
      ctx.imageSmoothingEnabled = true;
      // Recepción: el mostrador se vuelve a dibujar delante de DIANA, con la placa del logo.
      if (torre.complete && torre.naturalWidth) {
        const m = MOSTRADOR;
        ctx.drawImage(torre, m.x, m.y, m.w, m.h, tx + m.x * k, ty + m.y * k, m.w * k, m.h * k);
      }
      cartel(ctx, tx + 250 * k, ty + 2050 * k, 150 * k, 50 * k, { lema: true, marco: "rgba(0, 229, 209, 0.6)" });

      const fs = LABEL_FONT * piso;
      let arriba: [number, number, Tenant] | null = null;
      for (const l of labels) {
        if (l[2].id === encima) { arriba = l; continue; }
        const caja = drawLabel(l[0], l[1], l[2].name, null, fs);
        if (clicable(l[2])) nuevos.push({ ...caja, t: l[2] });
      }
      if (arriba) {
        const caja = drawLabel(arriba[0], arriba[1], arriba[2].name, arriba[2].status, fs);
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

  return (
    <div ref={wrapRef} style={{ position: "fixed", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "#0b0814" }}>
      <canvas ref={canvasRef} style={{ display: "block" }} />
      <button className="ajustes__boton pixel-ui" onClick={() => setAjustes(true)}>⚙ AJUSTES</button>
      {elegido && (
        <ChatModal key={elegido.agente.id} agente={elegido.agente} avatar={elegido.avatar} abrirVoz={elegido.abrirVoz} onClose={() => setElegido(null)} />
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
