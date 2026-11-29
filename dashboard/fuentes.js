// =====================================================================
// fuentes.js · Examen · pieza entregada
//
// Es la misma idea de datos.js de la Unidad 3, para VARIAS fuentes a la
// vez. Cada fuente lleva un nombre que eliges tú. No necesitas leer ni
// modificar este archivo: se carga con una línea en index.html, ANTES de
// sketch.js. Entrega tres funciones para fuentes que se consultan cada cierto
// tiempo y, más abajo, tres para flujos de eventos en tiempo real.
//
//   cargarFuente(nombre, direccion, minutos)
//       Pide los datos a una dirección de internet o a un archivo .json
//       del proyecto. Los pide al comienzo y después cada `minutos`.
//       Con minutos = 0 los pide una sola vez.
//       Ejemplo: cargarFuente("aire", "https://air-quality-api...", 10);
//
//   datosDe(nombre)
//       La última respuesta buena que llegó de esa fuente, como objeto
//       de JavaScript. Vale null mientras no ha llegado ninguna.
//       Si después la fuente falla, sigue entregando la última buena:
//       para saber si es vieja, usa segundosSinDatos().
//
//   segundosSinDatos(nombre)
//       Cuántos segundos han pasado desde la última respuesta buena de
//       esa fuente. Si nunca llegó ninguna, devuelve Infinity (infinito).
//
// Si una dirección se demora más de 20 segundos en responder, la pieza
// deja de esperarla y lo cuenta como una falla. Las fallas se avisan en
// la consola, con el nombre de la fuente.
//
// ---------------------------------------------------------------------
// FLUJOS DE EVENTOS EN TIEMPO REAL
//
// Algunas fuentes no esperan a que les pidas datos: mandan un evento
// cada vez que algo pasa (una edición en Wikipedia, una transacción, una
// publicación). Para esas fuentes:
//
//   conectarFlujo(nombre, direccion, mensajeInicial)
//       Se conecta y empieza a guardar los eventos que llegan.
//       Si la dirección empieza con wss:// es un WebSocket; si empieza
//       con https:// es un flujo de eventos del servidor (EventSource).
//       mensajeInicial es opcional: algunos WebSocket piden que les
//       digas a qué te suscribes. Si se corta, se reconecta solo.
//
//   eventosDe(nombre)
//       Un arreglo con los últimos eventos (hasta 1000), del más antiguo
//       al más nuevo. Cada evento tiene .datos (lo que mandó la fuente)
//       y .momento (cuándo llegó, en milisegundos, como millis()).
//
//   cuantosEventos(nombre, segundos)
//       Cuántos eventos llegaron en los últimos `segundos`.
//
// Con un flujo, datosDe(nombre) entrega el último evento y
// segundosSinDatos(nombre) cuenta desde el último evento que llegó.
// ---------------------------------------------------------------------
//
// Por qué va aparte: pedir datos por internet obliga a esperar una
// respuesta que llega "más tarde", y eso usa herramientas de JavaScript
// que no son parte de este curso. Aquí quedan escondidas.
// =====================================================================

let _fuentes = {};

function cargarFuente(nombre, direccion, minutos) {
  _fuentes[nombre] = { datos: null, momento: null, direccion: direccion };
  _pedirFuente(nombre);
  if (minutos > 0) {
    setInterval(function () {
      _pedirFuente(nombre);
    }, minutos * 60 * 1000);
  }
}

function datosDe(nombre) {
  if (_fuentes[nombre] === undefined) {
    console.warn("fuentes.js: no hay ninguna fuente llamada \"" + nombre + "\". Revisa cargarFuente().");
    return null;
  }
  return _fuentes[nombre].datos;
}

function segundosSinDatos(nombre) {
  let fuente = _fuentes[nombre];
  if (fuente === undefined || fuente.momento === null) {
    return Infinity;
  }
  return (Date.now() - fuente.momento) / 1000;
}

function conectarFlujo(nombre, direccion, mensajeInicial) {
  _fuentes[nombre] = { datos: null, momento: null, direccion: direccion, eventos: [], mensaje: mensajeInicial };
  _abrirFlujo(nombre);
}

function eventosDe(nombre) {
  let fuente = _fuentes[nombre];
  if (fuente === undefined || fuente.eventos === undefined) {
    console.warn("fuentes.js: no hay ningún flujo llamado \"" + nombre + "\". Revisa conectarFlujo().");
    return [];
  }
  return fuente.eventos;
}

function cuantosEventos(nombre, segundos) {
  let eventos = eventosDe(nombre);
  let desde = Date.now() - segundos * 1000;
  let cuenta = 0;
  for (let i = eventos.length - 1; i >= 0; i--) {
    if (eventos[i]._llegada < desde) {
      break;
    }
    cuenta++;
  }
  return cuenta;
}

function _abrirFlujo(nombre) {
  let fuente = _fuentes[nombre];
  let alRecibir = function (texto) {
    let datos;
    try {
      datos = JSON.parse(texto);
    } catch (e) {
      datos = texto;
    }
    fuente.datos = datos;
    fuente.momento = Date.now();
    fuente.eventos.push({ datos: datos, momento: typeof millis === "function" ? millis() : 0, _llegada: Date.now() });
    if (fuente.eventos.length > 1000) {
      fuente.eventos.shift();
    }
  };
  let reconectar = function (motivo) {
    console.warn("fuentes.js: se cortó el flujo \"" + nombre + "\" (" + motivo + "). Reconectando en 5 segundos.");
    setTimeout(function () {
      _abrirFlujo(nombre);
    }, 5000);
  };

  if (fuente.direccion.indexOf("wss://") === 0 || fuente.direccion.indexOf("ws://") === 0) {
    let conexion = new WebSocket(fuente.direccion);
    conexion.onopen = function () {
      if (fuente.mensaje !== undefined) {
        conexion.send(typeof fuente.mensaje === "string" ? fuente.mensaje : JSON.stringify(fuente.mensaje));
      }
    };
    conexion.onmessage = function (m) {
      alRecibir(m.data);
    };
    conexion.onclose = function () {
      reconectar("conexión cerrada");
    };
  } else {
    let conexion = new EventSource(fuente.direccion);
    conexion.onmessage = function (m) {
      alRecibir(m.data);
    };
    conexion.onerror = function () {
      conexion.close();
      reconectar("error en el flujo");
    };
  }
}

function _pedirFuente(nombre) {
  let fuente = _fuentes[nombre];
  let control = new AbortController();
  let espera = setTimeout(function () {
    control.abort();
  }, 20000);

  fetch(fuente.direccion, { signal: control.signal })
    .then(function (respuesta) {
      if (!respuesta.ok) {
        throw new Error("respuesta " + respuesta.status);
      }
      return respuesta.json();
    })
    .then(function (json) {
      fuente.datos = json;
      fuente.momento = Date.now();
    })
    .catch(function (error) {
      let motivo = error.name === "AbortError" ? "no respondió en 20 segundos" : error.message;
      console.warn("fuentes.js: no llegaron datos de \"" + nombre + "\" (" + motivo + ")");
    })
    .finally(function () {
      clearTimeout(espera);
    });
}
