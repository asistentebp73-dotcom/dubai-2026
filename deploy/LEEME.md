# Publicar la oficina en oficina.pymia.lat

La oficina vive en un servidor de DigitalOcean, con HTTPS automático (Caddy + Let's Encrypt). pymia.lat sigue en Netlify, igual que hoy. Solo se agregan un registro DNS y un enlace.

Todos los comandos se escriben en **Git Bash**, dentro de la carpeta `dubai-2026`.

## 1. Crear el servidor (droplet)

En DigitalOcean: **Create → Droplets**.

| Opción | Elegir |
|---|---|
| Región | New York (NYC3): la más cercana a Argentina |
| Imagen | Ubuntu 24.04 (LTS) x64 |
| Tamaño | Basic → Regular → **2 GB / 1 CPU / 50 GB**, US$ 12 por mes |
| Autenticación | **SSH Key** → New SSH Key → pegá lo que muestra `cat ~/.ssh/id_ed25519.pub` |
| Nombre | `pymia-oficina` |
| Backups | Opcional: +US$ 2,40 por mes, una copia semanal del servidor entero |

El plan de 1 GB (US$ 6) también anda, pero compilar tarda mucho más.

Al terminar, DigitalOcean te muestra la **IP** del servidor. En esta guía aparece como `IP`.

## 2. Apuntar oficina.pymia.lat al servidor

En Netlify: **Domains → pymia.lat → DNS settings → Add new record**.

- Tipo: `A`
- Nombre: `oficina`
- Valor: la `IP` del servidor

Para comprobarlo, en unos minutos `nslookup oficina.pymia.lat` tiene que mostrar esa IP.

## 3. Preparar el servidor (una sola vez)

```bash
ssh root@IP 'bash -s' < deploy/preparar-servidor.sh
```

El script deja el servidor así:

- Docker instalado.
- Firewall con solo los puertos 22, 80 y 443 abiertos.
- SSH solo con llave, con fail2ban para frenar intentos de entrar.
- Actualizaciones de seguridad automáticas.
- 2 GB de memoria de intercambio.
- Hora de Argentina.

La primera vez, SSH pregunta si confiás en el servidor: respondé `yes`.

## 4. Subir la oficina (la primera vez)

```bash
bash deploy/subir.sh IP --primera-vez
```

Sube el código, tus datos (contraseña, llaves, publicaciones y newsletters) y la cuenta de servicio de Google. Esa cuenta va solo al servidor, nunca al repositorio. Después compila y arranca la oficina.

La primera compilación tarda unos 5 minutos. Al final muestra:

`✔ Oficina en línea: https://oficina.pymia.lat/agentes-pymia`

Entrás con tu misma contraseña de siempre.

> Desde ese momento, **la oficina de verdad es la del servidor**: lo que produzca el equipo queda allá. La de tu computadora queda para probar cambios.

## 5. Actualizar después de un cambio

Hacé commit del cambio y corré:

```bash
bash deploy/subir.sh IP
```

Sube solo el código. Tus datos del servidor no se tocan.

## 6. Copia de seguridad

```bash
bash deploy/copia-de-seguridad.sh IP
```

Guarda los datos en `~/pymia-copias/`. Tiene llaves: cuidala como una contraseña.

## 7. El enlace desde pymia.lat

En la web (repositorio `pymia-os`, `index.html`) va un enlace junto a "CEO Dashboard", en el menú y en el pie:

```html
<a href="https://oficina.pymia.lat/agentes-pymia">Oficina virtual</a>
```

Sin la contraseña no se ve nada: quien entre ve solo la pantalla de acceso.

## Si algo falla

| Problema | Solución |
|---|---|
| Ver qué pasa en el servidor | `ssh root@IP 'cd /opt/pymia/app && docker compose -f deploy/docker-compose.prod.yml logs --tail 80'` |
| Reiniciar la oficina | `ssh root@IP 'cd /opt/pymia/app && docker compose -f deploy/docker-compose.prod.yml restart'` |
| Cambiar la contraseña en el servidor | `ssh -t root@IP 'cd /opt/pymia/app && docker compose -f deploy/docker-compose.prod.yml exec app node scripts/clave.mjs'` |
| No sale el certificado HTTPS | El DNS del paso 2 todavía no apunta a la IP. Esperá unos minutos y volvé a correr `subir.sh`. |
