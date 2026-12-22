# BAR DE LOS CHANDI — Espejo Mágico 100% Web (Neón 80s/90s & Edición Navideña)

Versión **100% estática (HTML + CSS + JS)** lista para subir a cualquier hosting con **HTTPS** (Netlify, Vercel, Cloudflare Pages, etc.) sin instalar Python.

Incluye **Guante Neón 80s/90s con ecualizador en la muñeca**, fotos casi a pantalla completa, control de **Zoom de la galería** para monitor vertical (9:16), marcos 10×15 cm oficiales con el televisor NEC **«Bar de los Chandi»** y cambio en 1 clic entre **Edición Neón 80s/90s** y **Edición Navideña Neón 🎄** desde **Ajustes (tecla `C`) → Evento**.

---

## 1. Cómo subirla a internet en 1 minuto (Gratis con HTTPS)

1. Descomprimí la carpeta ZIP.
2. Entrá a https://app.netlify.com/drop
3. Arrastrá la carpeta descomprimida dentro de la página.
4. En 15 segundos te da tu URL HTTPS lista para usar en tu PC con Windows 10 o en celulares.

---

## 2. Impresión silenciosa en Windows 10 (Epson L1250 — 10×15 cm)

1. En Windows 10 → *Panel de control → Dispositivos e impresoras*:
   - Establecé **EPSON L1250 Series** como impresora predeterminada.
   - En *Preferencias de impresión* elegí **10 × 15 cm (4 × 6")**, **Vertical**, **Papel fotográfico** y **Sin bordes**.
2. Abrí primero tu URL en Chrome o Edge normal para aceptar la cámara (Raptor Vision 4K) y calibrar **Ajustes (`C`)** — incluido el **Zoom de galería en `125% Vert.`** para tu monitor vertical.
3. Para el evento, ejecutá **`abrir_espejo_web_kiosko.bat`** (abre Chrome/Edge en pantalla completa con `--kiosk-printing` para imprimir las 1 a 4 copias sin carteles).

---

## 3. Resumen de gestos (con Guante Neón en tiempo real)

| Momento | Gesto | Acción |
| :--- | :--- | :--- |
| **Galería automática** *(tras 10 s sin uso, 5 s por foto)* | 👉 / 👈 **Índice y pulgar** derecha / izquierda | Pasa a la foto siguiente o anterior |
| **Galería automática** | 👍 **Pulgar arriba** | Abre el menú de copias para **imprimir esa foto** |
| **Galería automática** | 🖐️ **Palma abierta** | Pasa al **modo de sacar fotos** |
| **Espejo en espera** | 🖐️ **Palma abierta** | Inicia conteo regresivo `3-2-1` espaciado (**5 s** reales) y saca la foto 10×15 |
| **Revisar foto** *(espera 10 s)* | 👍 **Pulgar arriba** / 👎 **Pulgar abajo** | 👍 Pasa a copias / 👎 Repite foto (2.ª cancela) / **Sin elegir en 10 s: borra la foto y pasa a la galería** |
| **Elegir copias** *(espera 7 s)* | ☝️ `1` – 🖖 `4` dedos + 👍 imprimir | Si pasan **7 s sin elegir**, **no imprime**: guarda la foto (si es nueva) o continúa la galería |
