# Lo que tarda de verdad el sonido en un Windows: saca un ruido conocido por una salida, graba una entrada, y apunta con el reloj de alta resolución (QPC)
# cuándo se pidió, cuándo se grabó cada muestra y cuándo llegó. No calcula nada: eso, en vuelta.py. Vale con un cable o con lo que se cuele dentro de la tarjeta.
#   vuelta.ps1 info                                       los formatos y los bloques que admite cada tarjeta
#   vuelta.ps1 mide <prefijo> [-Salida 'OUT 1-2'] [-Entrada 'IN 1-4'] [-Seg 20] [-Nivel 0.0003] [-Modo normal|cliente3|exclusivo|nada] [-Bloque 256] [-Reloj 9555]
# Con `-BloqueEntrada 144`, la entrada también en exclusivo y corta: es como se sabe cuánto de la vuelta es de la entrada.
# Con `-Modo nada` solo graba y da la hora por http (`-Reloj`): quien suena es un navegador (vuelta.mjs). Deja <prefijo>.f32 (la entrada), .paq (la hora de cada paquete) y .txt.
param([string]$Que = 'info', [string]$Prefijo = '', [string]$Salida = 'OUT 1-2', [string]$Entrada = 'IN 1-4', [double]$Seg = 20, [double]$Nivel = 0.0003,
  [string]$Modo = 'normal', [int]$Bloque = 0, [int]$Reloj = 0, [int]$BloqueEntrada = 0)
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -TypeDefinition @"
using System;using System.IO;using System.Net;using System.Net.Sockets;using System.Text;using System.Threading;using System.Diagnostics;using System.Globalization;
using System.Collections.Generic;using System.Runtime.InteropServices;
[ComImport,Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]public class VEnum{}
[ComImport,InterfaceType(ComInterfaceType.InterfaceIsIUnknown),Guid("A95664D2-9614-4F35-A746-DE8DB63617E6")]
public interface IVEnum{[PreserveSig]int EnumAudioEndpoints(int flow,int mask,out IVCol c);}
[ComImport,InterfaceType(ComInterfaceType.InterfaceIsIUnknown),Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E")]
public interface IVCol{[PreserveSig]int GetCount(out int n);[PreserveSig]int Item(int i,out IVDev d);}
[ComImport,InterfaceType(ComInterfaceType.InterfaceIsIUnknown),Guid("D666063F-1587-4E43-81F1-B948E807363F")]
public interface IVDev{[PreserveSig]int Activate(ref Guid g,int ctx,IntPtr p,[MarshalAs(UnmanagedType.IUnknown)]out object o);[PreserveSig]int OpenPropertyStore(int a,out IVProp s);}
[StructLayout(LayoutKind.Sequential)]public struct VK{public Guid f;public int p;}
[StructLayout(LayoutKind.Explicit,Size=24)]public struct VV{[FieldOffset(0)]public short vt;[FieldOffset(8)]public IntPtr p;}
[ComImport,InterfaceType(ComInterfaceType.InterfaceIsIUnknown),Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99")]
public interface IVProp{[PreserveSig]int GetCount(out int n);[PreserveSig]int GetAt(int i,out VK k);[PreserveSig]int GetValue(ref VK k,out VV v);}
[ComImport,InterfaceType(ComInterfaceType.InterfaceIsIUnknown),Guid("7ED4EE07-8E67-4CD4-8C1A-2B7A5987AD42")]
public interface IVClient{
 [PreserveSig]int Initialize(int share,int flags,long dur,long per,IntPtr fmt,IntPtr ses);[PreserveSig]int GetBufferSize(out int n);[PreserveSig]int GetStreamLatency(out long l);
 [PreserveSig]int GetCurrentPadding(out int n);[PreserveSig]int IsFormatSupported(int share,IntPtr fmt,IntPtr closest);[PreserveSig]int GetMixFormat(out IntPtr fmt);
 [PreserveSig]int GetDevicePeriod(out long def,out long min);[PreserveSig]int Start();[PreserveSig]int Stop();[PreserveSig]int Reset();[PreserveSig]int SetEventHandle(IntPtr h);
 [PreserveSig]int GetService(ref Guid g,[MarshalAs(UnmanagedType.IUnknown)]out object o);
 [PreserveSig]int IsOffloadCapable(int c,out int b);[PreserveSig]int SetClientProperties(IntPtr p);[PreserveSig]int GetBufferSizeLimits(IntPtr f,int e,out long a,out long b);
 [PreserveSig]int GetSharedModeEnginePeriod(IntPtr fmt,out int def,out int fund,out int min,out int max);[PreserveSig]int GetCurrentSharedModeEnginePeriod(out IntPtr f,out int n);
 [PreserveSig]int InitializeSharedAudioStream(int flags,int per,IntPtr fmt,IntPtr ses);}
[ComImport,InterfaceType(ComInterfaceType.InterfaceIsIUnknown),Guid("F294ACFC-3146-4483-A7BF-ADDCA7C260E2")]
public interface IVRender{[PreserveSig]int GetBuffer(int n,out IntPtr p);[PreserveSig]int ReleaseBuffer(int n,int fl);}
[ComImport,InterfaceType(ComInterfaceType.InterfaceIsIUnknown),Guid("C8ADBD64-E71E-48a0-A4DE-185C395CD317")]
public interface IVCapture{[PreserveSig]int GetBuffer(out IntPtr p,out int n,out int fl,out long pos,out long qpc);[PreserveSig]int ReleaseBuffer(int n);[PreserveSig]int GetNextPacketSize(out int n);}
[ComImport,InterfaceType(ComInterfaceType.InterfaceIsIUnknown),Guid("CD63314F-3FBA-4a1b-812C-EF96358728E7")]
public interface IVClock{[PreserveSig]int GetFrequency(out long f);[PreserveSig]int GetPosition(out long p,out long q);}
public class Vuelta{
 [DllImport("avrt.dll",CharSet=CharSet.Unicode)]static extern IntPtr AvSetMmThreadCharacteristicsW(string n,ref int i);
 static CultureInfo CI=CultureInfo.InvariantCulture;
 public static long Ahora(){return (long)(Stopwatch.GetTimestamp()*(1e7/Stopwatch.Frequency));}
 static List<string> txt=new List<string>();static void Di(string s){lock(txt)txt.Add(s);}
 static void Ok(int hr,string q){if(hr<0)throw new Exception(q+" 0x"+hr.ToString("X8"));}
 static IVClient Cliente(int flow,string nombre,out string cual){var e=(IVEnum)(new VEnum());IVCol c;e.EnumAudioEndpoints(flow,1,out c);int n;c.GetCount(out n);
  for(int i=0;i<n;i++){IVDev d;c.Item(i,out d);string s=Nombre(d);if(!s.Contains(nombre))continue;cual=s;Guid g=typeof(IVClient).GUID;object o;Ok(d.Activate(ref g,23,IntPtr.Zero,out o),"Activate");return (IVClient)o;}
  throw new Exception("no hay "+nombre);}
 static string Nombre(IVDev d){IVProp s;d.OpenPropertyStore(0,out s);VK k=new VK();k.f=new Guid("a45c254e-df1c-4efd-8020-67d146a850e0");k.p=14;VV v;s.GetValue(ref k,out v);return Marshal.PtrToStringUni(v.p);}
 static object Servicio(IVClient c,Type t){Guid g=t.GUID;object o;Ok(c.GetService(ref g,out o),"GetService "+t.Name);return o;}
 static string Fmt(IntPtr f){return Marshal.ReadInt16(f,2)+" can, "+Marshal.ReadInt32(f,4)+" Hz, "+Marshal.ReadInt16(f,14)+" bits, tag "+(ushort)Marshal.ReadInt16(f,0);}
 // WAVEFORMATEXTENSIBLE entero (tag 0xFFFE): bits del hueco, bits que valen, coma flotante o no
 static IntPtr Formato(int can,int hz,int bits,int valen,bool coma){IntPtr f=Marshal.AllocHGlobal(40);int ba=can*bits/8;Marshal.WriteInt16(f,0,unchecked((short)0xFFFE));Marshal.WriteInt16(f,2,(short)can);
  Marshal.WriteInt32(f,4,hz);Marshal.WriteInt32(f,8,hz*ba);Marshal.WriteInt16(f,12,(short)ba);Marshal.WriteInt16(f,14,(short)bits);Marshal.WriteInt16(f,16,22);Marshal.WriteInt16(f,18,(short)valen);
  Marshal.WriteInt32(f,20,can==2?3:0x33);Marshal.Copy(new Guid(coma?"00000003-0000-0010-8000-00aa00389b71":"00000001-0000-0010-8000-00aa00389b71").ToByteArray(),0,new IntPtr(f.ToInt64()+24),16);return f;}
 public static void Info(){Exception fallo=null;var th=new Thread(()=>{try{for(int flow=0;flow<2;flow++){var e=(IVEnum)(new VEnum());IVCol c;e.EnumAudioEndpoints(flow,1,out c);int n;c.GetCount(out n);
  for(int i=0;i<n;i++){IVDev d;c.Item(i,out d);Guid g=typeof(IVClient).GUID;object o;string s=(flow==0?"SALIDA ":"ENTRADA ")+Nombre(d)+": ";if(d.Activate(ref g,23,IntPtr.Zero,out o)<0){Console.WriteLine(s+"no se abre");continue;}
   var cl=(IVClient)o;IntPtr f;cl.GetMixFormat(out f);long df,mn;cl.GetDevicePeriod(out df,out mn);int a,b,m,x;int hr=cl.GetSharedModeEnginePeriod(f,out a,out b,out m,out x);
   s+=Fmt(f)+"; periodo "+(df/1e4).ToString(CI)+" ms, minimo exclusivo "+(mn/1e4).ToString(CI)+"; compartido (IAudioClient3) "+(hr<0?"0x"+hr.ToString("X8"):"de fabrica "+a+", paso "+b+", minimo "+m+", maximo "+x);
   int can=Marshal.ReadInt16(f,2);if(can<=4){s+="; exclusivo a 48000:";int[][] pr={new[]{32,32,1},new[]{32,24,0},new[]{32,32,0},new[]{24,24,0},new[]{16,16,0}};
    foreach(var p in pr)if(cl.IsFormatSupported(1,Formato(can,48000,p[0],p[1],p[2]==1),IntPtr.Zero)==0)s+=" "+(p[2]==1?"coma":p[1]+"en"+p[0]);}
   Console.WriteLine(s);}}}catch(Exception ex){fallo=ex;}});th.SetApartmentState(ApartmentState.MTA);th.Start();th.Join();if(fallo!=null)throw fallo;}
 // El ruido: +1/-1 de un xorshift32 con semilla 1, 48000 muestras, igual aquí, en vuelta.mjs y en vuelta.py
 static float[] Ruido(){var r=new float[48000];uint x=1;for(int i=0;i<r.Length;i++){x^=x<<13;x^=x>>17;x^=x<<5;r[i]=(x&1)==1?1f:-1f;}return r;}
 static volatile bool fin=false;
 static void Graba(string entrada,string pre,int bloque,ManualResetEvent lista){string cual;var c=Cliente(1,entrada,out cual);IntPtr f;c.GetMixFormat(out f);int can=Marshal.ReadInt16(f,2),bits=32;bool ex=bloque>0;
  if(!ex)Ok(c.Initialize(0,0x40000,0,0,f,IntPtr.Zero),"entrada Initialize");else{int hr=-1;foreach(var p in new[]{new[]{32,24},new[]{16,16}})foreach(int mask in new[]{can==2?3:0x33,0,0xF,0x603}){if(hr==0)break;f=Formato(can,48000,p[0],p[1],false);
    Marshal.WriteInt32(f,20,mask);if(c.IsFormatSupported(1,f,IntPtr.Zero)==0){bits=p[0];hr=0;}}Ok(hr,"formato exclusivo de la entrada");long d=(long)(1e7*bloque/48000+0.5);Ok(c.Initialize(1,0x40000,d,d,f,IntPtr.Zero),"entrada exclusiva");}int bs;c.GetBufferSize(out bs);long lat;c.GetStreamLatency(out lat);var ev=new AutoResetEvent(false);
  Ok(c.SetEventHandle(ev.SafeWaitHandle.DangerousGetHandle()),"evento");var cap=(IVCapture)Servicio(c,typeof(IVCapture));int ti=0;AvSetMmThreadCharacteristicsW("Pro Audio",ref ti);
  Di("entrada "+cual+": "+Fmt(f)+"; bufer "+bs+"; declara "+(lat/1e4).ToString(CI)+" ms");
  using(var w=new FileStream(pre+".f32",FileMode.Create,FileAccess.Write,FileShare.Read,1<<20))using(var q=new StreamWriter(pre+".paq")){c.Start();lista.Set();var b=new byte[bs*can*4];var z=new byte[bs*can*4];
   while(!fin){if(!ev.WaitOne(500))continue;long t=Ahora();int n;bool una=true;while(ex?una:(cap.GetNextPacketSize(out n)>=0&&n>0)){una=false;IntPtr p;int fl;long pos,qpc;if(cap.GetBuffer(out p,out n,out fl,out pos,out qpc)!=0)break;
     if(!ex)Marshal.Copy(p,b,0,n*can*4);else{Marshal.Copy(p,z,0,n*can*bits/8);for(int i=0;i<n*can;i++)Buffer.BlockCopy(new[]{bits==16?BitConverter.ToInt16(z,i*2)/32768f:BitConverter.ToInt32(z,i*4)/2147483648f},0,b,i*4,4);}cap.ReleaseBuffer(n);w.Write(b,0,n*can*4);q.WriteLine(n+" "+pos+" "+qpc+" "+t+" "+fl);}}c.Stop();}}
 static void Saca(string salida,double nivel,string modo,int bloque){string cual;var c=Cliente(0,salida,out cual);IntPtr f;c.GetMixFormat(out f);int can=Marshal.ReadInt16(f,2);int bits=32;bool coma=true;
  if(modo=="normal")Ok(c.Initialize(0,0x40000,0,0,f,IntPtr.Zero),"Initialize");
  else if(modo=="cliente3"){int a,b,m,x;Ok(c.GetSharedModeEnginePeriod(f,out a,out b,out m,out x),"periodo");Ok(c.InitializeSharedAudioStream(0x40000,bloque>0?bloque:m,f,IntPtr.Zero),"cliente3");}
  else{int hr=-1;foreach(var p in new[]{new[]{32,24},new[]{24,24},new[]{16,16}}){f=Formato(can,48000,p[0],p[1],false);if(c.IsFormatSupported(1,f,IntPtr.Zero)==0){bits=p[0];hr=0;break;}}Ok(hr,"formato exclusivo");coma=false;
   long d=(long)(1e7*bloque/48000+0.5);hr=c.Initialize(1,0x40000,d,d,f,IntPtr.Zero);if(hr==unchecked((int)0x88890019)){int n;c.GetBufferSize(out n);Di("bloque alineado "+n);d=(long)(1e7*n/48000+0.5);c=Cliente(0,salida,out cual);hr=c.Initialize(1,0x40000,d,d,f,IntPtr.Zero);}Ok(hr,"exclusivo Initialize");}
  int bs;c.GetBufferSize(out bs);long lat;c.GetStreamLatency(out lat);var ev=new AutoResetEvent(false);Ok(c.SetEventHandle(ev.SafeWaitHandle.DangerousGetHandle()),"evento");
  var r=(IVRender)Servicio(c,typeof(IVRender));var ck=(IVClock)Servicio(c,typeof(IVClock));long fr;ck.GetFrequency(out fr);int ti=0;AvSetMmThreadCharacteristicsW("Pro Audio",ref ti);
  Di("salida "+cual+" ("+modo+"): "+Fmt(f)+"; bufer "+bs+"; declara "+(lat/1e4).ToString(CI)+" ms");
  var ru=Ruido();long escrito=0;bool excl=modo=="exclusivo";int ba=can*bits/8;long ciclo=60137,desde=24000;IntPtr pp;Ok(r.GetBuffer(bs,out pp),"GetBuffer");r.ReleaseBuffer(bs,2);escrito=bs;c.Start();
  while(!fin){if(!ev.WaitOne(500))continue;int pad=0;if(!excl)c.GetCurrentPadding(out pad);int n=bs-pad;if(n<=0)continue;if(r.GetBuffer(n,out pp)!=0)continue;var b=new byte[n*ba];
   for(int i=0;i<n;i++){long t=escrito+i-desde;long k=t<0?-1:t%ciclo;float v=(k>=0&&k<48000)?(float)(ru[k]*nivel):0f;
    if(k==0){long po,q;ck.GetPosition(out po,out q);Di("pide "+Ahora()+" delante "+(pad+i)+" posicion "+(po*48000.0/fr).ToString("0.0",CI)+" a "+q+" muestra "+(escrito+i));}
    for(int h=0;h<can;h++){int o=i*ba+h*bits/8;if(coma)Buffer.BlockCopy(new[]{v},0,b,o,4);else{int e=(int)(v*(bits==16?32767:2147483392));var z=BitConverter.GetBytes(e);if(bits==24){b[o]=z[1];b[o+1]=z[2];b[o+2]=z[3];}else Array.Copy(z,0,b,o,bits/8);}}}
   Marshal.Copy(b,0,pp,b.Length);r.ReleaseBuffer(n,0);escrito+=n;}c.Stop();}
 static void Hora(int puerto){var l=new TcpListener(IPAddress.Loopback,puerto);l.Start();try{while(!fin){if(!l.Pending()){Thread.Sleep(1);continue;}var cl=l.AcceptTcpClient();cl.NoDelay=true;ThreadPool.QueueUserWorkItem(_=>{try{using(cl){cl.ReceiveTimeout=20000;var s=cl.GetStream();var b=new byte[4096];
   while(!fin){int n=s.Read(b,0,b.Length);if(n<=0)break;string t=Ahora().ToString();if(Encoding.ASCII.GetString(b,0,n).StartsWith("GET /pagina"))t="<!doctype html><title>vuelta</title>";
    var o=Encoding.ASCII.GetBytes("HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nCache-Control: no-store\r\nAccess-Control-Allow-Origin: *\r\nContent-Length: "+t.Length+"\r\n\r\n"+t);s.Write(o,0,o.Length);}}}catch{}});}}finally{l.Stop();}}
 public static void Mide(string pre,string salida,string entrada,double seg,double nivel,string modo,int bloque,int reloj,int bloqueEntrada){Exception fallo=null;fin=false;txt.Clear();var lista=new ManualResetEvent(false);var hs=new List<Thread>();
  Action<ThreadStart> va=x=>{var t=new Thread(()=>{try{x();}catch(Exception ex){fallo=ex;lista.Set();}});t.SetApartmentState(ApartmentState.MTA);t.IsBackground=true;t.Priority=ThreadPriority.Highest;hs.Add(t);t.Start();};
  va(()=>Graba(entrada,pre,bloqueEntrada,lista));lista.WaitOne();if(modo!="nada")va(()=>Saca(salida,nivel,modo,bloque));if(reloj>0)va(()=>Hora(reloj));
  var s=Stopwatch.StartNew();while(s.Elapsed.TotalSeconds<seg&&fallo==null&&!File.Exists(pre+".fin"))Thread.Sleep(50);fin=true;foreach(var t in hs)t.Join(3000);File.Delete(pre+".fin");File.WriteAllLines(pre+".txt",txt);if(fallo!=null)throw fallo;}
}
"@
if ($Que -eq 'info') { [Vuelta]::Info() } else { [Vuelta]::Mide($Prefijo, $Salida, $Entrada, $Seg, $Nivel, $Modo, $Bloque, $Reloj, $BloqueEntrada); Get-Content "$Prefijo.txt" }
