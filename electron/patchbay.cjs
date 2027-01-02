/**
 * Los cables del Synthi con lo que hay abierto en el sistema (Linux, con PipeWire): qué tarjetas y qué programas hay, a cuáles
 * va cada toma de multicanal.cjs, y unirlos y separarlos. Es lo que enseña la caja de conexiones de la regleta.
 *
 * `pw-dump -m` lo cuenta todo al empezar y luego cada cambio, sin preguntarle nada. Así se sigue también lo que se mueva desde
 * fuera, con qpwgraph o con lo que sea: es el mismo cable.
 *
 * Cada toma va a donde se le haya dicho (`elegidos`, que se recuerda por nombre y vuelve al abrir el programa que faltaba) o, si
 * no se le ha dicho nada, a la tarjeta por defecto del sistema: las salidas en su orden, y su micrófono a los INPUT.
 *
 * Con el motor en C++ (motor.cjs), las tomas `vanYVienen`: las crea y las quita su programa con la aplicación abierta, y al crearlas
 * las une él solo a la tarjeta.
 */

const { execFile, spawn } = require('child_process');

/** Lo que se espera a que el sistema acabe de cambiar: al cerrarse un programa se van los cables, y luego él. */
const CALMA_MS = 300;
/** Para avisar a la página no hace falta esperar tanto. */
const AVISO_MS = 50;
const OTRA_VEZ_MS = 2000;
/** `pw-dump -m` no cuenta que ha cambiado la tarjeta por defecto hasta que pasa otra cosa (1.0.5): se le pregunta al irse o volver una, y otra vez a este rato. */
const PREGUNTAR_MS = 2000;

const DE_APARATO = /^Audio\/(Sink|Source|Duplex)/;

/** Los programas de PipeWire son del sistema, y el AppImage pone por delante sus bibliotecas. */
const entorno = () => {
  const { LD_LIBRARY_PATH, ...env } = process.env;
  return env;
};
const ordenDelSistema = (programa, ...args) => new Promise((resolve, reject) => {
  execFile(programa, args, { env: entorno() }, (err, dicho) => (err ? reject(err) : resolve(dicho)));
});

/** Las listas JSON que va soltando `pw-dump -m`, una detrás de otra. */
function lectorDeListas(alLeer) {
  let resto = '';
  return (trozo) => {
    resto += trozo;
    for (let fin; (fin = resto.search(/^\]$/m)) >= 0;) {
      const lista = resto.slice(0, fin + 1);
      resto = resto.slice(fin + 1);
      alLeer(JSON.parse(lista));
    }
  };
}

const iguales = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

class Patchbay {
  /**
   * @param {Object} o
   * @param {{toma: string, puerto: string, sale: boolean, orden: number}[]} o.tomas las del Synthi: su puerto,
   *   «nodo:puerto», y a qué toma de la tarjeta por defecto va de serie (-1, a ninguna)
   * @param {Object<string, string[]>} [o.elegidos] lo recordado
   * @param {(elegidos: Object) => void} o.guardar
   * @param {(estado: Object) => void} o.alCambiar
   * @param {(pid: number) => boolean} [o.esNuestro] los procesos de la propia aplicación
   * @param {boolean} [o.vanYVienen] son las del motor en C++
   * @param {(motivo: string) => void} [o.alFaltar] no se pueden unir, y por qué: una vez, hasta que se pueda
   * @param {(x: {esta: boolean, callado: boolean, nombre: string}) => void} [o.alTarjeta] con vanYVienen: se ha ido una tarjeta por la que se sonaba, o
   *   vuelve; `callado`, que no se oye por ningún sitio. Lo mismo que dice el programa en estéreo
   * @param {(linea: string) => void} [o.registro] cada cable que se pide o que se ve poner y quitar, sea de quien sea; sin él, nada
   */
  constructor({ tomas, elegidos = {}, guardar, alCambiar, esNuestro = () => false, vanYVienen = false, alFaltar = () => {}, alTarjeta = () => {}, registro = null, orden = ordenDelSistema, lanzar = spawn }) {
    Object.assign(this, { tomas, guardar, alCambiar, esNuestro, vanYVienen, alFaltar, alTarjeta, registro, orden, lanzar });
    /** Los puertos de las tomas ya vistos: los cables que traigan la primera vez son del programa. Aunque pw-dump se pare y vuelva */
    this.nacidas = new Set();
    this.elegidos = { ...elegidos };
    /** Las tarjetas por las que se suena y las que se han ido sonando, por su nombre en el sistema; y lo último dicho de ellas */
    this.suenan = new Map();
    this.idas = new Map();
    this.loDicho = null;
    this.vivo = false;
    this._nuevo();
  }

