// =====================================================================
// Examen · Dashboard "Río para Melany"
//
// PARA QUIÉN: Melany Holzer, que viaja desde Santiago a Río de Janeiro
// a competir en Hyrox y a pasear con sus amigas.
// QUÉ DECISIÓN APOYA: qué día le conviene salir (y si conviene esperar),
// mirando a la vez la lluvia en Río y lo que le cuesta el real.
// DE DÓNDE VIENEN LOS DATOS:
//   clima  · Open-Meteo, probabilidad de lluvia por día en Río (un modelo,
//            no una medición). Entrega 16 días hacia adelante.
//   cambio · ExchangeRate-API, cuántos pesos chilenos vale un real.
// EL CRUCE: pesos por día seco = lo que gasta allá en el viaje (cambio)
// dividido por los días sin lluvia de ese viaje (clima).
//
// Parte del código base 1-api. fuentes.js se carga antes (ver index.html).
// Con usarSimulada = true: tecla 1 hace caer el clima, tecla 2 el cambio.
// =====================================================================

// -----------------------------------------
// CONFIGURACIÓN
// -----------------------------------------

let usarSimulada = false;   // true: valores inventados, sin internet

let direccionClima =
  "https://api.open-meteo.com/v1/forecast" +
  "?latitude=-22.91&longitude=-43.17" +
  "&daily=precipitation_probability_max" +
  "&timezone=America%2FSao_Paulo&forecast_days=16";
let direccionCambio = "https://open.er-api.com/v6/latest/BRL";

let minutosEntrePedidos = 60;        // Melany revisa una vez por semana
let segundosViejo = 3 * 60 * 60;     // después de 3 horas, el dato es viejo

let diasViaje = 4;             // Melany se queda 4 días (jueves a domingo)
let gastoDiarioReales = 246;   // Melany gasta unos $45.000 por día en comida y bebida: 246 reales al cambio del 28 nov ($183)
let lluviaSeco = 50;           // bajo este % de lluvia, el día cuenta como seco

// Calibración del real, en pesos. Rango MEDIDO del último año
// (dic 2025 a nov 2026): entre 163 y 195 pesos. Se deja un poco de margen.
let minimoCambio = 160;
let maximoCambio = 200;

// -----------------------------------------
// ESTADO ENTRE CUADROS
// -----------------------------------------

let fallaClima = false;
let fallaCambio = false;

// -----------------------------------------
// FUENTE 1 · CLIMA
// -----------------------------------------

// Entrega una lista con el % de lluvia de cada día, o null si no hay dato
function leerLluvia() {
  if (usarSimulada) {
    if (fallaClima) {
      return null;
    }
    let lista = [];
    for (let i = 0; i < 16; i++) {
      lista.push(round(100 * noise(i * 0.4, frameCount * 0.002)));
    }
    return lista;
  }
  let d = datosDe("clima");
  if (d === null) {
    return null;
  }
  return d.daily.precipitation_probability_max; // porcentaje, de 0 a 100
}

// El % de lluvia de un día, calibrado a 0–1
function senalLluvia(porcentaje) {
  let s = map(porcentaje, 0, 100, 0, 1);
  return constrain(s, 0, 1);
}

// -----------------------------------------
// FUENTE 2 · CAMBIO
// -----------------------------------------

// Entrega cuántos pesos chilenos vale un real, o null si no hay dato
function leerCambio() {
  if (usarSimulada) {
    if (fallaCambio) {
      return null;
    }
    return 175 + 15 * noise(frameCount * 0.002);
  }
  let d = datosDe("cambio");
  if (d === null) {
    return null;
  }
  return d.rates.CLP; // pesos chilenos por un real
}

// El valor del real, calibrado a 0–1 (0 barato, 1 caro)
function senalCambio(pesosPorReal) {
  let s = map(pesosPorReal, minimoCambio, maximoCambio, 0, 1);
  return constrain(s, 0, 1);
}

// -----------------------------------------
// ESTADO DE CADA FUENTE
// -----------------------------------------

function estadoFuente(nombre, falla) {
  if (usarSimulada) {
    return falla ? "simulada · sin datos" : "simulada";
  }
  let s = segundosSinDatos(nombre);
  if (s === Infinity) {
    return millis() < 20000 ? "esperando la primera respuesta" : "sin datos: la fuente no responde";
  }
  if (s > segundosViejo) {
    return "dato viejo: hace " + round(s / 60) + " min";
  }
  return "al día";
}

// -----------------------------------------
// EL CRUCE
// -----------------------------------------

// Cuenta los días secos de un viaje que parte el día `inicio`.
// Si a algún día le falta el pronóstico, devuelve null: no se adivina.
function diasSecos(lluvia, inicio) {
  let cuenta = 0;
  for (let i = inicio; i < inicio + diasViaje; i++) {
    if (lluvia[i] === null || lluvia[i] === undefined) {
      return null;
    }
    if (lluvia[i] < lluviaSeco) {
      cuenta++;
    }
  }
  return cuenta;
}

