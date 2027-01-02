/**
 * De cerca y con una sesión sonando, los mandos que mueve la pieza se ven en una copia aparte, encima de su panel.
 *
 * Girar un mando o encender su luz dentro del panel obliga a volver a pintar el panel entero, y con muchos a la vez la tableta no
 * daba abasto: iba a saltos todo, también al desplazar la vista. La copia gira y se ilumina en su propia capa, y el panel no se toca.
 * De lejos no hace falta: los paneles son fotos, y de eso se ocupa ui/mandosQueGiran.js.
 *
 * PRUEBA, tal como se midió (`poner`): las copias van por paneles, enteras o nada, y se quitan en cuanto el panel pasa a foto.
 * Mientras suena, el mando de verdad está escondido debajo y NO SE PUEDE COGER; en pausa vuelven a ser los de siempre.
 */

/** Pone las copias de los mandos de la sesión cargada. `window.__pin1c.quita()` las quita. */
export function poner() {
 const barre=()=>{ document.querySelectorAll('.pin1c,#pin1c-css').forEach(e=>e.remove()); document.querySelectorAll('.pin1c-quieto,.pin1c-con').forEach(e=>e.classList.remove('pin1c-quieto','pin1c-con')) };
 window.__pin1c?.quita(); barre(); // por si hay otras puestas, o restos de unas a medias
 const POR=window.__POR??2, inner=document.getElementById('viewportInner'), raiz=getComputedStyle(document.documentElement), puestos=new Map(), hechos=new Map(), grupos=new Map(), c={pone:0,enseña:0,esconde:0,recoloca:0,peorTurno:0,giros:0,destellos:0,sinLampara:0,lamparas:0,luces:0,ms:0};
 const DURA=parseFloat(raiz.getPropertyValue('--glow-duration'))||500, SOMBRA=(raiz.getPropertyValue('--glow-flash-shadow')||'0 0 18px 8px rgba(255,215,128,.9)').trim(), SALE=+(SOMBRA.match(/(\d+)px\s+rgba/)?.[1]??27);
 const V=window.__V??{}; const s=document.createElement('style'); s.id='pin1c-css';
 s.textContent=`.pin1c{position:absolute;left:0;top:0;width:0;height:0;z-index:60;pointer-events:none}
 .pin1c :is(.pin1c-oro,.pin1c-cerco,.pin1c-sitio,.pin1c-sitio>.knob){position:absolute!important;left:0;top:0;pointer-events:none;margin:0}
 .pin1c-sitio{width:0;height:0;transform-origin:0 0}
 .pin1c-sitio>.knob{animation:none!important;background:none!important;box-shadow:none!important}
 .pin1c :is(.knob-inner,.vernier-rotor,.slow-motion-dial__escala){will-change:${V.suelto?'auto':'transform'}}
 .pin1c .pin1c-l{filter:brightness(var(--pin1c-f,1))}
 .pin1c .pin1c-base{position:absolute;inset:0;pointer-events:none}
 .pin1c>.pin1c-oro,.pin1c>.pin1c-cerco{border-radius:50%;opacity:.0019;will-change:transform,opacity}
 .pin1c>.pin1c-cerco{box-shadow:0 0 7px rgba(0,0,0,.9)}
 .output-channel__slider-shell{will-change:transform}
 .pin1c-g[hidden]{display:none!important}
 .panel.pin1c-con:not(.en-lienzo) .pin1c-quieto{animation:none!important;visibility:hidden!important}`;
 document.head.append(s);
 const capa=id=>{const e=document.createElement('div'); e.className='pin1c'; e.id=id; inner.append(e); return e}, luces=capa('pin1c-luces'), copias=capa('pin1c-copias');
 const GIRA='.knob-inner,.vernier-rotor,.slow-motion-dial__escala';
 // La luz de cada panel, la que dice su velo: así vale para la sala, las luces de los paneles y el ajuste, sin repetir cuentas
 const veloDe=k=>k.closest('.panel')?.querySelector(':scope>.panel-velo'), luzDe=v=>!v||v.hidden?1:+(1-(parseFloat(v.style.opacity)||0)).toFixed(3);
 const oroA=f=>SOMBRA.replace(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/,(_,...q)=>`rgba(${q.slice(0,3).map(x=>Math.round(x*f)).join()}`);
 // El navegador redondea cada caja a píxeles enteros desde el antepasado que lleva transformación: la copia, con la misma fracción, redondea igual
 const ancla=k=>{ let a=k.parentElement; while(a!==inner){ const q=getComputedStyle(a); if(q.transform!=='none'||/transform/.test(q.willChange)) break; a=a.parentElement } return a };
 function aspecto(k){ const cs=getComputedStyle(k), luce=k.classList.contains('glow-flash');
  return {k,lado:k.offsetWidth,alto:k.offsetHeight,velo:veloDe(k),v:['--vernier-size','--osc-knob-size','--knob-center-color'].map(v=>[v,cs.getPropertyValue(v)]),base:{background:cs.background,borderRadius:cs.borderRadius,boxShadow:luce?'none':cs.boxShadow,pinta:cs.backgroundImage!=='none'||!/, 0\)$|transparent/.test(cs.backgroundColor)||(!luce&&cs.boxShadow!=='none')}} }
 const cajaDe=e=>{ const esc=window.__synthViewTransform.scale, a=inner.getBoundingClientRect(), b=e.getBoundingClientRect(); return [(b.left-a.left)/esc,(b.top-a.top)/esc,b.width/esc,b.height/esc] };
 function sitio({k,lado}){ const esc=window.__synthViewTransform.scale, a=inner.getBoundingClientRect(), b=k.getBoundingClientRect(); if(!lado||!b.width) return null; const e=b.width/esc/lado, q=ancla(k).getBoundingClientRect(), fr=z=>V.recto?0:z-Math.floor(z);
  return {fx:fr((b.left-q.left)/esc/e),fy:fr((b.top-q.top)/esc/e),x:(b.left-a.left)/esc,y:(b.top-a.top)/esc,e} }
 // La luz, en cada pieza suelta (se pinta dentro de ella y no pide capa), nunca en lo que lleva dentro la que gira
 function ilumina(e,cg){ for(const h of [...e.children]) if(h!==cg&&h.contains(cg)) ilumina(h,cg); else h.classList.add('pin1c-l') }
 function pon(g,{k,lado,alto,v,velo,base}){
  const cl=k.cloneNode(true); cl.removeAttribute('id'); cl.querySelectorAll('[id]').forEach(q=>q.removeAttribute('id')); cl.classList.remove('glow-flash','is-tooltip-active');
  cl.style.cssText+=`;width:${lado}px;height:${alto}px;transform:none`; const st=document.createElement('div'); st.className='pin1c-sitio'; for(const [n,t] of v) if(t) cl.style.setProperty(n,t);
  const cg=cl.querySelector(GIRA), f=luzDe(velo); if(base.pinta){ const b=document.createElement('div'); b.className='pin1c-base'; Object.assign(b.style,{background:base.background,borderRadius:base.borderRadius,boxShadow:base.boxShadow}); cl.prepend(b) }
  ilumina(cl,cg); cl.style.setProperty('--pin1c-f',f); st.append(cl); g.el.append(st);
  const p={k,cl,cg,st,g,velo,f,lado,alto,q:cl.querySelector('.vernier-counter'),qq:k.querySelector('.vernier-counter')}; hechos.set(k,p); g.ps.push(p); k.classList.add('pin1c-quieto'); c.pone++;
 }
 // El sitio de las copias de un panel vivo: primero se leen todos y luego se escriben. Se guarda, y solo se repite si el panel ya no está donde estaba
 function coloca(g,caja){
  const ss=g.ps.map(sitio); g.caja=caja; c.recoloca++;
  g.ps.forEach((p,i)=>{ const s=ss[i]; if(!s) return; const {fx,fy,x,y,e}=s; p.e=e; p.grupo=p.lado+'|'+e.toFixed(2); p.en=`translate(${x+p.lado*(e-1)/2}px,${y+p.alto*(e-1)/2}px)`; p.cl.style.left=fx+'px'; p.cl.style.top=fy+'px'; p.st.style.transform=`translate(${x-fx*e}px,${y-fy*e}px) scale(${e})`; gira(p); puestos.set(p.k,p) });
  cuelga(mando,eventos,claves);
 }
 const gira=p=>{ const t=p.k.querySelector(GIRA)?.style.transform; if(p.cg.style.transform!==t) p.cg.style.transform=t; if(p.q&&p.q.textContent!==p.qq.textContent) p.q.textContent=p.qq.textContent };
 function enseña(g){ const a=cajaDe(g.panel); if(!g.caja||a.some((z,i)=>Math.abs(z-g.caja[i])>.05)) coloca(g,a); g.el.hidden=false; g.panel.classList.add('pin1c-con'); g.va=true; c.enseña++ }
 function esconde(g){ if(!g.va) return; g.va=false; g.el.hidden=true; g.panel.classList.remove('pin1c-con'); c.esconde++; for(const q of lamparas.values()) for(const L of q) if(L.p?.g===g){ L.a?.cancel(); L.b?.cancel() } }
 // Lámparas: de cada tamaño, tantas como mandos destellen a la vez en la pieza
 const lamparas=new Map();
 function cuelga(mandoDe,eventos,claves){
  const u=new Map(), max=new Map(), hay=new Map(); for(const p of puestos.values()) hay.set(p.grupo,(hay.get(p.grupo)??0)+1);
  const vivos=new Map(); for(const [t,i] of eventos){ const p=puestos.get(mandoDe(claves[i])); if(!p) continue; if(!vivos.has(p.grupo)) vivos.set(p.grupo,new Map()); const g=vivos.get(p.grupo); g.set(p,t); let n=0; for(const [q,a] of g) if(t-a<DURA+100) n++; else g.delete(q); max.set(p.grupo,Math.max(max.get(p.grupo)??0,n)) }
  for(const p of puestos.values()){ const g=lamparas.get(p.grupo)??[]; lamparas.set(p.grupo,g); if(g.length>=Math.min(hay.get(p.grupo),max.get(p.grupo)??1)) continue;
   const L={f:p.f,p:null}; for(const n of ['oro','cerco']){ const d=L[n]=document.createElement('div'); d.className='pin1c-'+n; d.style.cssText=`width:${p.lado}px;height:${p.alto}px;transform:${p.en} scale(${p.e})`; luces.append(d) } L.oro.style.boxShadow=oroA(p.f); g.push(L); c.lamparas++ }
 }
 const libre=L=>!L.a||L.a.playState==='finished'||L.a.playState==='idle';
 function destella(p){
  if(!p.g.va) return; c.destellos++; const g=lamparas.get(p.grupo); if(!g) return;
  let L=p.L?.p===p?p.L:g.find(libre); if(!L){ c.sinLampara++; L=g.reduce((a,b)=>a.t<b.t?a:b) }
  L.a?.cancel(); L.b?.cancel(); L.p=p; p.L=L; L.t=performance.now(); if(L.f!==p.f){ L.f=p.f; L.oro.style.boxShadow=oroA(p.f) }
  const r=p.lado/2, t=`${p.en} scale(${p.e})`; L.oro.style.transform=L.cerco.style.transform=t;
  p.a=L.a=L.oro.animate([{opacity:1,transform:t},{opacity:0,transform:`${p.en} scale(${p.e*r/(r+SALE)})`}],{duration:DURA,easing:'ease-out'});
  p.as=[L.b=L.cerco.animate([{opacity:1},{opacity:1}],{duration:DURA})];
 }
 function cambiaLuz(velo){ const f=luzDe(velo); let si=0; for(const p of hechos.values()) if(p.velo===velo&&p.f!==f){ si=1; p.f=f; p.cl.style.setProperty('--pin1c-f',f); if(p.L?.p===p&&!libre(p.L)){ p.L.f=f; p.L.oro.style.boxShadow=oroA(f) } } c.luces+=si }
 const r=window._synthApp.sesiones.reproductor, {eventos,claves}=r.sesion, mando=x=>r._mandos.get(x)?.el?.(), cola=[...new Set([...new Set(eventos.map(e=>claves[e[1]]))].map(mando).filter(e=>e?.classList.contains('knob')))];
 const t0=performance.now(); c.cola=cola.length; for(const k of cola){ const q=k.closest('.panel'); if(!q||!inner.contains(q)) continue; let g=grupos.get(q); if(!g){ const el=document.createElement('div'); el.className='pin1c-g'; el.hidden=true; copias.append(el); grupos.set(q,g={panel:q,el,mandos:[],ps:[],caja:null,va:false,hecho:false,lienzo:q.classList.contains('en-lienzo')}) } g.mandos.push(k) }
 // Un solo turno de trabajo, por fotograma: lo primero, enseñar el panel que ha vuelto; si no, hacer copias, antes las de los vivos. Con la página escondida no hay fotogramas: entonces, por tiempo
 let vivo=true, sigue=null, acaba, avisado=false; const despierta=()=>{ if(document.hidden) sigue?.() };
 const turno=f=>{ if(sigue) return; let ya=0; const g=()=>{ if(ya++) return; sigue=null; f() }; sigue=()=>setTimeout(g,0); document.hidden?sigue():requestAnimationFrame(g) };
 const listo=new Promise(ya=>{acaba=ya});
 function trabaja(){ if(!vivo) return; const t=performance.now(), gs=[...grupos.values()], g=gs.find(g=>g.hecho&&!g.va&&!g.lienzo);
  if(g) enseña(g); else { const g=gs.find(g=>!g.hecho&&!g.lienzo)??gs.find(g=>!g.hecho); if(g){ if(!g.cola) g.cola=g.mandos.map(aspecto).filter(a=>a.lado); else { for(const a of g.cola.splice(0,POR)) pon(g,a); g.hecho=!g.cola.length } } }
  c.peorTurno=Math.max(c.peorTurno,Math.round(performance.now()-t)); if(gs.some(g=>!g.hecho||(!g.va&&!g.lienzo))) turno(trabaja); else if(!avisado){ avisado=true; c.ms=Math.round(performance.now()-t0); setTimeout(acaba,300) } }
 turno(trabaja); document.addEventListener('visibilitychange',despierta);
 const o=new MutationObserver(ms=>{ for(const m of ms){ const e=m.target; if(e.classList.contains('panel-velo')){ cambiaLuz(e); continue } if(m.attributeName==='hidden') continue; const g=grupos.get(e); if(g){ const l=e.classList.contains('en-lienzo'); if(l!==g.lienzo){ g.lienzo=l; l?esconde(g):turno(trabaja) } continue } const k=e.closest('.knob'), p=k&&hechos.get(k); if(!p) continue;
   if(m.attributeName==='style'){ if(!e.matches(GIRA)) continue; c.giros++; p.cg.style.transform=e.style.transform; if(p.q) p.q.textContent=p.qq.textContent }
   else if(e===k&&k.classList.contains('glow-flash')&&!(m.oldValue??'').includes('glow-flash')) destella(p);
 }});
 o.observe(inner,{subtree:true,attributes:true,attributeOldValue:true,attributeFilter:['class','style','hidden']});
 const yo=window.__pin1c={c,puestos,hechos,grupos,lamparas,listo,quita(){ if(!vivo) return; vivo=false; acaba(); o.disconnect(); document.removeEventListener('visibilitychange',despierta); for(const k of hechos.keys()) k.classList.remove('pin1c-quieto'); for(const g of grupos.values()) g.panel.classList.remove('pin1c-con');
  setTimeout(()=>{luces.remove();copias.remove();s.remove()},100); if(window.__pin1c===yo) delete window.__pin1c }};
}

/** Las pone mientras suena una sesión, y las quita al parar. */
export function iniciarPerillasDeCerca({ pon = poner, quita = () => window.__pin1c?.quita() } = {}) {
  let puestas = false;
  document.addEventListener('sesion:estado', ({ detail }) => {
    const suena = detail?.estado === 'sonando';
    if (suena === puestas) return;
    puestas = suena;
    if (suena) pon(); else quita();
  });
  // Un panel que sale a su ventana, o vuelve, cambia de sitio: se quitan y se ponen otra vez, sin los que están fuera
  window.addEventListener('pip:opening', () => { if (puestas) quita(); });
  for (const que of ['pip:open', 'pip:close']) window.addEventListener(que, () => { if (puestas) pon(); });
}
