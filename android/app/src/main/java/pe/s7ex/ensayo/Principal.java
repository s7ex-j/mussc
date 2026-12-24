package pe.s7ex.ensayo;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/** Abre la web de Mussc y le entrega lo que otras apps comparten. */
public class Principal extends Activity {
    private static final String HOST = "s7ex-j.github.io";
    private static final String BASE = "https://" + HOST + "/sala-de-ensayo/";
    private WebView web;
    private Puente puente;
    private ValueCallback<Uri[]> archivos;
    private PermissionRequest microfono;
    private Uri audio;

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); // en un ensayo la pantalla no debe apagarse
        web = new WebView(this);
        web.setBackgroundColor(0xff1d1f23);
        setContentView(web);
        if (Build.VERSION.SDK_INT >= 30) {
            web.setOnApplyWindowInsetsListener((v, i) -> {
                android.graphics.Insets b = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                ((android.view.View) v.getParent()).setPadding(b.left, b.top, b.right, b.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        // El atril pide pantalla completa en horizontal
        puente = new Puente(this, web);
        web.addJavascriptInterface(puente, "Equipo");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (!r.isForMainFrame() || HOST.equals(r.getUrl().getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception e) { return true; }
                return true;
            }

            @Override
            public void onPageStarted(WebView v, String u, android.graphics.Bitmap i) {
                if (HOST.equals(Uri.parse(u).getHost())) v.evaluateJavascript("window.__llave='" + puente.llave + "'", null);
            }

            @Override
            public void onPageFinished(WebView v, String u) { onPageStarted(v, u, null); }

            // Si Android cierra el motor web por falta de memoria, se vuelve a abrir en la misma página
            @Override
            public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) {
                recreate();
                return true;
            }

            // Primera vez sin internet: aviso propio que reintenta solo, sin perder el enlace de invitación
            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, android.webkit.WebResourceError e) {
                if (!r.isForMainFrame() || !HOST.equals(r.getUrl().getHost())) return;
                String u = r.getUrl().toString().replace("&", "&amp;").replace("\"", "%22").replace("<", "%3C");
                v.loadDataWithBaseURL(null, "<meta name=viewport content='width=device-width'><meta http-equiv=refresh content=\"5;url=" + u + "\"><body style='background:#1d1f23;color:#f4f5f6;font:18px sans-serif;display:grid;place-content:center;gap:20px;min-height:90vh;margin:0 24px;text-align:center'><b style='font-size:24px'>Sin internet</b><span>La primera vez hace falta conexión para abrir la app. Reintento cada pocos segundos.</span><a style='background:#ffe14d;color:#16181d;padding:14px;border-radius:12px;text-decoration:none;font-weight:bold' href=\"" + u + "\">Reintentar ahora</a>", "text/html", "UTF-8", null);
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return compartido(r);
            }
        });
        // con el service worker activo, algunos pedidos pasan por él y no por el WebViewClient
        android.webkit.ServiceWorkerController.getInstance().setServiceWorkerClient(new android.webkit.ServiceWorkerClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebResourceRequest r) { return compartido(r); }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest p) {
                boolean pide = false;
                for (String x : p.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x)) pide = true;
                if (!pide || !HOST.equals(p.getOrigin().getHost())) { p.deny(); return; }
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) { p.grant(new String[] {PermissionRequest.RESOURCE_AUDIO_CAPTURE}); return; }
                microfono = p;
                requestPermissions(new String[] {Manifest.permission.RECORD_AUDIO}, 2);
            }

            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (archivos != null) archivos.onReceiveValue(null);
                archivos = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try { startActivityForResult(i, 1); } catch (Exception e) { archivos = null; return false; }
                return true;
            }
        });
        if (estado != null) web.restoreState(estado); else if (!recibe(getIntent())) web.loadUrl(BASE);
    }

    @SuppressWarnings("deprecation")
    void horizontal(boolean si) {
        setRequestedOrientation(si ? android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        web.setSystemUiVisibility(si ? android.view.View.SYSTEM_UI_FLAG_FULLSCREEN | android.view.View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | android.view.View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | android.view.View.SYSTEM_UI_FLAG_LAYOUT_STABLE : 0);
    }

    private byte[] porGuardar;

    /** Pregunta dónde guardar un archivo que hizo la página (PDF o MusicXML). */
    @SuppressWarnings("deprecation")
    void guarda(String nombre, String tipo, byte[] datos) {
        porGuardar = datos;
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(tipo).putExtra(Intent.EXTRA_TITLE, nombre);
        try { startActivityForResult(i, 3); } catch (Exception e) { porGuardar = null; }
    }

    @SuppressWarnings("deprecation")
    void completa(boolean si) {
        web.setSystemUiVisibility(si ? android.view.View.SYSTEM_UI_FLAG_FULLSCREEN | android.view.View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | android.view.View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | android.view.View.SYSTEM_UI_FLAG_LAYOUT_STABLE : 0);
    }

    private synchronized WebResourceResponse compartido(WebResourceRequest r) {
        if (audio == null || !HOST.equals(r.getUrl().getHost()) || !String.valueOf(r.getUrl().getPath()).endsWith("/_compartido/audio")) return null;
        try {
            InputStream in = getContentResolver().openInputStream(audio);
            Map<String, String> h = new HashMap<>();
            h.put("X-Nombre", Uri.encode(nombre(audio)));
            return new WebResourceResponse("audio/mpeg", null, 200, "OK", h, in);
        } catch (Exception e) {
            android.util.Log.w("Ensayo", "No pude leer el audio compartido", e);
            return null;
        }
    }

    private String nombre(Uri u) {
        try (Cursor c = getContentResolver().query(u, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0);
        } catch (Exception e) { /* sin nombre */ }
        return "Audio compartido";
    }

    @SuppressWarnings("deprecation")
    private boolean recibe(Intent i) {
        // enlace de invitación a un grupo
        if (i != null && Intent.ACTION_VIEW.equals(i.getAction()) && i.getData() != null && HOST.equals(i.getData().getHost()) && String.valueOf(i.getData().getPath()).startsWith("/sala-de-ensayo")) {
            web.loadUrl(BASE + "?r=" + System.currentTimeMillis() + (i.getData().getEncodedFragment() == null ? "" : "#" + i.getData().getEncodedFragment()));
            return true;
        }
        if (i == null || !Intent.ACTION_SEND.equals(i.getAction())) return false;
        Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM);
        String t = i.getStringExtra(Intent.EXTRA_TEXT);
        String h;
        if (u != null && "content".equals(u.getScheme())) { audio = u; h = "compartido-audio"; } else if (t != null) h = "compartido=" + Uri.encode(t); else return false;
        // «?r» distinto obliga a abrir la página otra vez aunque ya estuviera en ella
        web.loadUrl(BASE + "?r=" + System.currentTimeMillis() + "#" + h);
        return true;
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); recibe(i); }

    @Override
    protected void onActivityResult(int cod, int res, Intent d) {
        super.onActivityResult(cod, res, d);
        if (cod == 3) {
            byte[] b = porGuardar;
            porGuardar = null;
            if (res != RESULT_OK || d == null || d.getData() == null || b == null) return;
            String m = "Guardado";
            try (java.io.OutputStream o = getContentResolver().openOutputStream(d.getData())) { o.write(b); } catch (Exception e) { m = "No se pudo guardar"; }
            android.widget.Toast.makeText(this, m, android.widget.Toast.LENGTH_LONG).show();
            return;
        }
        if (cod != 1 || archivos == null) return;
        archivos.onReceiveValue(res == RESULT_OK && d != null && d.getData() != null ? new Uri[] {d.getData()} : null);
        archivos = null;
    }

    @Override
    public void onRequestPermissionsResult(int cod, String[] ps, int[] rs) {
        if (cod != 2 || microfono == null) return;
        if (rs.length > 0 && rs[0] == PackageManager.PERMISSION_GRANTED) microfono.grant(new String[] {PermissionRequest.RESOURCE_AUDIO_CAPTURE}); else microfono.deny();
        microfono = null;
    }

    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); web.saveState(b); }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }
}
