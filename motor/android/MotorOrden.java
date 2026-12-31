package com.synthigme.prueba;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.zip.GZIPInputStream;

/** La prueba del motor en C++ (motor/android/LEEME.md): adb shell am broadcast -n com.synthigme.motor/com.synthigme.prueba.MotorOrden --ei veces 1, 2 o 3; 0 para */
public class MotorOrden extends BroadcastReceiver {
  static { System.loadLibrary("motor"); }
  static native boolean empezar(byte[] grabacion, int veces, boolean exclusivo);
  static native void parar();

  @Override public void onReceive(Context c, Intent i) {
    final int veces = i.getIntExtra("veces", 1);
    parar();
    if (veces <= 0) { Log.i("N22a", "{\"que\":\"parada\"}"); return; }
    try (InputStream e = new GZIPInputStream(c.getAssets().open("organo.grabacion"))) {
      ByteArrayOutputStream b = new ByteArrayOutputStream(); byte[] t = new byte[65536];
      for (int n; (n = e.read(t)) > 0;) b.write(t, 0, n);
      if (!empezar(b.toByteArray(), veces, i.getBooleanExtra("exclusivo", true))) Log.e("N22a", "{\"error\":\"no ha empezado\"}");
    } catch (IOException x) { Log.e("N22a", "{\"error\":\"no se puede leer la grabación\"}", x); }
  }
}
