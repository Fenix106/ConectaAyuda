# Conecta Ayuda

Página web de la Casa de Reposo Mis Tatas (Chincha Alta).

## Cómo ejecutar el proyecto
1. Descomprime el proyecto y ábrelo en Visual Studio Code.
2. En la terminal, dentro de la carpeta `ConectaAyuda`, ejecuta: `npm start`
3. Abre http://localhost:3000 en el navegador.
   (Ya no se abre `index.html` con Live Server: el calendario necesita el servidor.)

## Vista de la encargada (calendario)
- Dirección: http://localhost:3000/admin
- La primera vez que se inicia el servidor se crea la cuenta y la contraseña se muestra UNA vez en la terminal.
  Usuario: `encargada`. Puedes elegirlos antes de la primera ejecución con las variables
  `ADMIN_USER` y `ADMIN_PASS` (por ejemplo, en PowerShell: `$env:ADMIN_PASS="mi-clave"; npm start`).
- Si pierdes la contraseña, borra la carpeta `data/` y vuelve a iniciar (se pierden las actividades guardadas).
- Las actividades se guardan en `data/db.json` (esta carpeta no se sube a Git).

## Configurar WhatsApp
1. Abre `js/script.js`.
2. Busca `const NUMERO_WHATSAPP = "519XXXXXXXX";`.
3. Reemplaza el valor por el número real del asilo, con código de país y sin el signo +, espacios ni guiones.
   Ejemplo ficticio: `51987654321`.
4. Los mensajes predefinidos de cada botón están justo debajo, en `mensajes`.

## Imágenes
- El logotipo está en `img/logo.png` y la foto del inicio en `img/hero.jpg`.
- Las imágenes del carrusel de Certificaciones están en `img/certificaciones/`.
  Para agregar o cambiar fotos, edita los slides (`carousel-item`) y los puntos indicadores en `certificaciones.html`.

## Nota
El chatbot incluido es básico: responde preguntas frecuentes mediante reglas de JavaScript. No es todavía un chatbot con inteligencia artificial.

## Publicar en Netlify (gratis)
Netlify no ejecuta server.js; en su lugar usa `netlify/functions/api.mjs` (misma API) y guarda las actividades en Netlify Blobs.
`server.js` sigue sirviendo para trabajar en tu computadora (`npm start`).
1. Sube todo el proyecto a GitHub (git add -A, commit y push).
2. En Netlify: Add new site > Import an existing project > GitHub > repositorio ConectaAyuda. Los ajustes salen de netlify.toml.
3. Antes de publicar, en Site configuration > Environment variables agrega:
   - ADMIN_USER = encargada (o el usuario que quieras)
   - ADMIN_PASS = la contraseña de la encargada (obligatoria)
4. Deploy. La vista de la encargada queda en https://TU-SITIO.netlify.app/admin
- Para cambiar la contraseña: cambia ADMIN_PASS en Netlify y haz Deploy > Trigger deploy.
- Las actividades no se borran al volver a publicar el sitio.
- Para tener tu propio nombre (por ejemplo misatatas.com) usa Domain management en Netlify.