// Busca el día de salida con más días secos. Si no hay ninguno con
// pronóstico completo, devuelve null.
function mejorSalida(lluvia) {
  let mejor = null;
  let mejorCuenta = -1;
  for (let inicio = 0; inicio + diasViaje <= lluvia.length; inicio++) {
    let secos = diasSecos(lluvia, inicio);
    if (secos !== null && secos > mejorCuenta) {
      mejor = inicio;
      mejorCuenta = secos;
    }
  }
  return mejor;
}

// Lo que gasta Melany en Río durante el viaje, en pesos chilenos
function costoViaje(pesosPorReal) {
  return gastoDiarioReales * diasViaje * pesosPorReal;
}

// -----------------------------------------
// LA PANTALLA
// -----------------------------------------

function pesos(numero) {
  return "$" + nfc(round(numero)).replaceAll(",", ".");
}

// La fecha del día i, como 05/12. Con la fuente simulada no hay fechas.
function etiquetaDia(i) {
  if (usarSimulada) {
    return "+" + i;
  }
  let fecha = datosDe("clima").daily.time[i]; // llega como 2026-12-05
  return fecha.slice(8, 10) + "/" + fecha.slice(5, 7);
}

function dibujarRecomendacion(lluvia, cambio) {
  fill(20);
  noStroke();
  textSize(26);
  if (lluvia === null) {
    text("No puedo recomendar una salida: falta el pronóstico de Río.", 40, 70);
    return;
  }
  let mejor = mejorSalida(lluvia);
  if (mejor === null) {
    text("No puedo recomendar una salida: pronóstico incompleto.", 40, 70);
    return;
  }
  let secos = diasSecos(lluvia, mejor);
  if (secos === 0) {
    text("Ninguna salida tiene días secos. Mejor esperar.", 40, 70);
    return;
  }
  text("Mejor salida: " + etiquetaDia(mejor) + " · " + secos + " de " + diasViaje + " días secos", 40, 70);
  textSize(18);
  if (cambio === null) {
    fill(150);
    text("Costo por día seco: sin dato del real", 40, 100);
    return;
  }
  text(pesos(costoViaje(cambio) / secos) + " por día seco", 40, 100);
}

function dibujarDias(lluvia, x, y, alto) {
  textSize(12);
  if (lluvia === null) {
    fill(150);
    noStroke();
    text("clima: sin dato", x, y + alto / 2);
    return;
  }
  let mejor = mejorSalida(lluvia);
  // si ningún viaje tiene días secos, no se marca ninguno
  if (mejor !== null && diasSecos(lluvia, mejor) === 0) {
    mejor = null;
  }
  for (let i = 0; i < lluvia.length; i++) {
    let bx = x + i * 44;
    noStroke();
    if (lluvia[i] === null) {
      fill(150);
      text("s/d", bx, y + alto);
      continue;
    }
    if (lluvia[i] < lluviaSeco) {
      fill(255, 190, 60);   // día seco
    } else {
      fill(120, 150, 190);  // día con lluvia
    }
    let h = alto * senalLluvia(lluvia[i]);
    rect(bx, y + alto - h, 36, h);
    fill(20);
    text(lluvia[i] + "%", bx, y + alto - h - 6);
    text(etiquetaDia(i), bx, y + alto + 16);
    // una línea bajo los días del viaje recomendado
    if (mejor !== null && i >= mejor && i < mejor + diasViaje) {
      fill(20);
      rect(bx, y + alto + 24, 40, 4);
    }
  }
}

function dibujarCambio(cambio, x, y, ancho) {
  noStroke();
  textSize(15);
  fill(225);
  rect(x, y, ancho, 20);
  if (cambio === null) {
    fill(150);
    text("real: sin dato", x + 8, y + 15);
    return;
  }
  fill(46, 196, 230);
  rect(x, y, ancho * senalCambio(cambio), 20);
  fill(20);
  text("1 real = " + pesos(cambio) + "   ·   gasto allá en " + diasViaje + " días: " + pesos(costoViaje(cambio)), x + ancho + 12, y + 15);
  textSize(11);
  text("barato", x, y + 34);
  text("caro", x + ancho - 22, y + 34);
}

function dibujarEstados(x, y) {
  fill(90);
  noStroke();
  textSize(13);
  text("clima (pronóstico, no medición) · " + estadoFuente("clima", fallaClima), x, y);
  text("cambio · " + estadoFuente("cambio", fallaCambio), x, y + 18);
}

// -----------------------------------------
// P5
// -----------------------------------------

function setup() {
  createCanvas(800, 480);
  if (!usarSimulada) {
    cargarFuente("clima", direccionClima, minutosEntrePedidos);
    cargarFuente("cambio", direccionCambio, minutosEntrePedidos);
  }
}

function draw() {
  background(245, 243, 235);
  let lluvia = leerLluvia();
  let cambio = leerCambio();
  dibujarRecomendacion(lluvia, cambio);
  dibujarDias(lluvia, 40, 150, 160);
  dibujarCambio(cambio, 40, 370, 200);
  dibujarEstados(40, 440);
}

function keyPressed() {
  if (key === "1") {
    fallaClima = !fallaClima;
  }
  if (key === "2") {
    fallaCambio = !fallaCambio;
  }
}
