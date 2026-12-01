// ==========================================================
// EL LABURADOR — Punto de entrada
// Juego educativo de gestión de un kiosco de barrio
//
// Este archivo solo arranca el juego y coordina el bucle.
// Toda la lógica está repartida en los demás archivos:
//   estado.js    → los datos del juego
//   audio.js     → sonidos y música
//   camara.js    → primera persona y movimiento
//   escena.js    → dibujado 3D
//   interfaz.js  → HUD y panel de gestión
//   ventas.js    → clientes y cálculo de vuelto
//   eventos.js   → eventos diarios y ciclo de días
//   caminos.js   → los tres caminos y los finales
//   chatbot.js   → la Tía Marta (consultas con Gemini)
//   guardado.js  → guardar y cargar en Firestore
//   firebase.js  → configuración de Firebase (módulo)
// ==========================================================

// p5.js ejecuta preload() ANTES de setup(), para cargar assets
function preload() {
  precargarAudio();
}

// p5.js ejecuta setup() UNA vez, al cargar la página
function setup() {
  configurarMouseInvertido();
  const { w, h } = obtenerDimensiones();

  setAttributes('antialias', true);          // bordes suaves, no dentados
  pixelDensity(Math.min(2, window.devicePixelRatio || 1)); // nitidez en pantallas retina

  const cnv = createCanvas(w, h, WEBGL);
  cnv.parent('canvasWrapper');

  angleMode(DEGREES);      // trabajar en grados, no en radianes
  ajustarPerspectivaJugador(w, h);

  generarColoresClutter(); // colores fijos de la mercadería
  generarTexturas();       // texturas procedurales (madera, pared, piso)
  cargarModelos3D();       // Modelos y texturas de Blender
  actualizarHUD();

  audioListoInicializar(); // deja música y sonidos de pasos configurados

  inicializarControlesTactiles(); // joystick + mirar con el dedo, si es celular

  // Algunos navegadores móviles no disparan 'resize' cuando aparece
  // o desaparece la barra de direcciones; visualViewport sí lo nota.
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', windowResized);
  }
}

// p5.js ejecuta draw() ~60 veces por segundo.
// Todo lo que se ve se redibuja en cada pasada.
//
// IMPORTANTE: si draw() tira un error, p5 deja de llamarlo y el juego
// queda congelado para siempre (eso pasaba al arrancar, cuando un
// modelo 3D llegaba antes que otro). Por eso el cuadro va dentro de
// un try/catch: si algo falla, se pierde ESE cuadro y nada más.
let erroresDeDibujo = 0;

// ---- Tiempo del juego ----
// Todo lo que se mueve (el jugador, la gente de la vereda, el tubo
// que parpadea) avanzaba un poquito EN CADA CUADRO, pensando en 60
// cuadros por segundo. En una compu que dibuja 30, todo iba a la
// mitad de velocidad. Ahora se mira cuánto tiempo pasó de verdad
// (deltaTime, en milisegundos) y se avanza lo que corresponde:
//   pasoTiempo  → cuántos "cuadros de 60 FPS" duró este (1 = normal)
//   tiempoJuego → la suma de todos los pasos (reemplaza a frameCount)
let pasoTiempo = 1;
let tiempoJuego = 0;

function avanzarTiempoJuego() {
  // Tope de 3: si la pestaña estuvo trabada un rato, que nadie dé
  // un salto enorme (ni el jugador atraviese una pared).
  pasoTiempo = Math.min(deltaTime / (1000 / 60), 3);
  tiempoJuego += pasoTiempo;
}

// ---- Calidad automática ----
// En pantallas con escala (125 %, 150 %, retina) el juego dibuja más
// píxeles de los que se ven, para que quede más nítido. La placa de
// video de muchas notebooks no lo banca. Si un rato después de
// arrancar el juego va a menos de FPS_MINIMO cuadros por segundo, se
// baja a 1 píxel dibujado por píxel de pantalla. Se decide una sola
// vez y solo para abajo, así la imagen no salta de un lado al otro.
const FPS_MINIMO = 40;
const MEDICION_FPS = { esperarMs: 2000, medirMs: 3000, cuadros: 0, ms: 0 };
let calidadDecidida = false;

function ajustarCalidadSegunFPS() {
  if (calidadDecidida || !juegoIniciado) return;
  if (pixelDensity() <= 1) { calidadDecidida = true; return; } // ya está al mínimo
  if (document.hidden) return;   // pestaña oculta: el navegador frena todo

  // Los primeros 2 segundos no cuentan (carga música, arma sombreadores)
  if (MEDICION_FPS.esperarMs > 0) {
    MEDICION_FPS.esperarMs -= deltaTime;
    return;
  }

  MEDICION_FPS.cuadros++;
  MEDICION_FPS.ms += deltaTime;
  if (MEDICION_FPS.ms < MEDICION_FPS.medirMs) return;

  calidadDecidida = true;
  const fps = MEDICION_FPS.cuadros * 1000 / MEDICION_FPS.ms;
  if (fps < FPS_MINIMO) {
    pixelDensity(1);
    // pixelDensity() rearma el lienzo y p5 vuelve a la perspectiva de
    // fábrica: hay que poner otra vez la del jugador (plano cercano).
    ajustarPerspectivaJugador(width, height);
    console.info(`El juego iba a ${fps.toFixed(0)} FPS: se bajó la resolución para que ande más fluido.`);
  }
}

function draw() {
  // Cuántos push() hay abiertos al empezar el cuadro. Si un error corta
  // el cuadro a la mitad, quedan push() sin su pop(): se cierran en el
  // catch para que no se acumulen cuadro tras cuadro.
  const pushAbiertos = p5.instance._styles.length;

  try {
    avanzarTiempoJuego();
    ajustarCalidadSegunFPS();
    background(10, 9, 8);

    actualizarMouseFijado();
    aplicarIluminacion();
    aplicarCamaraPrimeraPersona();

    dibujarEscena();

    actualizarPromptInteraccion();
    actualizarPromptPuerta();
    actualizarControlesTactiles();
    actualizarBotonCelular();
  } catch (error) {
    while (p5.instance._styles.length > pushAbiertos) pop();

    // Se avisa una sola vez, para no llenar la consola 60 veces por segundo
    erroresDeDibujo++;
    if (erroresDeDibujo === 1) {
      console.error('Falló un cuadro del dibujo (el juego sigue andando):', error);
    }
  }
}

// Se ejecuta cuando cambia el tamaño de la ventana
function windowResized() {
  const { w, h } = obtenerDimensiones();
  resizeCanvas(w, h);
  ajustarPerspectivaJugador(w, h);
}