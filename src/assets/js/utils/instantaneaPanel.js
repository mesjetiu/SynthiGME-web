/**
 * Instantánea de un panel vivo como imagen (para el pupitre de la vista de
 * mueble: ui/pupitreLienzo.js).
 *
 * El navegador no tiene una API para «fotografiar» un trozo de la página, así
 * que se hace a mano: se clona el panel, se le cambian las imágenes por
 * data: URLs (una imagen SVG no puede cargar nada de fuera), se mete en un
 * <foreignObject> con la hoja de estilos de la web (también con sus fuentes e
 * imágenes en línea) y se carga como imagen SVG. El resultado es idéntico al
 * panel vivo en Chromium y en Firefox (design/mueble/prueba_instantanea.mjs),
 * y tarda unos 100–200 ms por panel.
 *
 * En Chromium la imagen «ensucia» el lienzo donde se pinta (no se puede leer
 * con getImageData, exportar ni subir a WebGL) si el SVG viene de una blob:.
 * Para solo enseñarla da igual; para una textura, `paraTextura`.
 */

const NS_XHTML = 'http://www.w3.org/1999/xhtml';
const NS_SVG = 'http://www.w3.org/2000/svg';

/** Las url(...) de una hoja de estilos que apuntan fuera (no data:), sin repetir. */
export function urlsDeCss(css) {
  const urls = new Set();
  for (const m of css.matchAll(/url\(\s*(['"]?)(?!data:)([^'")]+)\1\s*\)/g)) urls.add(m[2]);
  return [...urls];
}

/** Escapa un texto para meterlo dentro de un elemento XML (como el <style> del foreignObject). */
export function escaparXml(texto) {
  return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Documento SVG con el XHTML del panel dentro de un foreignObject.
 * @param {string} xhtml el panel serializado (XMLSerializer)
 * @param {string} css la hoja de estilos, con sus recursos ya en línea
 */
export function svgConPanel(xhtml, css, ancho, alto) {
  return `<svg xmlns="${NS_SVG}" width="${ancho}" height="${alto}">`
    + `<foreignObject x="0" y="0" width="${ancho}" height="${alto}">`
    + `<div xmlns="${NS_XHTML}"><style>${escaparXml(css)}</style>${xhtml}</div>`
    + '</foreignObject></svg>';
}

/** Alto de cada franja al dibujar la foto por partes (px de la foto). */
const FRANJA_PX = 128;
/** Lo que se dibuja de más por arriba y por abajo: en el borde mismo el suavizado sale distinto. */
const MARGEN_PX = 4;
/**
 * Deja pasar a lo que esté esperando, sobre todo a los dedos: un toque que aún no ha llegado a la
 * página no lo sabe nadie más que el navegador, y con soltar el hilo una vez no siempre entra.
 */
async function respiro() {
  const { scheduling } = globalThis.navigator || {};
  do await new Promise(r => setTimeout(r, 0)); while (scheduling?.isInputPending?.({ includeContinuous: true }));
}

/** Por debajo de esto (caracteres), repetir una imagen no cuesta nada. */
const IMAGEN_CORTA = 500;
/** El src de una <img> cuya imagen está en la hoja de estilos: nada, pero válido. */
const IMAGEN_VACIA = `data:image/svg+xml,%3Csvg xmlns='${NS_SVG}'/%3E`;

/**
 * Cada imagen, una sola vez. Un panel repite las mismas en todos sus mandos (el 3 lleva 129
 * <img> y solo 6 dibujos): con su data: en cada una, el SVG del panel 3 eran 9 MB, y pasarlo a
 * data: y volver a leerlo paraba la página más de 100 ms, a menudo con la vista ya
 * moviéndose (ESTUDIO.md, «Sexta vuelta»). Aquí la imagen pasa a una regla de la hoja de
 * estilos y cada <img> solo dice cuál es la suya.
 * @param {Element} clon con los src ya en data:
 * @returns {string} las reglas que hay que añadir a la hoja
 */
export function compartirImagenes(clon) {
  const numeros = new Map();
  for (const img of clon.querySelectorAll('img')) {
    const src = img.getAttribute('src');
    // Con comillas o barras no cabe tal cual entre las comillas de la regla: se queda como está
    if (!src?.startsWith('data:') || src.length < IMAGEN_CORTA || /["\\\n]/.test(src)) continue;
    if (!numeros.has(src)) numeros.set(src, numeros.size);
    img.setAttribute('data-foto', numeros.get(src));
    img.setAttribute('src', IMAGEN_VACIA);
  }
  return [...numeros].map(([src, n]) => `\nimg[data-foto="${n}"]{content:url("${src}")!important}`).join('');
}

/**
 * Pasa al clon el estado vivo de los controles de formulario. cloneNode copia
 * los atributos, no el valor actual: sin esto, un slider que el usuario ha
 * movido (los del panel de salida) sale en la instantánea en su valor de
 * partida, a mitad de recorrido, y el mueble enseñaría valores falsos.
 * @param {Element} original
 * @param {Element} clon su cloneNode(true)
 */
export function copiarEstadoDeControles(original, clon) {
  const sel = 'input, select, textarea';
  const de = [...original.querySelectorAll(sel)];
  const a = [...clon.querySelectorAll(sel)];
  de.forEach((o, i) => {
    const c = a[i];
    if (!c || c.tagName !== o.tagName) return;
    if (o.tagName === 'SELECT') {
      [...o.options].forEach((op, j) => {
        if (c.options[j]) c.options[j].toggleAttribute('selected', op.selected);
      });
    } else if (o.tagName === 'TEXTAREA') {
      c.textContent = o.value;
    } else if (o.type === 'checkbox' || o.type === 'radio') {
      c.toggleAttribute('checked', o.checked);
    } else {
      c.setAttribute('value', o.value);
    }
  });
}

/**
 * Crea un fotógrafo de paneles con su caché de recursos (cada imagen y la hoja
 * de estilos se piden y se pasan a data: URL una sola vez).
 * @param {Object} [opciones]
 * @param {string} [opciones.hojaUrl] la hoja de estilos de la web
 * @param {Document} [opciones.doc]
 */
export function crearFotografo({ hojaUrl = './assets/css/main.css', doc = document } = {}) {
  const dataUrls = new Map();
  /** Las imágenes blob: de cada panel en su última instantánea, para olvidar las viejas. */
  const blobsDe = new Map();
  let cssListo = null;

  const base = () => doc.baseURI || doc.location?.href;

  function aDataUrl(url) {
    const abs = new URL(url, base()).href;
    if (!dataUrls.has(abs)) {
      const promesa = fetch(abs)
        .catch(err => { throw new Error(`No se pudo pedir ${abs}: ${err.message}`); })
        .then(r => {
          if (!r.ok) throw new Error(`${r.status} ${abs}`);
          return r.blob();
        })
        .then(blobADataUrl);
      // Un fallo no se queda en la caché: la próxima instantánea lo vuelve a intentar
      promesa.catch(() => { if (dataUrls.get(abs) === promesa) dataUrls.delete(abs); });
      dataUrls.set(abs, promesa);
    }
    return dataUrls.get(abs);
  }

  function css() {
    if (!cssListo) {
      const abs = new URL(hojaUrl, base()).href;
      cssListo = fetch(abs).then(r => r.text()).then(async (texto) => {
        for (const u of urlsDeCss(texto)) {
          const data = await aDataUrl(new URL(u, abs).href);
          texto = texto.split(u).join(data);
        }
        return texto;
      });
    }
    return cssListo;
  }

  /**
   * El panel tal como se ve ahora, como mapa de bits (un canvas), a su tamaño
   * sin transformar por `escala`. Un mapa de bits y no la imagen SVG: así el
   * navegador no vuelve a interpretar el foreignObject cada vez que lo pinta.
   * @param {HTMLElement} panel
   * @param {number} [escala]
   * @param {Object} [opciones]
   * @param {(clon: HTMLElement) => void} [opciones.limpiar] retoca el clon antes
   *   de fotografiarlo (quitar lo que se pinta aparte, como el resaltado)
   * @param {boolean} [opciones.paraTextura] que el lienzo no quede «sucio» y valga
   *   de textura de WebGL: el SVG se carga de una data: y no de una blob: (Chromium
   *   ensucia el lienzo con un foreignObject de blob:). Algo más lento
   * @param {() => (Promise<void>|void)} [opciones.esperar] se llama antes de cada paso gordo:
   *   si devuelve una promesa, se sigue cuando se cumpla (la vista se está moviendo). Con él, la
   *   foto se dibuja por franjas: entera no se puede cortar, y con el dedo ya puesto la vista
   *   no se movería hasta que acabase
   * @returns {Promise<HTMLCanvasElement>}
   */
  async function fotografiar(panel, escala = 1, { limpiar, paraTextura = false, esperar = null } = {}) {
    const ancho = panel.offsetWidth;
    const alto = panel.offsetHeight;
    const clon = panel.cloneNode(true);
    copiarEstadoDeControles(panel, clon);
    limpiar?.(clon);
    const originales = [...panel.querySelectorAll('img')];
    // Fuera del mueble: sin su sitio ni su perspectiva, y pintado
    clon.removeAttribute('style');
    clon.classList.remove('en-lienzo', 'en-pausa');
    clon.style.position = 'relative';
    clon.style.margin = '0';
    if (paraTextura) {
      // Como el panel en el mueble (main.css): esquinas rectas y sin sombra. Si no, al pasar
      // de la textura a lo vivo las esquinas saltan
      clon.style.borderRadius = '0';
      clon.style.boxShadow = 'none';
    }
    const blobsVivos = new Set();
    await Promise.all([...clon.querySelectorAll('img')].map(async (img, i) => {
      const src = img.getAttribute('src');
      if (!src || src.startsWith('data:')) return;
      if (src.startsWith('blob:')) {
        // Las genera la propia web (las rejillas de las matrices, SVG) y las revoca
        // al regenerarlas: se piden tal cual y, si ya no están, se copia la
        // imagen cargada al tamaño con que se ve
        blobsVivos.add(src);
        if (!dataUrls.has(src)) {
          const promesa = fetch(src).then(r => r.blob()).then(blobADataUrl)
            .catch(() => imagenADataUrl(originales[i], doc));
          promesa.catch(() => { if (dataUrls.get(src) === promesa) dataUrls.delete(src); });
          dataUrls.set(src, promesa);
        }
        img.setAttribute('src', await dataUrls.get(src));
        return;
      }
      img.setAttribute('src', await aDataUrl(src));
    }));
    blobsDe.set(panel, blobsVivos);
    olvidarBlobsViejos();
    // Las reglas que dependen de la clase del <body> (tema, rendimiento…)
    const cuerpo = doc.createElement('div');
    cuerpo.className = doc.body.className;
    cuerpo.appendChild(clon);
    const hoja = await css() + compartirImagenes(clon);
    await esperar?.();
    const xhtml = new XMLSerializer().serializeToString(cuerpo);
    const svg = svgConPanel(xhtml, hoja, ancho, alto);
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = paraTextura ? await blobADataUrl(blob) : URL.createObjectURL(blob);
    try {
      let img;
      await esperar?.();
      try {
        img = await cargarImagen(url);
      } catch (err) {
        throw new Error(`El navegador no pudo dibujar la instantánea de ${panel.id} (${err.message})`);
      }
      await esperar?.();
      const lienzo = doc.createElement('canvas');
      lienzo.width = Math.round(ancho * escala);
      lienzo.height = Math.round(alto * escala);
      const cx = lienzo.getContext('2d');
      const { width: w, height: h } = lienzo;
      if (!esperar) {
        cx.drawImage(img, 0, 0, w, h);
        return lienzo;
      }
      const tira = doc.createElement('canvas');
      tira.width = w;
      tira.height = FRANJA_PX + 2 * MARGEN_PX;
      const ct = tira.getContext('2d');
      // La primera vez que se dibuja, el navegador la maqueta entera: aparte, en un solo píxel
      ct.drawImage(img, 0, 0, 1, 1);
      for (let y = 0; y < h; y += FRANJA_PX) {
        await respiro();
        await esperar();
        ct.clearRect(0, 0, w, tira.height);
        ct.drawImage(img, 0, MARGEN_PX - y, w, h);
        cx.drawImage(tira, 0, MARGEN_PX, w, FRANJA_PX, 0, y, w, FRANJA_PX);
      }
      tira.width = 0;
      // Subirla a la tarjeta, que es lo que sigue, también para
      await esperar();
      return lienzo;
    } finally {
      if (!paraTextura) URL.revokeObjectURL(url);
    }
  }

  /** Las blob: que ya no usa ningún panel se han regenerado con otra URL: fuera de la caché. */
  function olvidarBlobsViejos() {
    const enUso = new Set([...blobsDe.values()].flatMap(s => [...s]));
    for (const k of [...dataUrls.keys()]) {
      if (k.startsWith('blob:') && !enUso.has(k)) dataUrls.delete(k);
    }
  }

  return { fotografiar, css };
}

function blobADataUrl(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(blob);
  });
}

/**
 * Carga una imagen con load/error y no con img.decode(), que Firefox aborta a
 * veces con las SVG grandes («The operation was aborted»).
 */
function cargarImagen(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('no se pudo cargar la imagen SVG'));
    img.src = url;
  });
}

/** Una imagen de la página, como data: URL (PNG); si aún carga, se espera. */
async function imagenADataUrl(img, doc) {
  if (!img) throw new Error('Falta la imagen original');
  if (!img.complete || !img.naturalWidth) {
    await new Promise((resolve, reject) => {
      img.addEventListener('load', resolve, { once: true });
      img.addEventListener('error', () => reject(new Error(`Imagen sin cargar: ${img.src}`)), { once: true });
    });
  }
  // Un SVG sin medidas tiene un tamaño natural que no es el suyo: el que ocupa, al doble
  const ancho = Math.max(img.naturalWidth, (img.offsetWidth || 0) * 2);
  const alto = Math.round(ancho * ((img.offsetHeight || img.naturalHeight) / (img.offsetWidth || img.naturalWidth)));
  const c = doc.createElement('canvas');
  c.width = ancho;
  c.height = alto;
  c.getContext('2d').drawImage(img, 0, 0, ancho, alto);
  return c.toDataURL('image/png');
}