  _nuevo() {
    /** Lo que hay en el sistema, por su número: { tipo, … } */
    this.cosas = new Map();
    /** Los cables que se han visto puestos, y los que se pusieron por ser la tarjeta por defecto */
    this.vistos = new Set();
    this.deSerie = new Set();
    /** Los que el sistema no ha querido poner: no se insiste */
    this.fallidos = new Set();
    this._foto = null;
  }

  arrancar() {
    this.parado = false;
    const proceso = this.proceso = this.lanzar('pw-dump', ['-m'], { env: entorno(), stdio: ['ignore', 'pipe', 'inherit'] });
    const leer = lectorDeListas((lista) => this.apuntar(lista));
    proceso.stdout.setEncoding('utf8');
    proceso.stdout.on('data', leer);
    const caer = (motivo) => {
      if (this.proceso !== proceso) return;
      this.proceso = null;
      this.vivo = false;
      clearTimeout(this._calma);
      if (this.parado) return;
      console.error('[Patchbay] pw-dump se ha parado:', motivo);
      this._nuevo();
      this._avisar();
      this._faltan('pw-dump se ha parado');
      this._otra = setTimeout(() => this.arrancar(), OTRA_VEZ_MS);
    };
    proceso.on('error', (err) => caer(err.message));
    proceso.on('exit', (codigo) => caer(codigo));
  }

  parar() {
    this.parado = true;
    for (const reloj of [this._calma, this._aviso, this._otra, this._pregunta]) clearTimeout(reloj);
    this.proceso?.kill();
  }

  // ─── Lo que hay ───

  /** Un cambio en el sistema. @param {Object[]} lista lo de `pw-dump` */
  apuntar(lista) {
    if (this.parado) return; // lo que quedaba por leer
    const antes = this.registro && new Map(this.cosas);
    // Un programa que solo pregunta (pw-link -l) o un nodo que despierta no cambian nada de esto: no se vuelve a esperar por ellos
    let cambia = !this.vivo;
    const pon = (id, cosa) => {
      cambia ||= JSON.stringify(this.cosas.get(id)) !== JSON.stringify(cosa);
      this.cosas.set(id, cosa);
    };
    for (const { id, type = '', info, metadata } of lista) {
      if (info === null) { cambia = this.cosas.delete(id) || cambia; continue; }
      const tipo = type.split(':').at(-1);
      const props = info?.props ?? {};
      if (tipo === 'Node') pon(id, { tipo, props });
      else if (tipo === 'Port') pon(id, { tipo, props, sale: info.direction === 'output' });
      else if (tipo === 'Link') pon(id, { tipo, de: info['output-port-id'], a: info['input-port-id'] });
      else if (tipo === 'Metadata' && metadata?.some(m => /^default\.audio\./.test(m.key))) pon(id, { tipo, metadata });
    }
    if (!cambia) return;
    if (antes) this._registrar(antes);
    this._foto = null;
    this.vivo = true;
    this._avisar();
    this._esperar();
  }

  /** Para el registro: «nodo:puerto», o su número si no se sabe. */
  _como(num, cosas = this.cosas) {
    const p = cosas.get(num);
    return p?.tipo === 'Port' ? `${cosas.get(p.props['node.id'])?.props['node.name'] ?? '?'}:${p.props['port.name']}` : String(num);
  }

