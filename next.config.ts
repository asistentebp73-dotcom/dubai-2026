import path from "path";
import type { NextConfig } from "next";

// Qué puede cargar y a dónde puede conectarse la página. Scripts: solo los propios
// (Next necesita los inline para arrancar) y el módulo de audio de la voz en vivo
// (ElevenLabs lo baja de jsDelivr). Conexiones: la propia oficina y la voz
// (ElevenLabs y LiveKit). En desarrollo, Next además necesita eval.
const DEV = process.env.NODE_ENV !== "production";
const CSP = [
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'self'",
  `script-src 'self' 'unsafe-inline' blob: https://cdn.jsdelivr.net/npm/@alexanderolsen/${DEV ? " 'unsafe-eval'" : ""}`,
  `connect-src 'self' https://*.elevenlabs.io wss://*.elevenlabs.io https://*.livekit.cloud wss://*.livekit.cloud https://cloud-api.livekit.io https://cdn.jsdelivr.net${DEV ? " ws:" : ""}`,
].join("; ");

// Encabezados de seguridad para todas las respuestas.
const SEGURIDAD = [
  // Nadie puede meter la oficina dentro de otra página (clickjacking).
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: CSP },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" },
  // El micrófono solo para la propia oficina (dictado y voz en vivo); nada de cámara ni ubicación.
  { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
  // Solo tiene efecto servido por HTTPS: el navegador recuerda usar siempre HTTPS.
  ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
];

const nextConfig: NextConfig = {
  output: "standalone",
  devIndicators: false,
  poweredByHeader: false,
  serverExternalPackages: ["fs", "path", "readline"],
  // La raíz es este proyecto (y no una carpeta de arriba con otro package-lock.json).
  outputFileTracingRoot: path.join(__dirname),
  // Los datos privados (contraseña, llaves, marca) nunca entran al paquete de producción:
  // el servidor los lee de .data/ en tiempo de ejecución. (Lo que el proxy arrastra
  // igual, como acceso.json, lo borra el script postbuild de package.json.)
  outputFileTracingExcludes: { "/**": ["./.data/**/*", "./.env*", "docs/**", "*.md", "Dockerfile", "docker-compose.yml"] },
  async headers() {
    return [{ source: "/:path*", headers: SEGURIDAD }];
  },
};

export default nextConfig;
