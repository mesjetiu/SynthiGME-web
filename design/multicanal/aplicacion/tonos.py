import numpy as np,struct,sys
def lee(f):
    b=open(f,'rb').read(); i=b.find(b'data'); d=np.frombuffer(b[i+8:len(b)-(len(b)-i-8)%64],dtype='<f4'); return d.reshape(-1,16)
N=['Out1','Out2','Out3','Out4','Out5','Out6','Out7','Out8','P14L','P14R','P58L','P58R','S1','S2','S3','S4']
x=lee('tonos.wav')[-48000:]; w=np.hanning(48000)[:,None]; X=np.abs(np.fft.rfft(x*w,axis=0))/12000
for c in range(16):
    pk=[f for f in list(range(300,1100,100))+list(range(2000,2400,100)) if X[f,c]>1e-3]
    print(N[c],' '.join(f'{f}:{X[f,c]:.3f}' for f in pk),'max %.3f'%np.abs(x[:,c]).max())
y=lee('continua.wav')[-24000:]; print('continua', [(N[c],round(float(y[:,c].mean()),4),round(float(y[:,c].max()),3),round(float(y[:,c].min()),3)) for c in range(12,16)])
