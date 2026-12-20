package com.synthigme.prueba;

import android.Manifest;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import androidx.activity.OnBackPressedCallback;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.lang.ref.WeakReference;

/**
 * La web, sin saber que va envuelta. Aquí solo lo que una página no puede hacer:
 * que «atrás» minimice en vez de cerrar, y seguir viva con otra app delante.
 */
public class MainActivity extends BridgeActivity {

    private static final String TAG = "SynthiGME";
    private static WeakReference<MainActivity> viva = new WeakReference<>(null);
    /** Solo para medir qué pasa sin él: am start … --ez servicio false (en compilaciones de depuración). */
    private boolean conServicio = true;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        viva = new WeakReference<>(this);
        leerAjustes(getIntent());
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                Log.i(TAG, "atrás: se minimiza");
                moveTaskToBack(true);
            }
        });
        // Sin este permiso el servicio funciona igual, pero su notificación no se ve
        if (Build.VERSION.SDK_INT >= 33
            && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 71);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        leerAjustes(intent);
    }

    private void leerAjustes(Intent intent) {
        boolean depuracion = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        if (depuracion && intent != null && intent.hasExtra("servicio")) {
            conServicio = intent.getBooleanExtra("servicio", true);
            Log.i(TAG, "servicio en primer plano: " + conServicio);
        }
    }

    @Override
    public void onPause() {
        // Antes de dejar de verse: desde el fondo, Android ya no deja arrancarlo
        if (conServicio && !isFinishing()) FondoService.arrancar(this);
        super.onPause();
    }

    @Override
    public void onResume() {
        super.onResume();
        FondoService.parar(this);
    }

    /** Desde la notificación: cerrar del todo. */
    static void cerrar() {
        MainActivity a = viva.get();
        if (a != null) a.finishAndRemoveTask();
    }
}
