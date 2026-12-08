import bp from '../../../src/assets/js/panelBlueprints/panel1.blueprint.js';
const L = bp.layout, out = {};
const add = (mod, box, centers) => { for (const [k, c] of Object.entries(centers)) out[`${mod}.${k}`] = [box.x + c.x, box.y + c.y]; };
for (const [m, d] of Object.entries(L.filters.modules)) add(m, d.box, d.centers);
for (const [m, d] of Object.entries(L.envelopeShapers.modules)) add(m, d.box, d.centers);
for (const [m, d] of Object.entries(L.ringModulators.modules)) add(m, d.box, d.centers);
add('reverb', L.reverberation.box, L.reverberation.centers);
add('echo', L.echo.box, L.echo.centers);
console.log(JSON.stringify(out));
