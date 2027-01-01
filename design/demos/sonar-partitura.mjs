// Toca en Node la partitura de una demo sin registrarla: nivel, pico, brillo y canales, cada 3 s, y un wav en coma flotante, sin
// normalizar (el trozo, múltiplo de 128 muestras: si no, sale más lento de lo escrito) (lo mira mirar-partitura.py). `node design/demos/sonar-partitura.mjs <salida.wav> [desde, en segundos]`, desde la raíz; otra obra, con OBRA=<id>; solo el principio, con HASTA=<segundos>
import { writeFile } from 'node:fs/promises';
const R=process.cwd(); const {sonarDemo,pico,eficaz,dB}=await import(R+'/design/demos/medir.mjs'); const {escribirSesion,leerSesion}=await import(R+'/src/assets/js/sesion/fichero.js');
const obra=await import(R+`/design/demos/${process.env.OBRA??'sobre-un-bajo-de-bach'}.mjs`); const ses=leerSesion(escribirSesion(obra.default));
const can=Object.fromEntries([1,2,3,4,5,6,7,8].map(i=>['c'+i,null])); const desde=+(process.argv[3]??0);
const {izq,der,partes,canales}=await sonarDemo(ses,{trozo:0.008,...(process.env.HASTA&&{hasta:+process.env.HASTA}),oir:s=>Object.fromEntries(Object.keys(can).map((k,i)=>[k,s.engine.outputBuses[i].outputNode]))});
const FS=48000; console.log('eventos',ses.eventos.length,'dura',(izq.length/FS).toFixed(1),'pico',pico(izq).toFixed(2),pico(der).toFixed(2),'partes',partes.join(' '));
for(let t=desde*FS;t<izq.length;t+=2*FS){const a=izq.subarray(t,t+2*FS),b=der.subarray(t,t+2*FS);
 console.log(String(t/FS).padStart(3),'pico',Math.max(pico(a),pico(b)).toFixed(2),'ef',dB(eficaz(a)).toFixed(0),dB(eficaz(b)).toFixed(0),'| canales',Object.values(canales).map(c=>dB(eficaz(c.subarray(t,t+2*FS))).toFixed(0)).join(' '))}
if(process.env.PICOS){const[u,v]=process.env.PICOS.split(',').map(x=>x*FS);console.error('picos por canal',Object.values(canales).map(c=>pico(c.subarray(u,v)).toFixed(2)).join(' '))}
const b=Buffer.alloc(44+izq.length*8); b.write('RIFF',0);b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(3,20);b.writeUInt16LE(2,22);b.writeUInt32LE(FS,24);b.writeUInt32LE(FS*8,28);b.writeUInt16LE(8,32);b.writeUInt16LE(32,34);b.write('data',36);b.writeUInt32LE(izq.length*8,40);
izq.forEach((v,k)=>{b.writeFloatLE(v,44+k*8);b.writeFloatLE(der[k],48+k*8)}); await writeFile(process.argv[2],b);
// CANALES=<fichero>: los ocho canales por separado, antes del panorama, en coma flotante y entrelazados (los miran partes-partitura.py y afinacion-partitura.py)
if(process.env.CANALES){const l=Object.values(canales),q=new Float32Array(izq.length*8); l.forEach((c,j)=>c.forEach((v,k)=>{q[k*8+j]=v})); await writeFile(process.env.CANALES,Buffer.from(q.buffer))}
