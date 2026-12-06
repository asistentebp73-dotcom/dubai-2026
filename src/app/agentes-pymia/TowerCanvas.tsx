"use client";

/**
 * PYMIA.LAT — la torre de cinco plantas con el equipo de agentes.
 *
 * Fondo: public/pymia/torre.webp (1376×956), la misma escena "building" de
 * AgentesIA. Todas las coordenadas son fracciones del cuadro (0-1), así que la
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

// ─── Geometría del cuadro ──────────────────────────────────────────────────────
const BG_W = 1376;
const BG_H = 956;
const FLOOR_Y = [0.207, 0.3985, 0.6015, 0.796, 0.977]; // línea de pies de cada planta
const SPRITE_SCALE = 2.6; // píxeles de cuadro por píxel de sprite
const FRAME_W = 16;
const FRAME_H = 32;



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
const LABEL_BG = "rgba(18, 18, 32, 0.88)";
const LABEL_BORDER = "rgba(140, 130, 200, 0.85)";
const LABEL_NAME = "#9fb4ff";
const LABEL_TEXT = "#f2f2f7";
const LABEL_FONT = 14; // en píxeles de cuadro
const FONT_FAMILY = "'FS Pixel Sans', monospace";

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

    const bg = new Image();
    bg.src = "/pymia/torre.webp";
    // Vista real de Dubái para la franja exterior, a la derecha de la torre.
    const vista = new Image();
    vista.src = "/pymia/dubai-burj.jpg";
    // La fuente solo la usa el canvas: sin pedirla, el navegador no la descarga.
    void document.fonts?.load(`12px ${FONT_FAMILY}`);
    const sheets = Array.from({ length: 6 }, (_, i) => {
      const im = new Image();
      im.src = `/pymia/chars/char_${i}.png`;
      return im;
    });

    const actors: Actor[] = TEAM.map((t) => makeActor(t));
    const subs = new Map<string, Actor>();

    let cssW = 0;
    let cssH = 0;
    const resize = () => {
      const vw = wrap.clientWidth;
      const vh = wrap.clientHeight;
      cssW = Math.min(vw, (vh * BG_W) / BG_H);
      cssH = (cssW * BG_H) / BG_W;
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
    const onMove = (e: MouseEvent) => {
      canvas.style.cursor = enPunto(e) ? "pointer" : "default";
    };
    const onClick = (e: MouseEvent) => {
      const t = enPunto(e);
      if (t) setElegido({ agente: t, avatar: retrato(t) });
    };
    canvas.addEventListener("mousemove", onMove);
    canvas.addEventListener("click", onClick);

    const drawLabel = (cx: number, bottom: number, name: string, status: string, s: number) => {
      const fs = LABEL_FONT * s;
      const pad = 5 * s;
      ctx.font = `${fs}px ${FONT_FAMILY}`;
      const w = Math.max(ctx.measureText(name).width, ctx.measureText(status).width) + pad * 2;
      const h = fs * 2 + pad * 2.2;
      const x = Math.round(cx - w / 2);
      const y = Math.round(bottom - h);
      ctx.fillStyle = LABEL_BG;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = LABEL_BORDER;
      ctx.lineWidth = Math.max(1, s);
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      ctx.fillStyle = LABEL_NAME;
      ctx.fillText(name, x + pad, y + pad);
      ctx.fillStyle = LABEL_TEXT;
      ctx.fillText(status, x + pad, y + pad + fs * 1.15);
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
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const W = canvas.width;
      const H = canvas.height;
      if (bg.complete && bg.naturalWidth) ctx.drawImage(bg, 0, 0, W, H);
      if (vista.complete && vista.naturalWidth) {
        // La foto cubre la franja de afuera (desde el borde del edificio),
        // recortada alrededor del Burj Khalifa, que está en el centro de la foto.
        const fx = Math.round(0.8255 * W);
        const fw = W - fx;
        // Se muestra la franja vertical de 30 % a 95 % de la foto, para que el Burj se vea grande.
        const y0 = vista.naturalHeight * 0.3;
        const altoFoto = vista.naturalHeight * 0.65;
        const k = H / altoFoto;
        const anchoFoto = vista.naturalWidth * k;
        const desde = Math.min(Math.max(anchoFoto * 0.505 - fw / 2, 0), anchoFoto - fw);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(vista, desde / k, y0, fw / k, altoFoto, fx, 0, fw, H);
        ctx.imageSmoothingEnabled = false;
        // Sombra suave contra la pared, para que la foto quede detrás del edificio.
        const sombra = ctx.createLinearGradient(fx, 0, fx + fw * 0.12, 0);
        sombra.addColorStop(0, "rgba(10, 6, 18, 0.55)");
        sombra.addColorStop(1, "rgba(10, 6, 18, 0)");
        ctx.fillStyle = sombra;
        ctx.fillRect(fx, 0, fw * 0.12, H);
      }

      const s = W / BG_W; // píxeles de pantalla por píxel de cuadro

      // Carteles del edificio, detrás de los agentes.
      // Azotea: un cartel sobre la pileta, con dos patas hasta el borde.
      ctx.fillStyle = "#1a1426";
      ctx.fillRect(0.47 * W, 0.135 * H, 3 * s, 0.03 * H);
      ctx.fillRect(0.567 * W, 0.135 * H, 3 * s, 0.03 * H);
      cartel(ctx, 0.445 * W, 0.075 * H, 0.15 * W, 0.063 * H, { lema: true, circulo: true, marco: "rgba(0, 229, 209, 0.7)", brillo: true });
      // Estudio: el póster de la pared.
      cartel(ctx, 0.2664 * W, 0.4648 * H, 0.0308 * W, 0.0889 * H, { lema: true, circulo: true, marco: "#d8c2a8" });
      // Sala de reuniones: en la viga de la fachada, sobre la sala, donde no la tapan los nombres.
      cartel(ctx, 0.67 * W, 0.6025 * H, 0.08 * W, 0.0145 * H, { marco: "rgba(0, 229, 209, 0.7)", brillo: true });

      const sw = FRAME_W * SPRITE_SCALE * s;
      const sh = FRAME_H * SPRITE_SCALE * s;

      // Primero los cuerpos, después todas las etiquetas encima.
      const labels: [number, number, Tenant][] = [];
      const nuevos: typeof hits = [];
      const order = [...all].sort((p, q) => ZONES[p.t.zone].floor - ZONES[q.t.zone].floor || p.x - q.x);
      for (const a of order) {
        const sheet = sheetFor(sheets, a.t.palette, a.t.hue ?? 0);
        const feet = FLOOR_Y[ZONES[a.t.zone].floor] * H;
        const cx = a.x * W;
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
        labels.push([cx, top + sh * 0.12, a.t]);
        if (clicable(a.t)) nuevos.push({ x: left + sw * 0.2, y: top + sh * 0.1, w: sw * 0.6, h: sh * 0.9, t: a.t });
      }
      // Recepción: la placa del mostrador va delante de DIANA, que queda detrás.
      cartel(ctx, 0.302 * W, 0.94 * H, 0.06 * W, 0.032 * H, { lema: true, marco: "rgba(0, 229, 209, 0.6)" });

      for (const [cx, bottom, t] of labels) {
        const caja = drawLabel(cx, bottom, t.name, t.status, s);
        if (clicable(t)) nuevos.push({ ...caja, t });
      }
      hits = nuevos;

      // Rótulo del edificio, con los colores del logo: PYM + IA + ".LAT".
      ctx.font = `800 ${15 * s}px ${LOGO_FONT}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.letterSpacing = `${1 * s}px`;
      const partes: [string, string][] = [["PYM", LOGO.pym], ["IA", LOGO.ia], [".LAT", LOGO.pym]];
      const total = partes.reduce((n, [t]) => n + ctx.measureText(t).width, 0);
      let tx = W - 18 * s - total;
      for (const [t, color] of partes) {
        ctx.fillStyle = "rgba(7, 24, 40, 0.85)";
        ctx.fillText(t, tx + s, 14 * s + s);
        ctx.fillStyle = color;
        ctx.fillText(t, tx, 14 * s);
        tx += ctx.measureText(t).width;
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
      <canvas ref={canvasRef} style={{ imageRendering: "pixelated", display: "block" }} />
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
