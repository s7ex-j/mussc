<a href="https://s7ex-j.github.io/mussc/"><img src="img/web/vista.png" alt="Mussc: sube la canción y ponte a ensayar"></a>

# Mussc

App para ensayar en grupo. Subes el audio de una canción y te da la letra con sus acordes, los compases y la partitura de cada instrumento. Cada músico la ve en el suyo y todos avanzan juntos.

**[Ver la página](https://s7ex-j.github.io/mussc/)** · **[Descargar para Android](https://github.com/s7ex-j/mussc/releases/latest/download/mussc.apk)** · **[Abrir en el navegador](https://s7ex-j.github.io/mussc/app.html)**

Es gratis y no pide cuenta.

## Así se ve

| Atril: la letra grande y cómo se toca | Práctica por compases |
| --- | --- |
| <img src="img/web/atril.webp" alt="Letra con acordes encima y la postura del acorde al lado"> | <img src="img/web/practica.webp" alt="Compases con sus acordes y la letra debajo"> |
| **Partitura con tablatura** | **Melodía para quena** |
| <img src="img/web/partitura-guitarra.webp" alt="Partitura de guitarra con tablatura y cursor"> | <img src="img/web/melodia-quena.webp" alt="Agujeros de la quena que se tapan en cada nota"> |
| **Armonía: notas, tensión y círculo de quintas** | **Calentamiento con la afinación en vivo** |
| <img src="img/web/armonia.webp" alt="Notas de cada instrumento en colores y mapa de acordes"> | <img src="img/web/voz.webp" alt="Ejercicio de arpegio con la voz dibujada sobre las notas"> |

| **Guía para cantar: por dónde sube y baja la melodía** |
| --- |
| <img src="img/web/canto.webp" width="640" alt="Camino de la melodía con sus sílabas, la nota de ahora y hacia dónde va la siguiente"> |
| **Volumen de cada instrumento** | **Grupo y agenda** |
| <img src="img/web/mezclador.webp" alt="Mezclador con una pista por instrumento"> | <img src="img/web/inicio.webp" alt="Próximo ensayo, repertorio e integrantes"> |

Las capturas muestran una canción de ejemplo.

## Cómo se usa

1. **Sube la canción.** Elige un audio o compártelo con la app desde otra.
2. **Deja que la escuche.** Saca tono, pulso, compases, acordes y letra. Corrige lo que haga falta.
3. **Invita a tu grupo.** En **Inicio → Invitar** está el enlace. Basta con que una persona analice: a los demás les llega la hoja lista.

## Qué hace

**Para ensayar**
- Atril horizontal con la letra, el acorde que suena, el que sigue, el pulso y el compás.
- Letra gigante: una estrofa por pantalla, del mayor tamaño que quepa, que cambia sola con la música.
- Introducciones y solos por compases: dos acordes en un compás, una raya por pulso y `×3` cuando la frase se repite.
- Lo que se canta igual se escribe una vez: `// frase //` si va dos veces, y `×2` abajo a la derecha si vuelve toda la estrofa.
- Todo eso también se puede escribir a mano: `| Em / Bm / | % | x3`. **Ajustes → Cómo leer la hoja** explica cada signo.
- Ensayo en vivo: uno guía y los demás siguen la misma línea en su equipo.
- Cambio de tono en los acordes y en el audio, y sugerencia del capo más fácil.
- Repertorio y agenda de ensayos.

**Para practicar**
- Con la grabación o con metrónomo, más lento, repitiendo compases o esperando a que toques (micrófono o teclado MIDI).
- Batería, bajo, guitarra, piano, voz y el resto por separado, cada uno con su volumen.
- Guitarra, charango, bajo, piano, voz, quena, zampoña, saxo, trompeta y flauta.

**Para cantar**
- Registro medido con el micrófono y cuánto conviene subir o bajar cada canción.
- Rutinas guiadas de 5, 10 y 20 minutos, y una para enfriar. Suben solo hasta donde llega tu voz.
- 19 ejercicios sueltos de aire, registro, dicción, agilidad y afinación, más la frase más alta de tu canción.
- Tu voz dibujada sobre las notas, con el porcentaje afinado al terminar.
- **Practicar → Cantar:** el camino de la melodía con sus sílabas, cuánto subir o bajar en cada nota y dónde tomar aire. Con el micrófono (y audífonos) te dice si vas alto o bajo, y califica cada frase.

**Para entender la canción**
- Cada nota en su altura y con su color, llena si es del acorde y hueca si va de paso.
- Los acordes con su grado y su función: reposo, movimiento o tensión.
- El recorrido de la canción en el círculo de quintas y qué notas comparte cada cambio.

**Para leer**
- Partitura de cada instrumento: tablatura para cuerdas, dos manos para piano, tubos para zampoña y melodía con letra.
- Dos niveles: simple, o detallada con semicorcheas y la guitarra a dos voces.
- Guía de voz con el rasgueo, y partitura de toda la banda.
- Descarga en PDF tamaño A4 o en MusicXML. También lee MusicXML, MIDI y hojas de Word con acordes.

## Dónde funciona

| | App de Android | Computadora | iPhone |
| --- | --- | --- | --- |
| Hojas, tono y ensayo en vivo | Sí | Sí | Sí |
| Sacar acordes y compases | Sí | Sí | Sí |
| Sacar la letra y separar instrumentos | Sí | Sí | La recibe de otro |
| Recibir audios con «Compartir» | Sí | No | No |
| Descargar la partitura en PDF | Sí | Sí | Sí |

La app pide Android 8 o superior. Para sacar la letra descarga unos 700 MB una sola vez, y conviene un teléfono con 4 GB de memoria o más. Separar instrumentos descarga 59 MB.

## Cómo está hecho

HTML, CSS y JavaScript sin paso de compilación, más una app Android que analiza con código nativo. No hay servidor ni base de datos.

```mermaid
flowchart LR
  A[Audio] --> B[Separar voz e instrumentos]
  B --> C[Pulso y compases]
  B --> D[Acordes]
  B --> E[Letra con tiempos]
  B --> F[Notas de cada instrumento]
  C & D & E & F --> G[Hoja y partitura]
  G --> H[Grupo, de equipo a equipo]
```

| Archivo | Contenido |
| --- | --- |
| `index.html`, `app.html` | Página de presentación y la app |
| `js/pagina.js`, `web/guitarra.js` | La página y su guitarra 3D, que se empaqueta en `vendor/guitarra.js` |
| `js/motor.js` | Pulso, croma, acordes por Viterbi, melodía (YIN) y cambio de tono por WSOLA |
| `js/musica.js` | Teoría: tonos, capo, digitaciones, lectura y escritura de hojas |
| `js/oido.js`, `js/letra.js` | Modelos en el navegador: compases, separación, notas y transcripción |
| `js/arma.js` | Corta versos, compara repeticiones y arma la hoja |
| `js/pistas.js`, `js/arreglo.js` | Pistas, mezclador y arreglo para cada instrumento |
| `js/partitura.js`, `js/pdf.js`, `js/practica.js` | MusicXML, MIDI, PDF vectorial y práctica |
| `js/armonia.js`, `js/lienzo.js` | Grados, funciones, repeticiones y el dibujo de la armonía |
| `js/voz.js`, `js/canto.js` | Rutinas de voz, afinación con el micrófono y guía para cantar |
| `js/datos.js` | Guardado en el equipo, registros firmados y conexión del grupo |
| `js/nube.js`, `nube/` | Motor opcional y experimental en tu propia cuenta de Modal ([guía](nube/README.md)) |
| `android/` | App Android; el análisis nativo está en `Oido.java` |

### Tus canciones y tu grupo

El audio se analiza y se guarda en tu equipo. Solo sale si activas el motor en la nube, y va a tu propia cuenta.

Cada integrante guarda una copia del grupo, y los equipos se conectan directo por WebRTC. Cada cambio va firmado: el enlace de músico permite ver y el de administrador, además, editar.

- Hace falta internet para que los equipos se encuentren.
- Los cambios llegan cuando dos equipos coinciden con la app abierta.
- Si se pierden todas las copias o el enlace de administrador, no hay de dónde recuperarlos.

### Probarlo

```sh
python3 -m http.server 8000
node --test 'pruebas/*.test.js'
```

El flujo **Teléfono** de Actions instala el APK en un Android emulado y ensaya con dos navegadores más, sobre la página publicada.

## Límites

- Lo que saca es un buen borrador. Acierta más con grabaciones claras y menos con mucha percusión o voces encima.
- Quena, zampoña, charango y violín salen juntos en «Otros».
- La partitura no lleva matices ni articulaciones: no se inventan los que no se pueden medir.
- La afinación se mide mejor con audífonos. Con parlante, la guía se calla mientras cantas.
- La batería se oye por separado, pero no se escribe.

## Autor y derechos

Creado por [Jharol Vilca Ramos](https://github.com/s7ex-j).

Copyright © 2026 Jharol Vilca Ramos. **Todos los derechos reservados.** El código está a la vista, pero no es de código abierto: no se puede copiar, modificar, distribuir ni vender sin permiso escrito. La app sí se puede usar gratis para ensayar. Lee las condiciones en [LICENSE](LICENSE).

Usa modelos y bibliotecas de otras personas, como HTDemucs, Basic Pitch, Spleeter, Beat This!, Parakeet, ONNX Runtime, Trystero y OpenSheetMusicDisplay. Sus autores y licencias están en [TERCEROS.md](TERCEROS.md).
