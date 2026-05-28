# Imagen de despliegue del SED. Sin dependencias externas: solo Node 22.
FROM node:22-alpine

WORKDIR /app

# Copiamos el código (no hay dependencias que instalar).
COPY . .

# La base SQLite vive en /app/data (puede montarse un volumen persistente aquí).
RUN mkdir -p /app/data

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000
EXPOSE 3000

# node:sqlite requiere la bandera experimental en Node 22.
CMD ["node", "--experimental-sqlite", "server/index.js"]
