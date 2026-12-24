# Lo más fuerte que pasa por cada canal de cada tarjeta de Windows, durante unos segundos: para saber por dónde sale el sonido sin
# oírlo. Solo lee los medidores del sistema: no abre ninguna ventana ni toca el volumen. Uso: picos.ps1 [segundos]
param([double]$Seg = 4)
Add-Type -TypeDefinition @"
using System;using System.Runtime.InteropServices;using System.Collections.Generic;
[ComImport,Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]public class MMDE{}
[ComImport,InterfaceType(ComInterfaceType.InterfaceIsIUnknown),Guid("A95664D2-9614-4F35-A746-DE8DB63617E6")]
public interface IMMDE{[PreserveSig]int EnumAudioEndpoints(int flow,int mask,out IMMDC c);}
[ComImport,InterfaceType(ComInterfaceType.InterfaceIsIUnknown),Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E")]
public interface IMMDC{[PreserveSig]int GetCount(out int n);[PreserveSig]int Item(int i,out IMMD d);}
[ComImport,InterfaceType(ComInterfaceType.InterfaceIsIUnknown),Guid("D666063F-1587-4E43-81F1-B948E807363F")]
public interface IMMD{[PreserveSig]int Activate(ref Guid g,int ctx,IntPtr p,[MarshalAs(UnmanagedType.IUnknown)]out object o);[PreserveSig]int OpenPropertyStore(int a,out IPS s);}
[StructLayout(LayoutKind.Sequential)]public struct PK{public Guid f;public int p;}
[StructLayout(LayoutKind.Explicit,Size=24)]public struct PV{[FieldOffset(0)]public short vt;[FieldOffset(8)]public IntPtr p;}
[ComImport,InterfaceType(ComInterfaceType.InterfaceIsIUnknown),Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99")]
public interface IPS{[PreserveSig]int GetCount(out int n);[PreserveSig]int GetAt(int i,out PK k);[PreserveSig]int GetValue(ref PK k,out PV v);}
[ComImport,InterfaceType(ComInterfaceType.InterfaceIsIUnknown),Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064")]
public interface IAMI{[PreserveSig]int GetPeakValue(out float f);[PreserveSig]int GetMeteringChannelCount(out int n);[PreserveSig]int GetChannelsPeakValues(int n,[Out,MarshalAs(UnmanagedType.LPArray,SizeParamIndex=0)]float[] a);}
public class P{public static void Run(double seg,int flow){var e=(IMMDE)(new MMDE());IMMDC c;e.EnumAudioEndpoints(flow,1,out c);int n;c.GetCount(out n);
var ms=new List<IAMI>();var no=new List<string>();var mx=new List<float[]>();
for(int i=0;i<n;i++){IMMD d;c.Item(i,out d);IPS s;d.OpenPropertyStore(0,out s);PK k=new PK();k.f=new Guid("a45c254e-df1c-4efd-8020-67d146a850e0");k.p=14;PV v;s.GetValue(ref k,out v);
Guid g=typeof(IAMI).GUID;object o;if(d.Activate(ref g,23,IntPtr.Zero,out o)!=0)continue;var m=(IAMI)o;int h;m.GetMeteringChannelCount(out h);ms.Add(m);no.Add(Marshal.PtrToStringUni(v.p));mx.Add(new float[h]);}
var t=DateTime.Now;while((DateTime.Now-t).TotalSeconds<seg){for(int i=0;i<ms.Count;i++){var a=new float[mx[i].Length];ms[i].GetChannelsPeakValues(a.Length,a);for(int j=0;j<a.Length;j++)if(a[j]>mx[i][j])mx[i][j]=a[j];}System.Threading.Thread.Sleep(10);}
for(int i=0;i<ms.Count;i++)Console.WriteLine((flow==0?"SALIDA ":"ENTRADA ")+no[i]+": "+String.Join(" ",Array.ConvertAll(mx[i],x=>x.ToString("0.00000",System.Globalization.CultureInfo.InvariantCulture))));}}
"@
[P]::Run($Seg, 0)
[P]::Run($Seg, 1)
