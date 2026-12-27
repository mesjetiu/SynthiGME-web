const SAL = ['Out-1-8:monitor_Out_1','Out-1-8:monitor_Out_2','Out-1-8:monitor_Out_3','Out-1-8:monitor_Out_4','Out-1-8:monitor_Out_5','Out-1-8:monitor_Out_6','Out-1-8:monitor_Out_7','Out-1-8:monitor_Out_8','Pan-Send:monitor_Pan_1-4_L','Pan-Send:monitor_Pan_1-4_R','Pan-Send:monitor_Pan_5-8_L','Pan-Send:monitor_Pan_5-8_R','Pan-Send:monitor_Send_1','Pan-Send:monitor_Send_2','Pan-Send:monitor_Send_3','Pan-Send:monitor_Send_4'];
export default async ({ p, pw, spawn }) => {
  const env = { ...process.env, LD_LIBRARY_PATH: process.env.LDP };
  const map = [...Array(16).keys()].map(i => 'AUX' + i).join();
  const graba = async (nombre, s) => {
    const r = spawn('pw-cat', ['--record', '--target', '0', '--channels', '16', '--channel-map', map, '--format', 'f32', '--rate', '48000', '-P', '{ node.name=grabadora node.autoconnect=false }', nombre], { env, stdio: 'ignore' });
    await p.waitForTimeout(500); SAL.forEach((s, k) => pw(`pw-link "SynthiGME-${s}" grabadora:input_AUX${k}`)); await p.waitForTimeout(s * 1000); r.kill('SIGINT'); await p.waitForTimeout(400);
  };
  // 1. Despiertos, que sin pines duermen; y un tono por canal y por envío, por el camino de verdad
  console.log(await p.evaluate(() => { const a = window._synthApp, e = a.engine, c = e.audioCtx; const tono = (n, f) => { const o = c.createOscillator(); o.frequency.value = f; const g = c.createGain(); g.gain.value = .5; o.connect(g).connect(n); o.start(); };
    e.outputBuses.forEach((b, i) => { b.setDormant(false); tono(b.input ?? b.channelNode, 300 + 100 * i); e.setOutputLevel(i, 1); e.setOutputMute(i, false); });
    a._treatmentSendModules.forEach((m, i) => { m.start(); m.setDormant(false); m.setLevel(10); tono(m.getInputNode(), 2000 + 100 * i); }); return [e.outputBuses.length, a._treatmentSendModules.length, e.masterBaseGain]; }));
  await p.waitForTimeout(500); await graba('tonos.wav', 2);
  // 2. Continua y picos por los envíos, sin nada más
  await p.evaluate(() => { const a = window._synthApp, c = a.engine.audioCtx; a._treatmentSendModules.forEach((m, i) => { const k = c.createConstantSource(); k.offset.value = [2, -1.5, .5, .25][i]; k.connect(m.getInputNode()); k.start(); }); });
  await p.waitForTimeout(300); await graba('continua.wav', 1);
};
