# Lo que guarda parpadeo.mjs: python3 parpadeo.py <carpeta> [tope del peor píxel, de serie 3]. ¿Es cada fotograma uno de los sabidos?
# Los que no, a <carpeta>/raros-*.png, con el de antes y el de después. Acaba en 1 si hay alguno.
# Los mandos aparte, para la pantalla, se toman del lienzo y no de su captura: se hace después, y con la máquina cargada
# algunos ya han vuelto a la foto; faltaba entonces una postura sabida y los fotogramas buenos salían por raros (36 en una pasada).
# Las de la foto sí tienen que ser iguales que su lienzo. Si no, o si al leerlo no iban todos aparte, la prueba no vale: acaba en 2.
import glob,json,os,sys
import numpy as np
from PIL import Image
c=sys.argv[1]; TOPE=int(sys.argv[2]) if len(sys.argv)>2 else 3
S=json.load(open(f'{c}/sitios.json')); mal=0
def serie(n,i):
    m=json.load(open(f'{c}/{n}.json'))['mandos'][i]
    return m['cual'],np.frombuffer(open(f'{c}/{n}-{i}.rgba','rb').read(),np.uint8).reshape(-1,m['h'],m['w'],4)[:,::-1,:,:3].astype(np.int16)
def cerca(f,L): # el sabido que más se le parece: por su media
    d=np.abs(L-f); m=d.mean((1,2,3)); j=int(m.argmin()); return j,float(m[j]),int(d[j].max())
def tira(ims,sale):
    ims=[Image.fromarray(x.astype(np.uint8)) for x in ims]; w=max(i.width for i in ims)
    L=Image.new('RGB',((w*3+8)*len(ims),max(i.height for i in ims)*3),'magenta')
    for k,i in enumerate(ims): L.paste(i.resize((i.width*3,i.height*3),0),(k*(w*3+8),0))
    L.save(sale)
sab=sorted(os.path.basename(f)[:-5] for f in glob.glob(f'{c}/sabido-*.json')); vueltas=sorted(os.path.basename(f)[:-5] for f in glob.glob(f'{c}/vuelta-*.json'))
fot={n:np.array(Image.open(f'{c}/{n}.png').convert('RGB')).astype(np.int16) for n in sab}
malas=[]
for n in sab:
    van=json.load(open(f'{c}/{n}.json'))['t'][-1][1]
    if 'aparte' in n and S[0]['clase'].startswith('panel-') and van<len(S): malas.append(f'{n[7:]}: {van} aparte de {len(S)}')
    for i,s in enumerate(S):
        u=serie(n,i)[1][-1]; k=fot[n].shape[1]/1480; x,y=round(s['x']*k),round(s['y']*k); q=fot[n][y:y+u.shape[0],x:x+u.shape[1]]
        if 'aparte' in n: q[:]=u
        elif (d:=int(np.abs(q-u).max()))>TOPE: malas.append(f"{n[7:]}, {s['clase']}: la captura no es su lienzo, {d}")
if malas: print('NO VALE:',' | '.join(malas)); sys.exit(2)
peli=sorted(glob.glob(f'{c}/pelicula/*.png')); H,W=next(iter(fot.values())).shape[:2]
P=[]
if peli:
    con=Image.open(peli[0]).size; print(f'película: {len(peli)} fotogramas de {con[0]}x{con[1]}; las capturas, {W}x{H}')
    P=[np.asarray(Image.open(f).convert('RGB')) for f in peli]
e=con[0]/1480 if peli else 1
if peli and con!=(W,H):
    fot={n:np.asarray(Image.fromarray(v.astype(np.uint8)).resize(con,Image.BOX)).astype(np.int16) for n,v in fot.items()}
print('mando: aparte contra foto, media/peor | lienzo: fotogramas distintos, el que menos se parece a uno sabido, raros | pantalla: lo mismo | brillo, de los sabidos y de la prueba')
for i,s in enumerate(S):
    L=[(n,serie(n,i)[1][-1]) for n in sab]; A=np.stack([x for _,x in L]); nom=[n for n,_ in L]
    par=[np.abs(dict(L)[n]-dict(L)[n.replace('aparte','foto')]) for n in nom if 'aparte' in n]
    F=[(v,k,x) for v in vueltas for k,x in enumerate(serie(v,i)[1])]
    r=[cerca(x,A) for *_,x in F]; raros=[j for j,q in enumerate(r) if q[2]>TOPE]
    b=[round(q[0]*e) for q in((s['x'],),(s['y'],),(s['x']+s['width'],),(s['y']+s['height'],))]
    rec=lambda q:q[b[1]:b[3],b[0]:b[2]].astype(np.int16)
    B=np.stack([rec(fot[n]) for n in sab]); R=[cerca(rec(q),B) for q in P]; rr=[j for j,q in enumerate(R) if q[2]>TOPE]
    mal+=len(raros)+len(rr)
    br=lambda X:f'{min(x.mean() for x in X):.1f}-{max(x.mean() for x in X):.1f}'
    print(f"{s['clase']}: {max(p.mean() for p in par):.2f}/{max(p.max() for p in par)} | {len(F)}, {max(q[1] for q in r):.2f}/{max(q[2] for q in r)}, {len(raros)} | {len(R)}, {max([q[1] for q in R] or [0]):.2f}/{max([q[2] for q in R] or [0])}, {len(rr)} | {br(A)} y {br([x for *_,x in F])}")
    for j in sorted(raros,key=lambda j:-r[j][1])[:2]: tira([F[q][2] for q in(j-1,j,min(j+1,len(F)-1))]+[A[r[j][0]]],f'{c}/raros-lienzo-{i}-{j}.png')
    for j in sorted(rr,key=lambda j:-R[j][1])[:2]: tira([rec(P[q]) for q in(j-1,j,min(j+1,len(P)-1))]+[B[R[j][0]]],f'{c}/raros-pantalla-{i}-{j}.png')
print('raros:',mal); sys.exit(1 if mal else 0)