  /** Lo que ha cambiado en los cables y en las tomas del Synthi, pedido por la caja o no. */
  _registrar(antes) {
    const nuestra = (nombre) => this.tomas.some(t => t.puerto === nombre);
    const dice = (signo, c, num, cosas) => {
      if (c.tipo === 'Port' && nuestra(this._como(num, cosas))) this.registro(`toma ${signo} ${this._como(num, cosas)}`);
      if (c.tipo !== 'Link') return;
      const [de, a] = [this._como(c.de, cosas), this._como(c.a, cosas)];
      if (nuestra(de) || nuestra(a)) this.registro(`se ve ${signo} ${de} > ${a}`);
    };
    for (const [num, c] of antes) if (!this.cosas.has(num)) dice('-', c, num, antes);
    for (const [num, c] of this.cosas) if (!antes.has(num)) dice('+', c, num, this.cosas);
  }

  _avisar() {
    this._aviso ??= setTimeout(() => { this._aviso = null; this.alCambiar(this.estado()); }, AVISO_MS);
  }

  _esperar() {
    clearTimeout(this._calma);
    if (this.parado) return;
    this._calma = setTimeout(() => this._revisar().catch(err => console.error('[Patchbay]', err.message)), CALMA_MS);
  }

  /** Lo mismo, ordenado: los aparatos y programas con sus puertos, los del Synthi y los cables. */
  get foto() { return (this._foto ??= this._mirar()); }

  _mirar() {
    const nodos = new Map();
    const porNombre = new Map();
    const nuestros = new Map(this.tomas.map(t => [t.puerto, t]));
    const tomas = new Map();
    const conTomas = new Set();
    for (const [id, c] of [...this.cosas].sort(([a], [b]) => a - b)) {
      if (c.tipo !== 'Node') continue;
      const nombre = c.props['node.name'] ?? String(id);
      // Dos ventanas del mismo programa se llaman igual
      const veces = (porNombre.get(nombre) ?? 0) + 1;
      porNombre.set(nombre, veces);
      nodos.set(id, { ...c, nombre, id: veces > 1 ? `${nombre}#${veces}` : nombre, puertos: [] });
    }
    for (const [id, c] of this.cosas) {
      if (c.tipo !== 'Port') continue;
      const nodo = nodos.get(c.props['node.id']);
      if (!nodo) continue;
      const toma = nuestros.get(`${nodo.nombre}:${c.props['port.name']}`);
      if (toma) { tomas.set(toma.toma, id); conTomas.add(nodo); }
      else if (/audio/.test(c.props['format.dsp'] ?? '') && String(c.props['port.monitor']) !== 'true') nodo.puertos.push({ num: id, ...c });
    }
    const propios = new Set([...nodos.values()].filter(n => this._esPropio(n) || (this.vanYVienen && conTomas.has(n))));
    const puertos = new Map();
    const grupos = { salidas: [], entradas: [] };
    for (const nodo of nodos.values()) {
      if (propios.has(nodo)) continue;
      nodo.puertos.sort((a, b) => (a.props['port.id'] - b.props['port.id']) || a.num - b.num);
      for (const sale of [true, false]) {
        // A lo que sale del Synthi, lo que tiene por dónde entrar
        const suyos = nodo.puertos.filter(p => p.sale !== sale).map(p => {
          const uno = { id: `${nodo.id}:${p.props['port.name']}`, puerto: p.props['port.name'], canal: p.props['audio.channel'] ?? '' };
          puertos.set(uno.id, p.num);
          return uno;
        });
        if (!suyos.length) continue;
        const { props } = nodo;
        const aparato = DE_APARATO.test(props['media.class'] ?? '');
        grupos[sale ? 'salidas' : 'entradas'].push({
          id: nodo.id, clase: aparato ? 'tarjeta' : 'programa', sitios: suyos,
          nombre: (aparato ? props['node.description'] || props['node.nick'] : props['application.name'] || props['node.description']) || nodo.nombre
        });
      }
    }
    for (const lista of Object.values(grupos)) lista.sort((a, b) => (a.clase === b.clase ? 0 : a.clase === 'tarjeta' ? -1 : 1));
    const nombres = new Map([...puertos].map(([nombre, num]) => [num, nombre]));
    const cables = new Map(this.tomas.map(t => [t.toma, []]));
    const deQuien = new Map([...tomas].map(([toma, num]) => [num, toma]));
    for (const c of this.cosas.values()) {
      if (c.tipo !== 'Link') continue;
      const toma = deQuien.get(c.de) ?? deQuien.get(c.a);
      const otro = nombres.get(deQuien.has(c.de) ? c.a : c.de);
      if (toma && otro && !cables.get(toma).includes(otro)) cables.get(toma).push(otro);
    }
    return { grupos, puertos, tomas, cables, defecto: { salidas: this._defecto('sink', grupos.salidas), entradas: this._defecto('source', grupos.entradas) } };
  }

