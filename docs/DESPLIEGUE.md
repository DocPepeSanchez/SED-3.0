# Guía de despliegue — Publicar el SED en internet

Esta guía te lleva paso a paso para poner la plataforma en línea con una **dirección web pública**
que puedas abrir y compartir. No necesitas saber programar.

La plataforma no tiene dependencias externas y se puebla sola al arrancar, así que el despliegue es directo.

---

## Opción A — Render.com (recomendada: gratis y sin instalar nada)

Render conecta directamente con tu repositorio de GitHub y publica la app con unos clics.

### Requisitos
- Una cuenta gratuita en **GitHub** (donde ya está tu código).
- Una cuenta gratuita en **Render** → https://render.com (puedes registrarte con tu GitHub).

### Pasos

1. **Asegura que el código esté en GitHub.**
   Tu código ya está en la rama `claude/confident-planck-XSSOZ`. Si quieres usar la rama principal,
   primero fusiona esa rama (puedo abrir un Pull Request si me lo pides).

2. **Entra a Render** y pulsa **New + → Blueprint**.

3. **Conecta tu repositorio** `DocPepeSanchez/SED-3.0` cuando te lo pida.
   Render detectará el archivo `render.yaml` que ya está en el proyecto y configurará todo solo.

4. Elige la **rama** que quieres publicar (por ejemplo `claude/confident-planck-XSSOZ` o `main`).

5. Pulsa **Apply / Create**. Render instalará y arrancará la plataforma (tarda 1–3 minutos).

6. Cuando termine, Render te dará una **URL pública**, algo como:
   `https://sed-yucatan.onrender.com`
   Esa es tu plataforma en línea. ¡Listo!

### Acceso después de publicar
- **Administrador:** usuario `admin`, contraseña `sed.2024`
  (cámbiala cuanto antes; es una credencial de demostración).
- **Estudiantes:** entra como administrador → **Panel** → *Generar tokens de estudiantes*,
  y reparte los tokens que aparezcan.

### Cosas importantes del plan gratuito de Render
- La app "se duerme" tras unos minutos sin uso; la primera visita después tarda ~30 s en despertar.
- El plan gratuito **no guarda los datos** entre reinicios: la base se reconstruye sola con los
  datos de demostración. Es perfecto para mostrar la plataforma funcionando.
- **Para conservar los datos de verdad** (un POC real con estudiantes), sube al plan *Starter*:
  en `render.yaml` cambia `plan: free` por `plan: starter`, y quita los `#` de las líneas
  `SED_DB` y del bloque `disk:`. Eso añade un disco permanente.

---

## Opción B — Cualquier host con Docker (Fly.io, Railway, VPS propio…)

El proyecto incluye un `Dockerfile`. Si tu host acepta contenedores Docker:

```bash
# Construir la imagen
docker build -t sed-yucatan .

# Ejecutar (publica en el puerto 3000)
docker run -p 3000:3000 sed-yucatan
```

Para conservar los datos entre reinicios, monta un volumen en `/app/data`:

```bash
docker run -p 3000:3000 -v sed_data:/app/data sed-yucatan
```

Variables de entorno útiles:
- `PORT` — puerto (por defecto 3000; muchos hosts lo asignan solos).
- `SED_JWT_SECRET` — secreto para firmar las sesiones (pon un texto largo y aleatorio).
- `SED_DB` — ruta del archivo de base de datos (por defecto `data/sed.db`).

---

## Opción C — En un servidor propio sin Docker

Necesitas **Node.js 22.5 o superior**.

```bash
npm start
# La plataforma queda en el puerto 3000 (o el que indique la variable PORT).
```

Para mantenerla siempre encendida, usa un gestor de procesos como `pm2` o un servicio `systemd`.

---

## Recomendación de seguridad antes de uso real
- Cambia la contraseña del administrador de demostración.
- Define `SED_JWT_SECRET` con un valor propio largo y secreto.
- Sirve siempre por **HTTPS** (Render y la mayoría de hosts lo dan automáticamente).
