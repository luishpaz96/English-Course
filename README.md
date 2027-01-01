# Saturday English

An English course from A1 to C2, and **Saturday English · Live Classroom**, a local-first app to teach it.
The teacher runs it on their own computer; students join from a phone, tablet or laptop with just a browser.

## Features

- **Classes from the books**: units shown in book order; push any section to every screen.
- **Exercises and tests** graded automatically, with a live results grid, teacher overrides, a timer,
  teacher-scored writing and speaking, totals out of 100 and CSV export.
- **Voice chat** with raised hands and floor control, push-to-talk, breakout rooms and 1-to-1 practice.
- **Live captions** with a downloadable transcript, and **pronunciation practice** with a 0–100 score.
- **Recordings** of the dialogues with line-by-line highlighting, played together or alone.
- **Whiteboard**: pen, highlighter, shapes, text, pictures from your computer and several pages; send a
  student to the board, or put an exercise on it and check it in front of everyone. Download the pages as PNG.
- **Chat**, shared YouTube videos and links.
- **Online class**: a temporary public link for students who are not on the same Wi-Fi.

## Screenshots

<table>
<tr><td align="center" width="50%"><img src="docs/screenshots/1-picker.jpg" alt="Choosing a unit" width="420"><br><sub>Choosing a unit</sub></td><td align="center" width="50%"><img src="docs/screenshots/2-teacher.jpg" alt="Teacher view with class prep" width="420"><br><sub>Teacher view with class prep</sub></td></tr>
<tr><td align="center" width="50%"><img src="docs/screenshots/3-exercise.jpg" alt="Graded exercise" width="220"><br><sub>Graded exercise</sub></td><td align="center" width="50%"><img src="docs/screenshots/4-captions-audio.jpg" alt="Shared audio and live captions" width="220"><br><sub>Shared audio and live captions</sub></td></tr>
<tr><td align="center" width="50%"><img src="docs/screenshots/5-rooms.jpg" alt="Breakout rooms" width="420"><br><sub>Breakout rooms</sub></td><td align="center" width="50%"><img src="docs/screenshots/6-pronunciation.jpg" alt="Pronunciation practice" width="220"><br><sub>Pronunciation practice</sub></td></tr>
<tr><td align="center" colspan="2"><img src="docs/screenshots/7-whiteboard.jpg" alt="Whiteboard" width="420"><br><sub>Whiteboard with a student at the board</sub></td></tr>
</table>

## Windows package (no installation)

