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
  de.forEach((o, i) => copiarControl(o, a[i]));
}

function copiarControl(o, c) {
  if (!/^(INPUT|SELECT|TEXTAREA)$/.test(o.tagName) || c?.tagName !== o.tagName) return;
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
}

/**
 * Pasa a la copia lo dibujado en los lienzos del panel (el tubo del osciloscopio): cloneNode se
 * trae el <canvas> en blanco, y el mueble enseñaría el aparato sin traza. Va como imagen, con la
 * misma clase y el mismo sitio.
 *
 * La clase y el estilo son los de la copia, que ya viene retocada (`limpiar`), y no los del lienzo:
 * el tubo que se pinta aparte (ui/capasVivas.js) llega escondido, y con el estilo del lienzo volvía
 * a salir en la foto, con la traza de ese momento debajo de la viva. Lo escondido ni se copia:
 * pasar el lienzo a PNG es lo más caro de la foto del panel 2.
 * @param {Iterable<[Element, Element]>} pares cada pieza de la copia y la suya del panel
 */
export function copiarLienzos(pares) {
  for (const [copia, lienzo] of pares) {
    if (lienzo.tagName !== 'CANVAS' || copia.tagName !== 'CANVAS') continue;
    if (copia.style.visibility === 'hidden') continue;
    const img = lienzo.ownerDocument.createElement('img');
    img.className = copia.className;
    img.style.cssText = copia.style.cssText;
    img.setAttribute('src', lienzo.toDataURL());
    copia.replaceWith(img);
  }
}

/** Lo que una sombra o un borde se sale de su caja, de sobra (px del panel). */
const HOLGURA_PX = 24;
/** Lo que en un SVG agrupa, y lo que no se pinta si nadie lo pide (máscaras, degradados, letras). */
const SVG_GRUPOS = new Set(['svg', 'g', 'a', 'switch']);
const SVG_APARTE = new Set(['defs', 'mask', 'clipPath', 'symbol', 'linearGradient', 'radialGradient', 'filter', 'pattern', 'marker', 'title', 'desc', 'metadata']);

/**
 * Una copia del panel con solo lo que cae en un rectángulo. Del HTML, lo demás se queda como una
 * caja vacía de su tamaño: hace falta para que lo que queda no se mueva de sitio, pero no lleva
 * nada dentro que leer, maquetar ni pintar. Del fondo, que es un SVG, se quita sin más.
 * @param {HTMLElement} panel
 * @param {{x: number, y: number, ancho: number, alto: number}} trozo px del panel
 * @returns {{clon: HTMLElement, pares: Map<Element, Element>}} la copia, y de quién es cada pieza suya
 */
export function clonarTrozo(panel, trozo) {
  const ventana = panel.ownerDocument.defaultView;
  const de = panel.getBoundingClientRect();
  const k = de.width / panel.offsetWidth || 1;
  const x0 = de.left + (trozo.x - HOLGURA_PX) * k;
  const y0 = de.top + (trozo.y - HOLGURA_PX) * k;
  const x1 = de.left + (trozo.x + trozo.ancho + HOLGURA_PX) * k;
  const y1 = de.top + (trozo.y + trozo.alto + HOLGURA_PX) * k;
  const esSvg = (el) => el.namespaceURI === NS_SVG;
  const pares = new Map();
  /** Los que caen dentro, ellos o algo suyo: lo de dentro puede salirse de su caja. */
  const caen = new Set();
  const mirar = (el) => {
    if (esSvg(el) && SVG_APARTE.has(el.localName)) return false;
    const c = el.getBoundingClientRect();
    let cae = c.right > x0 && c.left < x1 && c.bottom > y0 && c.top < y1 && (c.width > 0 || c.height > 0);
    // De un SVG, si el grupo no toca, nada suyo toca
    if (!esSvg(el) || (cae && SVG_GRUPOS.has(el.localName))) for (const h of el.children) if (mirar(h)) cae = true;
    if (cae) caen.add(el);
    return cae;
  };
  mirar(panel);

  const entero = (el) => {
    const c = el.cloneNode(true);
    pares.set(c, el);
    const suyos = el.querySelectorAll('*');
    c.querySelectorAll('*').forEach((s, i) => pares.set(s, suyos[i]));
    return c;
  };
  const vacio = (el) => {
    const { display, width, height } = ventana.getComputedStyle(el);
    // En una línea de texto manda lo que lleva dentro: entero
    if (display.startsWith('inline') && !esSvg(el)) return entero(el);
    const c = el.cloneNode(false);
    c.removeAttribute('src');
    if (display !== 'none') c.style.cssText += `;width:${width}!important;height:${height}!important;flex:none!important;visibility:hidden!important`;
    return c;
  };
  const deSvg = (el) => {
    if (!SVG_GRUPOS.has(el.localName)) return entero(el);
    const c = el.cloneNode(false);
    pares.set(c, el);
    for (const h of el.children) if (caen.has(h)) c.appendChild(deSvg(h));
    return c;
  };
  const copiar = (el) => {
    if (esSvg(el)) return conLoQuePide(el, deSvg(el));
    const c = el.cloneNode(false);
    pares.set(c, el);
    for (const h of el.childNodes) {
      if (h.nodeType === 3) c.appendChild(h.cloneNode());
      else if (h.nodeType === 1) c.appendChild(caen.has(h) ? copiar(h) : vacio(h));
    }
    return c;
  };
  return { clon: copiar(panel), pares };
}

