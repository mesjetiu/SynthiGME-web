# Con lo que guarda mandos_que_giran.mjs (GUARDA=carpeta): python3 mandos_lamina.py <carpeta> <sale.png> : los seis peores; foto, aparte y diferencia (x4 de contraste), a tamaño real y a 4 aumentos
import json,sys
from PIL import Image,ImageChops,ImageDraw
c,sale=sys.argv[1:]; S=json.load(open(f'{c}/sitios.json')); A=[-120,-37,0,64.5,143]
im={(q,a):Image.open(f'{c}/{q}-{a}.png').convert('RGB') for q in('girando','parado') for a in A}
quiero=['panel-3 knob--vernier','panel-4 knob--vernier','panel-3 knob--svg.sgme-osc','panel-2 knob--svg 36','panel-1 knob--svg 65','panel-2 knob--svg 39']
L=Image.new('RGB',(1040,6*190+20),'white'); d=ImageDraw.Draw(L)
for i,t in enumerate(['foto','aparte','dif','foto x4','aparte x4','diferencia x4']): d.text(([10,65,120,190,460,730][i],4),t,fill='black')
for f,k in enumerate(quiero):
    s=next(x for x in S if x['clase'].startswith(k)); r=[round(v*2) for v in(s['x'],s['y'],s['x']+s['width'],s['y']+s['height'])]
    def m(a):
        x=ImageChops.difference(im['girando',a].crop(r),im['parado',a].crop(r)).tobytes(); return sum(x)/len(x)
    a=max(A,key=m); p,g=im['parado',a].crop(r),im['girando',a].crop(r); h=ImageChops.difference(p,g).point(lambda v:min(255,v*4))
    y=20+f*190; d.text((10,y+80),f"{s['clase'][:28]}\n{a} grados, media {m(a):.2f}",fill='black')
    pm,gm=[sum(q.tobytes())/len(q.tobytes()) for q in(p,g)]
    print(k,p.size,a,f'media {m(a):.2f} brillo foto {pm:.2f} aparte {gm:.2f}')
    for j,q in enumerate((p,g,h)):
        L.paste(q,(10+55*j,y+10)); z=q.resize((q.width*4,q.height*4),0); L.paste(z.crop((0,0,260,186)),(190+270*j,y))
L.save(sale); print(L.size)
