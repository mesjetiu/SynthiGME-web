// Los cables de la regleta con un PipeWire de verdad: lo de serie, unir y quitar desde la caja de conexiones, desde fuera con
// pw-link, y un programa que se cierra y se vuelve a abrir. Lo segundo que se abre la aplicación, lo recordado sigue.
//   conapp design/multicanal/aplicacion/cables.mjs     CAPTURAS=carpeta
export default async function({ p, pw, spawn, fs }) {
  const { CAPTURAS, DATOS } = process.env;
  let mal = 0;
  const ok = (bien, que, dicho = '') => { if (!bien) mal++; console.log(bien ? 'bien ' : 'MAL  ', que, bien ? '' : dicho.replace(/\n/g, ' | ')); };
  const cables = () => pw('pw-link -l').split('\n').reduce((lista, l) => {
    const m = /^\s+\|(->|<-) (.*)/.exec(l);
    if (!m) lista.de = l.trim(); else if (m[1] === '->') lista.push(`${lista.de} > ${m[2]}`);
    return lista;
  }, []).filter(c => c.includes('SynthiGME') && !c.startsWith('electron:'));
  const espera = (ms = 1200) => p.waitForTimeout(ms);
  const programa = () => spawn(`${process.env.P}/usr/bin/pw-loopback`, ['-n', 'mezclador'], { env: { ...process.env, LD_LIBRARY_PATH: process.env.LDP }, stdio: 'ignore' });
  const dice = (id) => p.evaluate((q) => {
    const { conexiones, clavijas } = window._synthApp.regleta;
    const { enchufe } = clavijas.enchufes.get(q);
    return { sistema: conexiones.porElSistema(enchufe), cinta: conexiones.cinta(enchufe), grupos: conexiones.grupos(enchufe).map(g => `${g.nombre} ${g.sitios.length}`), unidos: conexiones.unidos(enchufe).map(s => s.id) };
  }, id);
  const poner = (id, que, ...a) => p.evaluate(([q, f, x]) => { const { conexiones, clavijas } = window._synthApp.regleta; return conexiones[f](clavijas.enchufes.get(q).enchufe, ...x); }, [id, que, a]);

  const segunda = !!JSON.parse(fs.readFileSync(`${DATOS}/multicanal.json`, 'utf8')).cables;
  let otro = programa();
  await espera(2500);
  if (segunda) {
    ok(cables().some(c => /monitor_Out_4 > input\.mezclador/.test(c)), 'al abrir de nuevo, lo recordado sigue', cables().join('\n'));
    otro.kill();
    console.log(mal ? `${mal} mal` : 'Todo bien');
    return;
  }

  ok(cables().some(c => /monitor_Pan_1-4_L > tarjeta:playback_FL/.test(c)) && cables().some(c => /monitor_Pan_1-4_R > tarjeta:playback_FR/.test(c)), 'de serie, a la tarjeta por defecto', cables().join('\n'));
  const pan = await dice('pan-1');
  ok(pan.sistema && pan.unidos.join() === 'tarjeta:playback_FL', 'y la regleta lo dice', JSON.stringify(pan));
  const out = await dice('out-3');
  ok(out.grupos.some(g => /mezclador/.test(g)) && !out.grupos.some(g => /SynthiGME|electron/i.test(g)), 'salen los programas abiertos, y no el propio Synthi', JSON.stringify(out));
  const boca = await p.evaluate(() => { const { conexiones, clavijas } = window._synthApp.regleta; return conexiones.grupos(clavijas.enchufes.get('out-3').enchufe).find(g => /mezclador/.test(g.id)).sitios[0].id; });

  await poner('out-3', 'unir', boca);
  await espera();
  ok(cables().some(c => c === `SynthiGME-Out-1-8:monitor_Out_3 > ${boca}`), 'unir desde la regleta', cables().join('\n'));
  ok((await dice('out-3')).unidos.join() === boca, 'y se ve');
  if (CAPTURAS) {
    await p.evaluate(() => window.__synthAnimateToPanel('panel-a', 100));
    await espera(1500);
    await p.evaluate(() => document.querySelector('[data-enchufe="out-3"]').click());
    await espera(800);
    await p.screenshot({ path: `${CAPTURAS}/sistema.png` });
    await p.evaluate(() => window._synthApp.regleta.caja.cerrar());
  }
  await p.evaluate(() => window._synthApp.audioSettingsModal.historial.undo());
  await espera();
  ok(!cables().some(c => c.includes('Out_3')), 'deshacer lo quita', cables().join('\n'));

  pw(`pw-link "SynthiGME-Out-1-8:monitor_Out_4" "${boca}"`);
  await espera();
  ok((await dice('out-4')).unidos.join() === boca, 'lo que se une desde fuera se ve', JSON.stringify(await dice('out-4')));
  otro.kill();
  await espera(2000);
  ok((await dice('out-4')).cinta === '', 'se cierra el programa, y fuera la clavija', JSON.stringify(await dice('out-4')));
  otro = programa();
  await espera(2500);
  ok(cables().some(c => c === `SynthiGME-Out-1-8:monitor_Out_4 > ${boca}`), 'se abre otra vez, y vuelve a su sitio', cables().join('\n'));
  pw(`pw-link -d "SynthiGME-Pan-Send:monitor_Pan_1-4_R" "tarjeta:playback_FR"`);
  await espera();
  ok((await dice('pan-2')).cinta === '' && !cables().some(c => c.includes('Pan_1-4_R')), 'lo que se quita desde fuera no vuelve solo', cables().join('\n'));
  await poner('pan-2', 'deSerie');
  await espera();
  ok(cables().some(c => /Pan_1-4_R > tarjeta:playback_FR/.test(c)), 'dejar como de serie', cables().join('\n'));
  otro.kill();
  console.log(mal ? `${mal} mal` : 'Todo bien');
}