/** A un SVG podado se le vuelve a poner lo que lo que queda necesita: sus estilos y las piezas que cita. */
function conLoQuePide(svg, clon) {
  const doc = svg.ownerDocument;
  const reglas = [...svg.querySelectorAll('style')]
    .flatMap(e => (e.sheet ? prepararReglas(e.sheet.cssRules) : [{ css: e.textContent, piden: [[]] }]));
  const estilo = doc.createElementNS(NS_SVG, 'style');
  const defs = doc.createElementNS(NS_SVG, 'defs');
  clon.prepend(estilo, defs);
  const puestas = new Set();
  // Una pieza trae sus clases, y una clase puede citar otra pieza: hasta que nada pida nada nuevo
  for (let faltan = true; faltan;) {
    faltan = false;
    estilo.textContent = reglasQueTocan(reglas, clon);
    for (const [, a, b] of clon.outerHTML.matchAll(/url\((?:&quot;|["'])?#([^"')&]+)|href="#([^"]+)"/g)) {
      const id = a || b;
      if (puestas.has(id)) continue;
      puestas.add(id);
      const pieza = svg.querySelector(`[id="${id}"]`) || doc.getElementById(id);
      if (!pieza) continue;
      defs.appendChild(pieza.cloneNode(true));
      faltan = true;
    }
  }
  return clon;
}

/**
 * Una hoja de estilos, lista para escoger de ella: de cada regla, qué clases e identificadores
 * tiene que haber para que toque a algo. Se lee una vez; escoger es luego mirar listas.
 * @param {CSSRuleList} reglas
 */
export function prepararReglas(reglas) {
  return [...reglas].map((r) => {
    const css = r.cssText;
    if (r.selectorText !== undefined) return { css, piden: r.selectorText.includes(':root') ? [[]] : loQuePide(r.selectorText) };
    if (r.media) return { media: r.media.mediaText, dentro: prepararReglas(r.cssRules) };
    if (/^@font-face/.test(css)) return { css, letra: css.match(/font-family:\s*["']?([^"';}]+)/)[1] };
    if (/^@(-webkit-)?keyframes/.test(css)) return { css, anima: r.name };
    return { css, piden: [[]] };
  });
}

/** Por cada selector de la lista, las clases e identificadores que pide (lo de :not() y demás, no). */
function loQuePide(selector) {
  let s = selector;
  for (let antes; antes !== s;) { antes = s; s = s.replace(/\([^()]*\)/g, ''); }
  return s.split(',').map(uno => uno.replace(/\[[^\]]*\]/g, '').match(/[.#][\w-]+/g) || []);
}

/**
 * De la hoja, solo las reglas que pueden tocar a algo de lo que se fotografía: leerla entera
 * cuesta más que todo lo demás de una foto pequeña. Ante la duda, va.
 * @param {ReturnType<typeof prepararReglas>} reglas
 * @param {Element} raiz lo que se fotografía, con lo que lo envuelve
 * @returns {string}
 */
export function reglasQueTocan(reglas, raiz) {
  const hay = new Set();
  for (const el of [raiz, ...raiz.querySelectorAll('*')]) {
    for (const c of el.classList) hay.add(`.${c}`);
    if (el.id) hay.add(`#${el.id}`);
  }
  const escoger = (lista) => {
    let css = '';
    for (const r of lista) {
      if (r.dentro) {
        const dentro = escoger(r.dentro);
        if (dentro) css += `@media ${r.media}{${dentro}}`;
      } else if (r.piden?.some(p => p.every(x => hay.has(x)))) css += r.css;
    }
    return css;
  };
  let css = escoger(reglas);
  // Las animaciones y las letras, si alguien las usa. El SVG del fondo trae sus estilos dentro
  const usan = css + [...raiz.querySelectorAll('style')].map(e => e.textContent).join('');
  const hayTexto = !!raiz.querySelector('text, input, select, textarea') || /\S/.test(textoDe(raiz));
  for (const r of reglas) {
    if (r.anima && usan.includes(r.anima)) css += r.css;
    if (r.letra && hayTexto && usan.includes(r.letra)) css += r.css;
  }
  return css;
}

/** El texto que se lee, sin el de los <style>. */
function textoDe(raiz) {
  let t = '';
  for (const el of [raiz, ...raiz.querySelectorAll('*')]) {
    if (el.localName !== 'style') for (const n of el.childNodes) if (n.nodeType === 3) t += n.data;
  }
  return t;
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
   * La copia de un panel, lista para ir en un SVG: con sus imágenes dentro y lo que lo envuelve.
   * @param {(img: Element) => Element} original de quién es copia cada <img>
   * @param {boolean} [entero] si lleva todas las imágenes del panel (las que no estén ya no se usan)
   */
  async function vestir(panel, clon, original, paraTextura, entero = true) {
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
    await Promise.all([...clon.querySelectorAll('img')].map(async (img) => {
      const src = img.getAttribute('src');
      if (!src || src.startsWith('data:')) return;
      if (src.startsWith('blob:')) {
        // Las genera la propia web (las rejillas de las matrices, SVG) y las revoca
        // al regenerarlas: se piden tal cual y, si ya no están, se copia la
        // imagen cargada al tamaño con que se ve
        blobsVivos.add(src);
        if (!dataUrls.has(src)) {
          const promesa = fetch(src).then(r => r.blob()).then(blobADataUrl)
            .catch(() => imagenADataUrl(original(img), doc));
          promesa.catch(() => { if (dataUrls.get(src) === promesa) dataUrls.delete(src); });
          dataUrls.set(src, promesa);
        }
        img.setAttribute('src', await dataUrls.get(src));
        return;
      }
      img.setAttribute('src', await aDataUrl(src));
    }));
    if (entero) {
      blobsDe.set(panel, blobsVivos);
      olvidarBlobsViejos();
    }
    // Las reglas que dependen de la clase del <body> (tema, rendimiento…)
    const cuerpo = doc.createElement('div');
    cuerpo.className = doc.body.className;
    cuerpo.appendChild(clon);
    return cuerpo;
  }

  /** La hoja, ya leída, para escoger de ella. */
  let reglas = null;
  function prepararTrozos() {
    reglas ??= css().then((texto) => {
      const hoja = new doc.defaultView.CSSStyleSheet();
      hoja.replaceSync(texto);
      return prepararReglas(hoja.cssRules);
    });
    return reglas;
  }

  /**
   * Un trozo del panel tal como se ve ahora. Mucho más barato que el panel entero: lo que queda
   * fuera no se lee, ni se maqueta, ni se pinta, y de la hoja de estilos van solo las reglas que
   * hacen falta. Sale como en la foto entera (design/zoom-general/comparar_trozos.mjs).
   * El panel se copia en el acto: lo que cambie después no sale.
   * @param {HTMLElement} panel sin perspectiva (la escala da igual)
   * @param {number} escala
   * @param {{x: number, y: number, ancho: number, alto: number}} trozo px del panel
   * @param {Object} [opciones] como en fotografiar()
   * @returns {Promise<{lienzo: HTMLCanvasElement, x: number, y: number, pasos: number[]}>} en qué
   *   píxel de la foto entera va, y los ms de cada paso (copiar, escribir, cargar y dibujar)
   */
  async function fotografiarTrozo(panel, escala, trozo, { limpiar, esperar = () => {} } = {}) {
    const pasos = [];
    let t = performance.now();
    const apuntar = () => pasos.push(performance.now() - t);
    const seguir = async () => { await respiro(); await esperar(); t = performance.now(); };
    const ancho = panel.offsetWidth;
    const alto = panel.offsetHeight;
    const [w, h] = [Math.round(ancho * escala), Math.round(alto * escala)];
    const x = Math.max(0, Math.floor(trozo.x * escala));
    const y = Math.max(0, Math.floor(trozo.y * escala));
    const { clon, pares } = clonarTrozo(panel, trozo);
    for (const [c, o] of pares) copiarControl(o, c);
    limpiar?.(clon);
    copiarLienzos(pares);
    const vestido = vestir(panel, clon, (img) => pares.get(img), true, false);
    apuntar();
    const [cuerpo, deLaHoja] = await Promise.all([vestido, prepararTrozos()]);
    await seguir();
    const hoja = reglasQueTocan(deLaHoja, cuerpo) + compartirImagenes(clon);
    const svg = svgConPanel(new XMLSerializer().serializeToString(cuerpo), hoja, ancho, alto);
    const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    apuntar();
    await seguir();
    let img;
    try {
      img = await cargarImagen(url);
    } catch (err) {
      throw new Error(`El navegador no pudo dibujar un trozo de ${panel.id} (${err.message})`);
    }
    apuntar();
    await seguir();
    const lienzo = doc.createElement('canvas');
    lienzo.width = Math.max(1, Math.min(w, Math.ceil((trozo.x + trozo.ancho) * escala)) - x);
    lienzo.height = Math.max(1, Math.min(h, Math.ceil((trozo.y + trozo.alto) * escala)) - y);
    // Con margen: en el borde mismo el suavizado sale distinto
    const conMargen = doc.createElement('canvas');
    conMargen.width = lienzo.width + 2 * MARGEN_PX;
    conMargen.height = lienzo.height + 2 * MARGEN_PX;
    conMargen.getContext('2d').drawImage(img, MARGEN_PX - x, MARGEN_PX - y, w, h);
    lienzo.getContext('2d').drawImage(conMargen, -MARGEN_PX, -MARGEN_PX);
    conMargen.width = 0;
    apuntar();
    return { lienzo, x, y, pasos };
  }

  /**
   * Varias piezas sueltas, sin fondo, en una sola imagen: la lámina de lo que se pinta aparte
   * (ui/capasVivas.js).
   * @param {{nodo: Element, x: number, y: number, ancho: number, alto: number}[]} piezas copias que
   *   no están en la página, y dónde va cada una (px de la web); lo que se sale de su sitio se corta
   * @param {{ancho: number, alto: number, escala: number}} medidas
   * @returns {Promise<HTMLCanvasElement>}
   */
  async function fotografiarLamina(piezas, { ancho, alto, escala }) {
    const hoja = doc.createElement('div');
    for (const { nodo, x, y, ancho: w, alto: h } of piezas) {
      const sitio = doc.createElement('div');
      sitio.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;overflow:hidden`;
      sitio.appendChild(nodo);
      hoja.appendChild(sitio);
    }
    const [cuerpo, reglasTodas] = await Promise.all([vestir(null, hoja, null, true, false), prepararTrozos()]);
    hoja.style.cssText += `;width:${ancho}px;height:${alto}px`;
    const svg = svgConPanel(new XMLSerializer().serializeToString(cuerpo), reglasQueTocan(reglasTodas, cuerpo), ancho, alto);
    const img = await cargarImagen(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
    const lienzo = doc.createElement('canvas');
    lienzo.width = Math.round(ancho * escala);
    lienzo.height = Math.round(alto * escala);
    lienzo.getContext('2d').drawImage(img, 0, 0, lienzo.width, lienzo.height);
    return lienzo;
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
    const suyas = new Map([...clon.querySelectorAll('img')].map((img, i) => [img, originales[i]]));
    const lienzos = [...panel.querySelectorAll('canvas')];
    copiarLienzos([...clon.querySelectorAll('canvas')].map((c, i) => [c, lienzos[i]]));
    const cuerpo = await vestir(panel, clon, (img) => suyas.get(img), paraTextura);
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

  return { fotografiar, fotografiarTrozo, fotografiarLamina, prepararTrozos, css };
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
