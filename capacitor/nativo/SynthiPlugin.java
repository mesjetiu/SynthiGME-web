package com.synthigme.prueba;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Lo que la página pide a Android (utils/entorno.js): quitar la pantalla de arranque, dejar un fichero en Descargas y compartirlo. Llega a
 * trozos, porque el puente solo pasa texto y una grabación larga no cabe de una vez.
 */
@CapacitorPlugin(name = "Synthi")
public class SynthiPlugin extends Plugin {

    private static final String CARPETA = "SynthiGME";

    @PluginMethod
    public void cargaALaVista(PluginCall call) {
        ((MainActivity) getActivity()).cargaALaVista();
        call.resolve();
    }

    private static class Fichero {
        final Uri uri;
        final OutputStream salida;
        Fichero(Uri uri, OutputStream salida) { this.uri = uri; this.salida = salida; }
    }

    /** Los que se están escribiendo, por su identificador, que es su dirección. */
    private final Map<String, Fichero> abiertos = new ConcurrentHashMap<>();

    /**
     * Por la extensión, y no el tipo que diga la página: si no casan, Android añade otra detrás. Con una que
     * no conoce, «binario» respeta el nombre.
     */
    private static String tipoDe(String nombre) {
        switch (nombre.substring(nombre.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT)) {
            case "json": return "application/json";
            case "wav": return "audio/x-wav";
            case "ogg": return "audio/ogg";
            case "m4a": return "audio/mp4";
            case "webm": return "video/webm";
            default: return "application/octet-stream";
        }
    }

    private ContentResolver ficheros() { return getContext().getContentResolver(); }

    @PluginMethod
    public void empezarFichero(PluginCall call) {
        String nombre = call.getString("nombre", "synthigme");
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            // Sin acceso a Descargas si no es con un permiso para todo: que elija dónde
            Intent donde = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(tipoDe(nombre)).putExtra(Intent.EXTRA_TITLE, nombre);
            try {
                startActivityForResult(call, donde, "elegidoDonde");
            } catch (ActivityNotFoundException e) {
                call.reject("No hay con qué elegir dónde guardarlo", e);
            }
            return;
        }
        ContentValues datos = new ContentValues();
        datos.put(MediaStore.MediaColumns.DISPLAY_NAME, nombre);
        datos.put(MediaStore.MediaColumns.MIME_TYPE, tipoDe(nombre));
        datos.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/" + CARPETA);
        // Hasta acabarlo nadie lo ve; si la aplicación se cierra a medias, Android lo borra a la semana
        datos.put(MediaStore.MediaColumns.IS_PENDING, 1);
        try {
            abrir(call, ficheros().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, datos));
        } catch (RuntimeException e) {
            call.reject("Android no deja crear el fichero", e);
        }
    }

    @ActivityCallback
    private void elegidoDonde(PluginCall call, ActivityResult r) {
        if (call == null) return;
        if (r.getResultCode() != Activity.RESULT_OK || r.getData() == null) call.resolve();
        else abrir(call, r.getData().getData());
    }

    private void abrir(PluginCall call, Uri uri) {
        try {
            OutputStream salida = uri == null ? null : ficheros().openOutputStream(uri);
            if (salida == null) throw new IOException("sin fichero donde escribir");
            abiertos.put(uri.toString(), new Fichero(uri, salida));
            call.resolve(new JSObject().put("id", uri.toString()));
        } catch (IOException | RuntimeException e) {
            if (uri != null) borrar(uri);
            call.reject("No se puede escribir el fichero", e instanceof Exception ? (Exception) e : null);
        }
    }

    @PluginMethod
    public void escribirFichero(PluginCall call) {
        Fichero f = abiertos.get(call.getString("id", ""));
        String datos = call.getString("datos");
        if (f == null || datos == null) { call.reject("No hay ningún fichero a medias"); return; }
        try {
            f.salida.write(Base64.decode(datos, Base64.DEFAULT));
            call.resolve();
        } catch (IOException | IllegalArgumentException e) {
            call.reject("No se ha podido escribir", e);
        }
    }

    @PluginMethod
    public void acabarFichero(PluginCall call) {
        Fichero f = abiertos.get(call.getString("id", ""));
        if (f == null) { call.reject("No hay ningún fichero a medias"); return; }
        boolean enDescargas = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q;
        try {
            f.salida.close();
            if (enDescargas) {
                ContentValues listo = new ContentValues();
                listo.put(MediaStore.MediaColumns.IS_PENDING, 0);
                if (ficheros().update(f.uri, listo, null, null) != 1) throw new IOException("sigue a medias");
            }
            abiertos.remove(f.uri.toString());
            call.resolve(new JSObject().put("nombre", nombreDe(f.uri)).put("enDescargas", enDescargas));
        } catch (IOException | RuntimeException e) {
            call.reject("No se ha podido acabar el fichero", (Exception) e);
        }
    }

    @PluginMethod
    public void tirarFichero(PluginCall call) {
        Fichero f = abiertos.remove(call.getString("id", ""));
        if (f != null) {
            try { f.salida.close(); } catch (IOException e) { /* se borra igual */ }
            borrar(f.uri);
        }
        call.resolve();
    }

    private void borrar(Uri uri) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) ficheros().delete(uri, null, null);
            else DocumentsContract.deleteDocument(ficheros(), uri);
        } catch (IOException | RuntimeException e) {
            android.util.Log.w("SynthiGME", "se queda un fichero a medias: " + uri, e);
        }
    }

    private String nombreDe(Uri uri) {
        try (Cursor c = ficheros().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            return c != null && c.moveToFirst() ? c.getString(0) : uri.getLastPathSegment();
        }
    }

    @PluginMethod
    public void compartirFichero(PluginCall call) {
        try {
            Uri uri = Uri.parse(call.getString("id", ""));
            Intent mandar = new Intent(Intent.ACTION_SEND).setType(ficheros().getType(uri))
                .putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            // Sin esto, la ventana de compartir no puede leerlo ella misma
            mandar.setClipData(ClipData.newRawUri(null, uri));
            getActivity().startActivity(Intent.createChooser(mandar, null));
            call.resolve();
        } catch (RuntimeException e) {
            call.reject("No se ha podido compartir", e);
        }
    }
}
