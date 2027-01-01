package com.synthigme.prueba;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.zip.GZIPInputStream;

/**
 * La prueba del motor en C++ (motor/android/LEEME.md): adb shell am broadcast -n com.synthigme.motor/com.synthigme.prueba.MotorOrden --ei veces 1, 2 o 3; 0 para.
 * Otra grabación, --es graba nombre: la que se haya dejado, comprimida, en los ficheros de la aplicación. Y --ei desde, quieta, una, carga (prueba.h), rafagas, pista y grandes
 * (jni.cpp). Con --ez sigue true y --ei carga, sube la carga de lo que ya suena.
 */
public class MotorOrden extends BroadcastReceiver {
  static { System.loadLibrary("motor"); }
  static native boolean empezar(byte[] grabacion, int[] pide);
  static native void cargar(int carga);
  static native void parar();

  @Override public void onReceive(Context c, Intent i) {
    if (i.getBooleanExtra("sigue", false)) { cargar(i.getIntExtra("carga", 0)); return; }
    final int veces = i.getIntExtra("veces", 1);
    parar();
    if (veces <= 0) { Log.i("N22a", "{\"que\":\"parada\"}"); return; }
    final String graba = i.getStringExtra("graba");
    try (InputStream e = new GZIPInputStream(graba == null ? c.getAssets().open("organo.grabacion") : new FileInputStream(new File(c.getFilesDir(), graba)))) {
      ByteArrayOutputStream b = new ByteArrayOutputStream(); byte[] t = new byte[65536];
      for (int n; (n = e.read(t)) > 0;) b.write(t, 0, n);
      // En el orden de jni.cpp
      final int[] pide = { veces, i.getBooleanExtra("exclusivo", true) ? 1 : 0, i.getIntExtra("desde", 0), i.getIntExtra("quieta", -1), i.getIntExtra("una", 0), i.getIntExtra("carga", 0), i.getIntExtra("rafagas", 2), i.getIntExtra("pista", 0), i.getIntExtra("grandes", 0) };
      if (!empezar(b.toByteArray(), pide)) Log.e("N22a", "{\"error\":\"no ha empezado\"}");
    } catch (IOException x) { Log.e("N22a", "{\"error\":\"no se puede leer la grabación\"}", x); }
  }
}
