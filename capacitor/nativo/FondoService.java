package com.synthigme.prueba;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.IBinder;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

/**
 * No hace nada: existe para que Android no congele la aplicación mientras hay otra
 * delante. Solo corre entonces; su notificación vuelve al Synthi o lo cierra.
 */
public class FondoService extends Service {

    private static final String TAG = "SynthiGME";
    private static final String CANAL = "fondo";
    private static final String CERRAR = "com.synthigme.prueba.CERRAR";
    private static final int ID = 1;

    static void arrancar(Context c) {
        try {
            ContextCompat.startForegroundService(c, new Intent(c, FondoService.class));
        } catch (RuntimeException e) {
            Log.e(TAG, "el servicio en primer plano no arranca", e);
        }
    }

    static void parar(Context c) {
        c.stopService(new Intent(c, FondoService.class));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && CERRAR.equals(intent.getAction())) {
            MainActivity.cerrar();
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        }
        getSystemService(NotificationManager.class).createNotificationChannel(
            new NotificationChannel(CANAL, "Sonando de fondo", NotificationManager.IMPORTANCE_LOW));
        PendingIntent volver = PendingIntent.getActivity(this, 0,
            getPackageManager().getLaunchIntentForPackage(getPackageName()), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent cerrar = PendingIntent.getService(this, 0,
            new Intent(this, FondoService.class).setAction(CERRAR), PendingIntent.FLAG_IMMUTABLE);
        Notification aviso = new NotificationCompat.Builder(this, CANAL)
            .setSmallIcon(R.drawable.ic_fondo)
            .setContentTitle("SynthiGME sigue en marcha")
            .setContentText("Toca para volver")
            .setContentIntent(volver)
            .addAction(0, "Cerrar", cerrar)
            .setOngoing(true)
            .build();
        ServiceCompat.startForeground(this, ID, aviso, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        Log.i(TAG, "servicio en primer plano en marcha");
        return START_NOT_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