1. Download [`SaturdayEnglish-Windows.zip`](https://github.com/luishpaz96/English-Course/raw/main/download/SaturdayEnglish-Windows.zip)
   (it's in the `download/` folder) and **extract all** of it.
2. Double-click `Saturday English.exe`. The app is not signed, so Windows SmartScreen may stop it:
   **More info → Run anyway**.
3. If Windows asks about the firewall, **allow access on private networks**.
   Keep the laptop plugged in and turn sleep off during class: if it sleeps, everyone is disconnected.
4. The teacher page opens in your browser (use Chrome or Edge). Keep the black window open during the class.

Your results are saved in the `data` folder next to the program (or in `%APPDATA%\SaturdayEnglish`).

## Run from source

Needs Node.js 20 or later.

```
cd classroom
npm install
npm start          # teacher page opens; students use the address or QR code shown there
npm test           # unit tests, plus browser tests where Playwright is installed
npm run package    # builds classroom/dist/SaturdayEnglish-Windows.zip (needs Node 22.24.0)
```

`PORT`, `HTTPS_PORT` and `NO_OPEN=1` change the defaults (3000, 3443, open the browser).

## Folders

| Folder | What's inside |
|---|---|
| `download/` | The Windows package, ready to use: `SaturdayEnglish-Windows.zip` |
| `course/pdf/` | The books: Course 1 (A1–B2) student book, teacher's guide and tests; Advanced (C1–C2) books and tests |
| `course/builder/` | The scripts that build the PDFs |
| `classroom/server/` | The server: class state, grading, voice routing, sharing |
| `classroom/public/` | The teacher and student apps (plain HTML, CSS and JavaScript) |
| `classroom/content/` | Units, tests and recordings as JSON and MP3 |
| `classroom/tools/` | Content extraction, audio generation and packaging |
| `classroom/test/` | Tests |
| `docs/` | Specification, content schema and development notes |

Recordings are synthetic voices: see [AUDIO_CREDITS.md](AUDIO_CREDITS.md).

---

## Guía rápida (Español)

**Antes de la primera clase:** descarga [`SaturdayEnglish-Windows.zip`](https://github.com/luishpaz96/English-Course/raw/main/download/SaturdayEnglish-Windows.zip)
(carpeta `download/`), extrae todo el .zip y abre `Saturday English.exe`
(si Windows lo bloquea: *Más información → Ejecutar de todas formas*; en el firewall, permite **redes privadas**).
No cierres la ventana negra durante la clase. La aplicación está en inglés.

**Empezar la clase.** Elige curso, nivel y unidad, y pulsa **Start class**. Verás el código de 4 dígitos.

**Cómo entran los alumnos.** Conectados al mismo Wi-Fi, escanean el QR (o escriben la dirección).
La primera vez el navegador avisa que la conexión no es privada: **Advanced → Proceed**
(*Configuración avanzada → Continuar*). Es normal: tu computadora crea su propio certificado y la
dirección segura (https) es necesaria para usar el micrófono. Luego escriben nombre y código.
Para voz y subtítulos conviene Chrome, Edge o Safari.

**Manos levantadas.** Aparecen a la izquierda en orden de llegada. **Give floor** les da la palabra
(su micrófono se enciende); **Take floor** se la quita.

**Voz.** Botón **Talk** o mantén pulsada la **barra espaciadora**. Mejor con audífonos; si todos los usan,
en **Class settings** puedes apagar la protección contra eco. **Open mic** deja hablar a todos.

**Salas.** Pestaña **Rooms**: crea salas, asigna alumnos, añade un role-play o lista de pronunciación,
pon un tiempo y pulsa **Open rooms**. Entra con **Join**. Con un solo alumno usa **1-to-1**.

**Subtítulos.** **Class settings → Live captions**. Necesitan internet y Chrome, Edge o Safari.
La transcripción se descarga en la pestaña **Captions**.

**Ejercicios y pronunciación.** En cada sección: **Push to students**, **Start exercise**,
**Pronunciation practice** o **Play audio for everyone**. Las respuestas llegan a **Results**;
puedes cambiar una calificación con un clic y mostrar las respuestas con **Reveal answers**.

**Pizarra.** Botón **Whiteboard** y luego **Show to students**. Escribe o dibuja; **Choose pictures / Choose a folder**
para poner imágenes (se mueven con **Move picture**). **To the board** pasa a un alumno; **Take the board back** lo regresa.
En un ejercicio, **Put on the board**: el alumno llena los huecos frente a todos y tú pulsas **✓ Check**.
La pizarra se guarda por unidad (**New board** la borra) y se descarga con **Download board**.

**Exámenes.** En la pantalla de inicio, grupo **Tests**. Revisa el tiempo y pulsa **Start exam for students**.
El audio de *Listening* lo pones tú (**Play audio for everyone**). *Writing* y *Speaking* los calificas en
**Results** (botón **+**). El total sale sobre 100 y se descarga con **Download CSV**.

**Clase en línea.** **Online class** crea un enlace temporal que funciona desde cualquier lugar (la primera
vez descarga un programa de Cloudflare). Compártelo solo con tus alumnos y usa **Class settings → Lock**
cuando ya hayan entrado.

**Al terminar.** **End class** y cierra la ventana. Los resultados quedan en la carpeta `data`.
