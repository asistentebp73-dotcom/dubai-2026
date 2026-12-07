/**
 * El equipo de redes del dueño: trabaja home office (no está en la torre), lo
 * coordina HERMES, el community manager, y todos reportan a ATHENA (marketing).
 * Lo comparten el navegador (la sala de redes) y el servidor (chat y producción).
 *
 * Aquí va el oficio de cada especialista, que es genérico. La marca del dueño
 * (voz, temas, cuentas) vive en .data/marca.json, fuera de git.
 */

export type RedId = "linkedin" | "instagram" | "tiktok" | "youtube" | "facebook" | "x";

export interface Formato {
  id: string;
  nombre: string;
  /** Proporción de la imagen o del video. */
  aspecto: "1:1" | "4:5" | "9:16" | "16:9";
  /** Lleva guion de video (escenas). */
  video?: boolean;
  /** Lleva diapositivas (carrusel). */
  diapositivas?: boolean;
}

export interface Red {
  id: RedId;
  nombre: string;
  /** Dónde se publica a mano. `texto` se reemplaza por el texto de la publicación. */
  publicar: string;
  formatos: Formato[];
  /** Lo que el especialista sabe de su red. */
  oficio: string;
}

export const REDES: Red[] = [
  {
    id: "linkedin",
    nombre: "LinkedIn",
    publicar: "https://www.linkedin.com/feed/?shareActive=true&text={texto}",
    formatos: [
      { id: "post", nombre: "Post de texto con imagen", aspecto: "4:5" },
      { id: "carrusel", nombre: "Carrusel (documento PDF)", aspecto: "4:5", diapositivas: true },
      { id: "video", nombre: "Video corto vertical", aspecto: "9:16", video: true },
    ],
    oficio: [
      "LinkedIn premia el tiempo de lectura y la conversación de calidad: comentarios con sustancia, guardados y compartidos con opinión pesan más que los «me gusta».",
      "Los carruseles en PDF (documentos) son el formato que más interacción logra: de 6 a 10 diapositivas, una idea por diapositiva, la primera es el gancho y la última un resumen con pregunta.",
      "Las dos primeras líneas se ven antes del «ver más»: tienen que dar ganas de abrir. Frases cortas, mucho aire, una idea por párrafo. De 120 a 250 palabras en un post.",
      "Nada de enlaces en el cuerpo (bajan el alcance): si hace falta, «link en el primer comentario».",
      "Cerrá con una pregunta concreta que invite a contar experiencia, nunca «¿qué opinan?» genérico ni pedidos de «me gusta».",
      "Máximo 3 hashtags, específicos. La autoridad se gana con datos verificables, casos reales y opinión propia con fundamento.",
    ].join("\n"),
  },
  {
    id: "instagram",
    nombre: "Instagram",
    publicar: "https://www.instagram.com/",
    formatos: [
      { id: "carrusel", nombre: "Carrusel", aspecto: "4:5", diapositivas: true },
      { id: "reel", nombre: "Reel", aspecto: "9:16", video: true },
      { id: "post", nombre: "Foto de feed", aspecto: "4:5" },
    ],
    oficio: [
      "Los reels traen alcance (llegan a quien no te sigue); los carruseles, interacción y guardados. Que te lo manden por mensaje directo es de las señales que más pesan para llegar a gente nueva: pensá cada pieza para que alguien diga «esto se lo paso a…».",
      "Instagram penaliza el contenido que no es original (republicado o con marca de agua de otra app): todo propio.",
      "Reel: gancho visual y de texto en los primeros 3 segundos, de 15 a 60 segundos, que pueda verse en loop, subtítulos siempre (la mayoría lo ve sin sonido).",
      "Carrusel: hasta 20 diapositivas, ideal de 7 a 10; la primera promete un resultado concreto, cada una se entiende sola y la última pide guardar o mandar.",
      "Caption: la primera línea es el gancho; después valor y una llamada a la acción (guardá, mandáselo a, comentá una palabra). De 3 a 5 hashtags de nicho; las palabras clave en el texto ayudan a que te encuentren en la búsqueda.",
    ].join("\n"),
  },
  {
    id: "tiktok",
    nombre: "TikTok",
    publicar: "https://www.tiktok.com/upload",
    formatos: [
      { id: "video", nombre: "Video vertical", aspecto: "9:16", video: true },
      { id: "fotos", nombre: "Carrusel de fotos", aspecto: "9:16", diapositivas: true },
    ],
    oficio: [
      "El tiempo de visualización manda, sobre todo el de los primeros segundos: si no engancha en 1 o 2 segundos, se pierde.",
      "TikTok es también un buscador: lo que se dice en voz, el texto en pantalla y la descripción tienen que incluir las palabras que la gente busca («cómo cobrar más rápido», «automatizar WhatsApp»).",
      "Funciona lo útil y específico contado con naturalidad, a cámara, con celular; no hace falta bailar ni producción cara.",
      "Estructura: gancho (problema o resultado), 3 pasos o un antes/después, cierre que invite a seguir para la parte 2 o a comentar. De 20 a 45 segundos para empezar.",
      "Texto en pantalla con el gancho desde el primer cuadro; subtítulos; 3 a 5 hashtags relevantes.",
    ].join("\n"),
  },
  {
    id: "youtube",
    nombre: "YouTube",
    publicar: "https://studio.youtube.com/",
    formatos: [
      { id: "short", nombre: "Short", aspecto: "9:16", video: true },
      { id: "video", nombre: "Video largo (guion)", aspecto: "16:9", video: true },
    ],
    oficio: [
      "YouTube es búsqueda y retención: el título y la miniatura deciden si hacen clic; los primeros 30 segundos, si se quedan.",
      "Título: la búsqueda concreta más una promesa (máximo 60 caracteres). Miniatura: una cara o un objeto, una emoción, contraste alto; la imagen sin texto (el texto se agrega aparte, de 3 o 4 palabras).",
      "Short: de 20 a 50 segundos, gancho inmediato, una sola idea, final que vuelva al principio.",
      "Video largo: promesa en los primeros 15 segundos, capítulos con marcas de tiempo, un ejemplo real por punto, llamada a suscribirse cuando ya se dio valor, no al principio.",
      "Descripción con las palabras clave en las dos primeras líneas y los enlaces útiles.",
    ].join("\n"),
  },
  {
    id: "facebook",
    nombre: "Facebook",
    publicar: "https://www.facebook.com/",
    formatos: [
      { id: "post", nombre: "Post con imagen", aspecto: "4:5" },
      { id: "reel", nombre: "Reel", aspecto: "9:16", video: true },
    ],
    oficio: [
      "Facebook sigue siendo fuerte entre dueños de comercios y pymes de más de 35 años, en grupos y en comunidad local.",
      "Funcionan las historias cercanas, los casos de negocios del barrio, las preguntas que invitan a contar experiencia y los reels (Facebook los recomienda a quien no te sigue).",
      "Textos de 40 a 120 palabras, lenguaje simple, sin tecnicismos; una imagen real o cercana rinde más que una muy producida.",
      "Los enlaces externos bajan el alcance: mejor el valor completo en el post y el enlace en un comentario. Responder cada comentario el primer día multiplica el alcance.",
    ].join("\n"),
  },
  {
    id: "x",
    nombre: "X",
    publicar: "https://x.com/intent/post?text={texto}",
    formatos: [
      { id: "post", nombre: "Post", aspecto: "16:9" },
      { id: "hilo", nombre: "Hilo", aspecto: "16:9", diapositivas: true },
    ],
    oficio: [
      "X premia la conversación y la rapidez: opinión clara sobre lo que está pasando hoy, con dato.",
      "Post: hasta 280 caracteres, una idea afilada, sin hashtags de relleno (1 como mucho).",
      "Hilo: de 5 a 8 posts; el primero promete y engancha (se lee solo en el feed), cada post se entiende solo, el último resume y pide seguir o comentar. En el hilo, cada «diapositiva» es un post.",
      "Las respuestas con valor a cuentas grandes del tema hacen crecer tanto como los posts propios.",
    ].join("\n"),
  },
];

