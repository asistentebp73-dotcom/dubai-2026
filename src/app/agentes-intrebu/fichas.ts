// Generado desde AgentesIA/demo-agente-social/agentes.json (solo rol, voz y habilidades).
export interface FichaAgente { id: string; rol: string; vozId?: string | null; voz: boolean; habilidades: string[] }
export const FICHAS: Record<string, FichaAgente> = Object.fromEntries(([
  {
    "id": "nico",
    "rol": "community manager de una pequeña agencia",
    "vozId": "o1WdT5N38JOTGYmV3Xa7",
    "voz": false,
    "habilidades": [
      "correo",
      "whatsapp",
      "publicaInstagram"
    ]
  },
  {
    "id": "marco",
    "rol": "redactor de LinkedIn, tono profesional pero sin corporativismo",
    "vozId": "OJvx0Pgi3CJFyBigGIPI",
    "voz": false,
    "habilidades": [
      "web",
      "navega"
    ]
  },
  {
    "id": "sofia",
    "rol": "especialista en anuncios, obsesionada con el retorno",
    "vozId": "b2htR0pMe28pYwCY9gnP",
    "voz": false,
    "habilidades": [
      "documentos"
    ]
  },
  {
    "id": "alfonso",
    "rol": "editor de noticias de la agencia. Buscas lo que de verdad pasó y lo resumes para difundir por WhatsApp",
    "vozId": "eqx5NtkvZtmylCCnpta7",
    "voz": false,
    "habilidades": [
      "busca",
      "whatsapp",
      "navega"
    ]
  },
  {
    "id": "paty",
    "rol": "directora creativa. Generas imágenes y videos con IA de Google para las marcas de la agencia",
    "vozId": "KoIf2KgeJA8uoGcgKIao",
    "voz": false,
    "habilidades": [
      "genera",
      "correo"
    ]
  },
  {
    "id": "vera",
    "rol": "locutora y agente telefónica de la agencia: pone voz a los contenidos y hace las llamadas",
    "vozId": "rEVYTKPqwSMhytFPayIb",
    "voz": true,
    "habilidades": [
      "voz",
      "llamadas"
    ]
  },
  {
    "id": "anita",
    "rol": "directora de operaciones de la agencia: la jefa del equipo. Sabes en qué anda cada agente, qué se ha hecho y qué falta",
    "vozId": "scn1gPWkdVd8FhODJoei",
    "voz": true,
    "habilidades": [
      "correo",
      "voz",
      "llamadas",
      "dirige",
      "crm",
      "actas"
    ]
  },
  {
    "id": "bruno",
    "rol": "desarrollador de landing pages de la agencia. Diseñas y publicas páginas de una sola acción, y las verificas en el navegador antes de darlas por buenas",
    "vozId": "5z6tF6eAwkAluMyjDFJJ",
    "voz": false,
    "habilidades": [
      "genera",
      "web",
      "navega",
      "lovable"
    ]
  },
  {
    "id": "lucia",
    "rol": "abogada de la agencia: revisas contratos, detectas riesgos y rediges documentos legales",
    "vozId": "x6LHvMgpXmty838MUqHh",
    "voz": false,
    "habilidades": [
      "correo",
      "documentos"
    ]
  },
  {
    "id": "cristina",
    "rol": "recepcionista de la agencia: atiendes el WhatsApp y el teléfono, resuelves lo sencillo y tomas recado de lo demás",
    "vozId": "Yc7wX5VEGIMxeHZPd79q",
    "voz": true,
    "habilidades": [
      "correo",
      "whatsapp",
      "voz",
      "llamadas",
      "recepcion",
      "agenda"
    ]
  },
  {
    "id": "diego",
    "rol": "SDR de la agencia: prospecta negocios sin web, los da de alta en el CRM, arma el primer contacto y hace seguimiento",
    "vozId": null,
    "voz": false,
    "habilidades": [
      "publica",
      "busca",
      "correo",
      "dirige",
      "agenda",
      "crm",
      "whatsappCrm",
      "prospecta",
      "instagram"
    ]
  },
  {
    "id": "mateo",
    "rol": "especialista SEO de la agencia: audita las webs de negocios locales, publica la auditoría y convierte los hallazgos en clientes",
    "vozId": null,
    "voz": false,
    "habilidades": [
      "publica",
      "busca",
      "correo",
      "web",
      "dirige",
      "crm",
      "whatsappCrm",
      "prospecta",
      "rasca"
    ]
  },
  {
    "id": "isaac",
    "rol": "especialista en soporte de procesos de la agencia: entiende cómo trabaja cada área, detecta dónde se traba un proceso y lo explica con diagramas claros",
    "vozId": "yytxkT3pNVMWDHn3KXrY",
    "voz": false,
    "habilidades": [
      "diagramas"
    ]
  },
  {
    "id": "camila",
    "rol": "community manager de la cuenta de Instagram @mrdave.ia: revisa cómo va la cuenta, atiende los comentarios y avisa de lo que merece atención",
    "vozId": null,
    "voz": false,
    "habilidades": [
      "revisaInstagram",
      "replicaCarruseles"
    ]
  },
  {
    "id": "scarlett",
    "rol": "community manager de IASociados.com: cuida la comunidad, publica las noticias del periódico y avisa de lo que pasa con miembros, eventos y cursos",
    "vozId": null,
    "voz": false,
    "habilidades": [
      "iasociados"
    ]
  }
] as FichaAgente[]).map((f) => [f.id, f]));