  _esPropio({ nombre, props }) {
    return nombre.startsWith('SynthiGME-') || this.esNuestro(Number(props['application.process.id']));
  }

  /** La tarjeta por defecto del sistema. */
  _defecto(cual, grupos) {
    for (const { tipo, metadata } of this.cosas.values()) {
      const dicho = tipo === 'Metadata' && metadata.find(m => m.key === `default.audio.${cual}`)?.value;
      const nombre = dicho?.name ?? /"name":\s*"([^"]+)"/.exec(dicho || '')?.[1];
      if (nombre) return grupos.find(g => g.id === nombre) ?? null;
    }
    return null;
  }

  // ─── A dónde ha de ir cada toma ───

  _porDefecto(toma) {
    const tarjeta = this.foto.defecto[toma.sale ? 'salidas' : 'entradas'];
    // Sin saber cuál es, donde las haya puesto el programa
    if (!tarjeta && this.vanYVienen) return this.foto.cables.get(toma.toma).filter(s => this.deSerie.has(this._par(toma, s)?.join('-')));
    const sitio = tarjeta?.sitios[toma.orden];
    return sitio ? [sitio.id] : [];
  }

  /** ¿Está puesta alguna de estas tomas? Las de siempre se dan por puestas */
  _hay(sale) { return !this.vanYVienen || this.tomas.some(t => t.sale === sale && this.foto.tomas.has(t.toma)); }

  _faltan(motivo) {
    if (!this.vanYVienen || this._dicho) return;
    this._dicho = true;
    this.alFaltar(motivo);
  }

  /** La primera vez que se ve una toma del motor: el cable a la tarjeta que le toca por su orden lo ha puesto el programa. */
  _alNacer(toma) {
    const num = this.foto.tomas.get(toma.toma);
    if (!this.vanYVienen || this.nacidas.has(num)) return;
    this.nacidas.add(num);
    const deTarjeta = this.foto.grupos[toma.sale ? 'salidas' : 'entradas'].filter(g => g.clase === 'tarjeta').map(g => g.sitios[toma.orden]?.id);
    for (const s of this.foto.cables.get(toma.toma)) if (deTarjeta.includes(s)) this.deSerie.add(this._par(toma, s).join('-'));
  }

  /** ¿Va de momento a la tarjeta por defecto, porque nada de lo elegido está y no se oiría nada? */
  _prestada(toma) {
    if (!toma.sale || !this.elegidos[toma.toma]?.length) return false;
    const { puertos } = this.foto;
    return !this.tomas.some(t => t.sale && this._quiere(t, false).some(id => puertos.has(id)));
  }

  _quiere(toma, prestar = true) {
    const elegido = this.elegidos[toma.toma];
    if (elegido && !(prestar && this._prestada(toma))) return elegido;
    return this._porDefecto(toma);
  }

  /** Lo que ve la página. */
  estado() {
    if (!this.vivo || !this._hay(true)) return { vivo: false };
    const { grupos, cables } = this.foto;
    return {
      vivo: true, ...grupos, ...(!this._hay(false) && { entradas: [] }),
      tomas: Object.fromEntries(this.tomas.map(t => [t.toma, { unidos: cables.get(t.toma), quiere: this._quiere(t), elegido: this.elegidos[t.toma] ?? null }]))
    };
  }

  // ─── Cambiarlo ───

  /**
   * Lleva una toma a estos sitios y a ninguno más; con null, a donde va de serie.
   * @param {string} nombre
   * @param {string[]|null} lista
   */
  async poner(nombre, lista) {
    const toma = this.tomas.find(t => t.toma === nombre);
    if (!toma || !(lista === null || (Array.isArray(lista) && lista.every(x => typeof x === 'string')))) throw new Error(`no se entiende: ${nombre}`);
    if (this.vanYVienen && !this.foto.tomas.has(nombre)) throw new Error(`la toma ${nombre} no está en el sistema`);
    this._elegir(nombre, lista);
    await this._cuadrar(toma);
  }

  _elegir(nombre, lista) {
    if (lista === null) delete this.elegidos[nombre];
    else if (this.elegidos[nombre] && iguales(this.elegidos[nombre], lista)) return;
    else this.elegidos[nombre] = [...new Set(lista)];
    this.guardar(this.elegidos);
    this._avisar();
  }

  _par(toma, sitio) {
    const { tomas, puertos } = this.foto;
    const [suya, otra] = [tomas.get(toma.toma), puertos.get(sitio)];
    return suya === undefined || otra === undefined ? null : toma.sale ? [suya, otra] : [otra, suya];
  }

  /** Pone los cables que falten de esta toma y quita los que sobren. */
  async _cuadrar(toma) {
    const quiere = this._quiere(toma);
    const hay = this.foto.cables.get(toma.toma);
    const porDefecto = this._prestada(toma) || !this.elegidos[toma.toma];
    const ordenes = [
      ...quiere.filter(s => !hay.includes(s)).map(s => [true, this._par(toma, s)]),
      ...hay.filter(s => !quiere.includes(s)).map(s => [false, this._par(toma, s)])
    ];
    if (!ordenes.length) return;
    this._enObra = (this._enObra ?? 0) + 1;
    try {
      for (const [puesto, par] of ordenes) if (par && !this.parado) await this._ordenar(puesto, par, porDefecto);
    } finally {
      this._enObra--;
      // El aviso de lo recién hecho aún puede estar por llegar
      this._esperar();
    }
  }

  async _ordenar(puesto, par, porDefecto) {
    const clave = par.join('-');
    if (puesto) {
      this.vistos.add(clave);
      if (porDefecto) this.deSerie.add(clave);
    } else for (const claves of [this.vistos, this.deSerie]) claves.delete(clave);
    this.registro?.(`pide  ${puesto ? '+' : '-'} ${par.map(n => this._como(n)).join(' > ')}`);
    try {
      await this.orden('pw-link', ...(puesto ? [] : ['-d']), ...par.map(String));
    } catch (err) {
      console.error('[Patchbay]', err.message.trim());
      if (puesto) { this.vistos.delete(clave); this.fallidos.add(clave); }
    }
  }

  /** ¿Son otras las tarjetas? Entonces la de por defecto puede ser otra: preguntar lo que sea hace que pw-dump suelte lo que se calla. */
  async _preguntar() {
    const son = [...this.cosas].filter(([, c]) => c.tipo === 'Node' && DE_APARATO.test(c.props['media.class'] ?? '')).map(([num]) => num).join();
    if (!this.vanYVienen || son === this._son) return false;
    this._son = son;
    const pregunta = () => this.orden('pw-metadata', '0', 'default.audio.sink').catch(err => console.error('[Patchbay]', err.message.trim()));
    clearTimeout(this._pregunta);
    this._pregunta = setTimeout(pregunta, PREGUNTAR_MS);
    await pregunta();
    return true;
  }

  /** Lo que haya que decir de la tarjeta que se ha ido, o que ha vuelto. Con todo ya en su sitio. */
  _decir() {
    if (!this.vanYVienen || !this._hay(true)) return;
    const { grupos, cables } = this.foto;
    const salen = this.tomas.filter(t => t.sale);
    const van = new Set(salen.flatMap(t => cables.get(t.toma)));
    const unidas = new Map(grupos.salidas.filter(g => g.clase === 'tarjeta' && g.sitios.some(s => van.has(s.id))).map(g => [g.id, g.nombre]));
    const esta = (id) => grupos.salidas.some(g => g.id === id);
    for (const [id, nombre] of this.suenan) if (!esta(id)) this.idas.set(id, nombre);
    this.suenan = unidas;
    let vuelve = null;
    for (const [id, nombre] of this.idas) if (esta(id)) { this.idas.delete(id); if (unidas.has(id)) vuelve = nombre; }
    // Si se han quitado todas desde la caja, es que se quiere así
    const callado = !van.size && salen.some(t => !this.elegidos[t.toma] || this.elegidos[t.toma].length);
    const falta = callado || this.idas.size > 0;
    const dicho = falta ? { esta: false, callado, nombre: [...this.idas.values()].at(-1) ?? '' } : null;
    if (JSON.stringify(dicho) === JSON.stringify(this.loDicho)) return;
    this.loDicho = dicho;
    this.alTarjeta(dicho ?? { esta: true, callado: false, nombre: vuelve ?? [...unidas.values()][0] ?? '' });
  }

  /** Con todo quieto: enlaza lo que acaba de aparecer, y aprende lo que se haya cambiado desde fuera. */
  async _revisar() {
    if (!this.vivo || this._enObra) return;
    this.registro?.('en calma: se repasa');
    const preguntado = await this._preguntar();
    if (!this.vivo || this.parado || this._enObra) return;
    const { tomas, cables } = this.foto;
    if (this._hay(true)) this._dicho = false;
    else this._faltan('el sistema no enseña las salidas del Synthi con su nombre');
    for (const num of this.nacidas) if (!this.cosas.has(num)) this.nacidas.delete(num);
    for (const claves of [this.vistos, this.deSerie, this.fallidos]) {
      for (const clave of claves) if (clave.split('-').some(n => !this.cosas.has(Number(n)))) claves.delete(clave);
    }
    const porCuadrar = [];
    for (const toma of this.tomas) {
      if (!tomas.has(toma.toma)) continue;
      this._alNacer(toma);
      const hay = cables.get(toma.toma);
      const quiere = this._quiere(toma);
      const clave = (s) => this._par(toma, s)?.join('-');
      const quitados = quiere.filter(s => !hay.includes(s) && this.vistos.has(clave(s)));
      const puestos = hay.filter(s => !quiere.includes(s) && !this.deSerie.has(clave(s)));
      if (quitados.length || puestos.length) {
        // Lo elegido que ahora no está se sigue recordando
        const base = this.elegidos[toma.toma] ?? quiere;
        this._elegir(toma.toma, [...base.filter(s => !quitados.includes(s)), ...puestos]);
      }
      for (const s of hay) this.vistos.add(clave(s));
      const ahora = this._quiere(toma);
      if (ahora.some(s => !hay.includes(s) && clave(s) && !this.vistos.has(clave(s)) && !this.fallidos.has(clave(s))) || hay.some(s => !ahora.includes(s))) porCuadrar.push(toma);
    }
    for (const toma of porCuadrar) await this._cuadrar(toma);
    // Al acabar de cambiar se repasa otra vez, y entonces se dice
    if (preguntado) this._esperar();
    else if (!porCuadrar.length) this._decir();
  }
}

module.exports = { Patchbay, lectorDeListas };