export interface AgenteRedes {
  id: string;
  nombre: string;
  /** La red de la que se ocupa; null para el community manager. */
  red: RedId | null;
  cargo: string;
  que_hace: string;
  /** Foto en su casa (public/pymia/redes). */
  foto: string;
}

export const JEFA_REDES = "athena";

export const EQUIPO_REDES: AgenteRedes[] = [
  { id: "hermes", nombre: "HERMES", red: null, cargo: "Community Manager", que_hace: "Coordina al equipo de redes, arma el plan semanal, revisa la calidad de cada publicación antes de que llegue al dueño y le reporta a ATHENA.", foto: "/pymia/redes/hermes.webp" },
  { id: "solon", nombre: "SOLÓN", red: "linkedin", cargo: "Especialista en LinkedIn", que_hace: "Posts, carruseles y los tres newsletters del dueño en LinkedIn.", foto: "/pymia/redes/solon.webp" },
  { id: "iris", nombre: "IRIS", red: "instagram", cargo: "Especialista en Instagram", que_hace: "Carruseles, reels y feed de Instagram.", foto: "/pymia/redes/iris.webp" },
  { id: "talia", nombre: "TALÍA", red: "tiktok", cargo: "Especialista en TikTok", que_hace: "Videos verticales y carruseles de fotos para TikTok.", foto: "/pymia/redes/talia.webp" },
  { id: "caliope", nombre: "CALÍOPE", red: "youtube", cargo: "Especialista en YouTube", que_hace: "Shorts y guiones de videos largos para YouTube.", foto: "/pymia/redes/caliope.webp" },
  { id: "hebe", nombre: "HEBE", red: "facebook", cargo: "Especialista en Facebook", que_hace: "Posts, reels y comunidad en Facebook.", foto: "/pymia/redes/hebe.webp" },
  { id: "eco", nombre: "ECO", red: "x", cargo: "Especialista en X", que_hace: "Posts e hilos en X sobre lo que está pasando.", foto: "/pymia/redes/eco.webp" },
];

/**
 * La asistente personal del dueño en su consultora, Buenas Prácticas, que es
 * cliente de Pymia.Lat: es el nexo entre los dos. Atiende por él lo que se puede
 * tercerizar (lo resuelve, se lo encarga a un experto o al equipo de redes) y le
 * escala solo lo urgente o relevante a su bandeja.
 */
export const ASISTENTE_BP: AgenteRedes = {
  id: "eunomia",
  nombre: "EUNOMIA",
  red: null,
  cargo: "Asistente personal · Buenas Prácticas",
  que_hace: "Atiende por el dueño los temas de su consultora que se pueden tercerizar, los encarga a los expertos de Pymia.Lat o al equipo de redes, y le escala solo lo urgente o relevante.",
  foto: "/pymia/redes/eunomia.webp",
};

/** Todos los que trabajan fuera de la torre. */
export const REMOTOS: AgenteRedes[] = [...EQUIPO_REDES, ASISTENTE_BP];

export function agenteRedes(id: string): AgenteRedes | undefined {
  return REMOTOS.find((a) => a.id === id);
}

export function redDe(id: string): Red | undefined {
  return REDES.find((r) => r.id === id);
}

/** El especialista de una red. */
export function especialistaDe(red: RedId): AgenteRedes {
  return EQUIPO_REDES.find((a) => a.red === red)!;
}

export const CM = EQUIPO_REDES[0];
