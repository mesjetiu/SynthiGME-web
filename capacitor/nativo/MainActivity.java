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
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.lang.ref.WeakReference;

/**
 * La web, casi sin saber que va envuelta. Aquí solo lo que una página no puede hacer: que «atrás» minimice en
 * vez de cerrar, seguir viva con otra app delante y ocupar la pantalla entera. Los ficheros, en SynthiPlugin.
 */
public class MainActivity extends BridgeActivity {

    private static final String TAG = "SynthiGME";
    private static WeakReference<MainActivity> viva = new WeakReference<>(null);
    /** Solo para medir qué pasa sin él: am start … --ez servicio false (en compilaciones de depuración). */
    private boolean conServicio = true;
    /** Ya se ve la pantalla de carga de la página: la del sistema puede irse. */
    private volatile boolean seVe = false;
    /** Lo que el icono de .splash__icon (main.css) queda por encima del centro; lo mide pruebas/dentro.mjs. */
    private static final int SUBE_EL_ICONO_DP = 45;
    /** Si la página no llega a pintarse, que se vea lo que haya. */
    private static final long SIN_PINTAR_MS = 8000;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        SplashScreen delSistema = SplashScreen.installSplashScreen(this);
        long desde = System.currentTimeMillis();
        delSistema.setKeepOnScreenCondition(() -> !seVe && System.currentTimeMillis() - desde < SIN_PINTAR_MS);
        // Se funde con la de la página, que está debajo: el mismo icono, del mismo tamaño, sobre el mismo negro. Allí está
        // más arriba, por el nombre y la barra: sube hasta su sitio mientras tanto
        delSistema.setOnExitAnimationListener(v -> {
            try {
                v.getIconView().animate().translationY(-SUBE_EL_ICONO_DP * getResources().getDisplayMetrics().density).setDuration(200).start();
            } catch (RuntimeException e) { /* Abierta desde la notificación, el sistema no pone icono */ }
            v.getView().animate().alpha(0f).setStartDelay(100).setDuration(250).withEndAction(v::remove).start();
        });
        registerPlugin(SynthiPlugin.class);
        super.onCreate(savedInstanceState);
        if (getBridge() == null) { seVe = true; return; } // Sin WebView: Capacitor enseña su aviso
        viva = new WeakReference<>(this);
        leerAjustes(getIntent());
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                // Primero lo que haya abierto encima, como en cualquier aplicación (app.js)
                getBridge().getWebView().evaluateJavascript("window.synthCerrarElDeEncima?.() === true", cerrado -> {
                    if ("true".equals(cerrado)) return;
                    Log.i(TAG, "atrás: se minimiza");
                    moveTaskToBack(true);
                });
            }
        });
        // Sin este permiso el servicio funciona igual, pero su notificación no se ve
        if (Build.VERSION.SDK_INT >= 33
            && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 71);
        }
    }

    /** Lo dice la página (arranque.js). */
    void cargaALaVista() { seVe = true; }

    /** Pantalla entera, y otra vez al volver de un diálogo del sistema, que las saca. */
    @Override
    public void onWindowFocusChanged(boolean conFoco) {
        super.onWindowFocusChanged(conFoco);
        if (!conFoco) return;
        WindowInsetsControllerCompat barras = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        barras.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        barras.hide(WindowInsetsCompat.Type.systemBars());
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
