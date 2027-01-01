// Toca en Node la partitura de una demo sin registrarla: nivel, pico, brillo y canales, cada 3 s, y un wav. `node design/demos/sonar-partitura.mjs <salida.wav>`, desde la raíz
import { writeFile } from 'node:fs/promises';
const R=process.cwd(); const {sonarDemo,pico,eficaz,dB}=await import(R+'/design/demos/medir.mjs'); const {escribirSesion,leerSesion}=await import(R+'/src/assets/js/sesion/fichero.js');
const ses=leerSesion(escribirSesion((await import(R+'/design/demos/sobre-un-bajo-de-bach.mjs')).default));
const can=Object.fromEntries([1,2,3,4,5,6,7,8].map(i=>['c'+i,null]));
const {izq,der,partes,canales}=await sonarDemo(ses,{trozo:0.01,oir:s=>Object.fromEntries(Object.keys(can).map((k,i)=>[k,s.engine.outputBuses[i].outputNode]))});
const FS=48000; console.log('eventos',ses.eventos.length,'dura',(izq.length/FS).toFixed(1),'pico',pico(izq).toFixed(2),pico(der).toFixed(2),'partes',partes.join(' '));
for(let t=0;t<izq.length;t+=3*FS){const a=izq.subarray(t,t+3*FS),b=der.subarray(t,t+3*FS);let n=0,e=0;for(let k=1;k<a.length;k++){n+=(a[k]-a[k-1])**2;e+=a[k]**2}
 console.log(String(t/FS).padStart(3),'pico',pico(a).toFixed(2),'ef',dB(eficaz(a)).toFixed(0),dB(eficaz(b)).toFixed(0),'brillo',Math.round(FS/(2*Math.PI)*Math.sqrt(n/(e||1))),'| canales',Object.values(canales).map(c=>dB(eficaz(c.subarray(t,t+3*FS))).toFixed(0)).join(' '))}
const g=0.85/Math.max(pico(izq),pico(der)); const b=Buffer.alloc(44+izq.length*4); b.write('RIFF',0);b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(2,22);b.writeUInt32LE(FS,24);b.writeUInt32LE(FS*4,28);b.writeUInt16LE(4,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(izq.length*4,40);
izq.forEach((v,k)=>{b.writeInt16LE(Math.round(v*g*32767),44+k*4);b.writeInt16LE(Math.round(der[k]*g*32767),46+k*4)}); await writeFile(process.argv[2],b);
