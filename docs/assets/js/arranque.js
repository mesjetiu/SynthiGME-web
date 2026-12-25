/*
 * Vigila la carga desde fuera de app.js: si app.js o la hoja de estilos no llegan, o el
 * navegador es demasiado antiguo para leerlos, el splash se quedaba puesto para
 * siempre y sin decir nada. Script clásico, en ES5 y con sus propios estilos, para que
 * funcione justo cuando lo demás no.
 */
(function () {
  var TEXTOS = {
    en: ['Loading', 'It is taking longer than usual. The connection may be slow.', 'SynthiGME could not be loaded. Check the connection, or try an up-to-date browser.', 'Try again', 'Loading the program'],
    es: ['Cargando', 'Está tardando más de lo normal. Puede que la conexión vaya lenta.', 'No se ha podido cargar SynthiGME. Comprueba la conexión o prueba con un navegador actualizado.', 'Reintentar', 'Cargando el programa'],
    fr: ['Chargement', 'Le chargement est plus long que d’habitude. La connexion est peut-être lente.', 'Impossible de charger SynthiGME. Vérifiez la connexion ou essayez un navigateur à jour.', 'Réessayer', 'Chargement du programme'],
    de: ['Laden', 'Es dauert länger als gewöhnlich. Vielleicht ist die Verbindung langsam.', 'SynthiGME konnte nicht geladen werden. Prüfe die Verbindung oder verwende einen aktuellen Browser.', 'Erneut versuchen', 'Programm wird geladen'],
    it: ['Caricamento', 'Ci sta mettendo più del solito. La connessione potrebbe essere lenta.', 'Impossibile caricare SynthiGME. Controlla la connessione o prova con un browser aggiornato.', 'Riprova', 'Caricamento del programma'],
    pt: ['A carregar', 'Está a demorar mais do que o normal. A ligação pode estar lenta.', 'Não foi possível carregar o SynthiGME. Verifique a ligação ou tente um navegador atualizado.', 'Tentar de novo', 'A carregar o programa'],
    cs: ['Načítání', 'Trvá to déle než obvykle. Připojení je možná pomalé.', 'SynthiGME se nepodařilo načíst. Zkontrolujte připojení nebo zkuste aktuální prohlížeč.', 'Zkusit znovu', 'Načítá se program']
  };
  // En la aplicación de Android, el sistema tiene puesto el icono sobre negro hasta que se le diga: en cuanto está
  // el nuestro («interactive» llega antes de que empiece app.js), y main.css no lo hace esperar
  if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) {
    document.documentElement.className += ' en-android';
    document.addEventListener('readystatechange', function () {
      if (document.readyState === 'interactive') window.Capacitor.nativePromise('Synthi', 'cargaALaVista', {});
    });
  }

  var ESPERA_MS = 15000;
  var guardado = null;
  try { guardado = localStorage.getItem('synthigme-language'); } catch (e) { /* sin almacenamiento */ }
  var textos = TEXTOS[guardado] || TEXTOS[(navigator.language || 'en').split('-')[0]] || TEXTOS.en;
  var fallo = false;

  function arrancada() { return !!window._synthApp; }

  // El aviso va abajo: el dibujo y la barra, por encima, que en un móvil apaisado se pisan
  function hacerSitio(px) {
    var splash = document.getElementById('splash');
    if (splash) { splash.style.boxSizing = 'border-box'; splash.style.paddingBottom = px; splash.style.setProperty('--aviso', px || '0px'); }
  }

  function avisar(texto, definitivo) {
    if ((!definitivo && (fallo || arrancada())) || !document.body) return;
    fallo = fallo || definitivo;
    var caja = document.getElementById('avisoArranque');
    if (!caja) {
      caja = document.createElement('div');
      caja.id = 'avisoArranque';
      caja.setAttribute('role', 'alert');
      caja.style.cssText = 'position:fixed;left:0;right:0;bottom:4%;z-index:5000;padding:0 24px;text-align:center;font:16px/1.5 sans-serif;color:#eee';
      caja.appendChild(document.createElement('p'));
      var boton = document.createElement('button');
      boton.type = 'button';
      boton.textContent = textos[3];
      boton.style.cssText = 'padding:10px 20px;font:inherit;color:#111;background:#ffe9a3;border:0;border-radius:8px;cursor:pointer';
      boton.onclick = function () { location.reload(); };
      caja.appendChild(boton);
      document.body.appendChild(caja);
      document.documentElement.style.background = '#000';
    }
    caja.firstChild.textContent = texto;
    hacerSitio(caja.offsetHeight + 'px');
  }

  // Un script o una hoja de estilos que no llega avisa en fase de captura, no burbujea;
  // y app.js con sintaxis que el navegador no entiende llega como error de window
  window.addEventListener('error', function (e) {
    var el = e.target;
    var recurso = el && ((el.tagName === 'SCRIPT' && /\/app\.js/.test(el.src)) || (el.tagName === 'LINK' && el.rel === 'stylesheet'));
    var sintaxis = e.error instanceof SyntaxError || /SyntaxError/.test(e.message || '');
    if (arrancada() || (!recurso && !sintaxis)) return;
    if (document.body) avisar(textos[2], true);
    else document.addEventListener('DOMContentLoaded', function () { avisar(textos[2], true); });
  }, true);

  // Con el HTML leído y sin esperar a app.js, que con la red lenta es lo que tarda (DOMContentLoaded sí lo espera)
  document.addEventListener('readystatechange', function () {
    if (document.readyState !== 'interactive') return;
    var barra = document.querySelector('.splash__barra');
    if (barra) barra.setAttribute('aria-label', textos[0]);
    var paso = document.querySelector('.splash__paso');
    if (paso && !paso.textContent) paso.textContent = textos[4];
  });

  setTimeout(function () { avisar(textos[1], false); }, ESPERA_MS);
  var vigia = setInterval(function () {
    if (!arrancada()) return;
    clearInterval(vigia);
    // Sin hoja de estilos la aplicación arranca, pero no se puede usar: el aviso se queda
    var caja = document.getElementById('avisoArranque');
    if (caja && !fallo) { caja.parentNode.removeChild(caja); hacerSitio(''); }
  }, 500);
})();
