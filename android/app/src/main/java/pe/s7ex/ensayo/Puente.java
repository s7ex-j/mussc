package pe.s7ex.ensayo;

import android.app.ActivityManager;
import android.content.Context;
import android.os.Build;
import android.os.Process;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;

/** Une la página con el código nativo que escucha la canción. Todo pasa en el teléfono: solo se descargan los modelos. */
final class Puente {
    private static final String WEB = "https://s7ex-j.github.io/sala-de-ensayo/modelos/",
        HF = "https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8/resolve/47ae16ffe8296c615b38407145d645adf5f9e8c0/";
    // nombre, de dónde, tamaño, huella
    private static final String[][] MODELOS = {
        {"voz.onnx", WEB, "19681017", "24cef84aedcd1fe87c0b743ef3370ad34dc1fabf6c9014d6128a75a538c7b668"},
        {"acompanamiento.onnx", WEB, "19681024", "d14cea55793cc531a5875f5f4da08207d1c5ab9292e8e0099a104eecb014fcc0"},
        {"tokens.txt", HF, "93939", "d58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d"},
        {"joiner.int8.onnx", HF, "6355277", "cbd02f3696e9944970111fb439d9c3fd365a80374565f13f2b9c7007d253fc98"},
        {"decoder.int8.onnx", HF, "11845274", "0222a86147299d4dee90edf95b6d13827edb42ad8b7c9cf0b2582f030937c0b5"},
        {"encoder.int8.onnx", HF, "653312901", "269c3819b33395c9a85b68afa6378d76cb52ccb2f38cb9e657285c23e0a1ebe8"},
    };
    private static final String[][] INSTRUMENTOS = {{"seis.onnx", WEB, "59075944", "e671da4e16e305dae122ab6400d8fe5286e76844d34fce4d52b851259e04c1ed"}};
    private final Principal app;
    private final WebView web;
    private final File mod, tmp;
    private final AtomicBoolean ocupado = new AtomicBoolean();
    /** Solo la página principal recibe esta llave: un video incrustado no puede usar el puente. */
    final String llave = java.util.UUID.randomUUID().toString();

    Puente(Principal app, WebView web) {
        this.app = app;
        this.web = web;
        mod = new File(app.getFilesDir(), "modelos");
        tmp = new File(app.getCacheDir(), "oido");
    }

    @JavascriptInterface public void horizontal(boolean si) { app.runOnUiThread(() -> app.horizontal(si)); }

    @JavascriptInterface public void completa(boolean si) { app.runOnUiThread(() -> app.completa(si)); }

    /** Guarda un archivo donde la persona elija. */
    @JavascriptInterface
    public boolean guarda(String k, String nombre, String tipo, String b64) {
        if (!llave.equals(k)) return false;
        try {
            byte[] b = Base64.decode(b64, Base64.DEFAULT);
            app.runOnUiThread(() -> app.guarda(nombre, tipo, b));
            return true;
        } catch (Exception e) { return false; }
    }

    private long faltan(String[][] cuales) {
        long s = 0;
        for (String[] m : cuales) if (new File(mod, m[0]).length() != Long.parseLong(m[2])) s += Long.parseLong(m[2]);
        return s;
    }

    private long memoria() {
        ActivityManager.MemoryInfo i = new ActivityManager.MemoryInfo();
        ((ActivityManager) app.getSystemService(Context.ACTIVITY_SERVICE)).getMemoryInfo(i);
        return i.totalMem;
    }

    @JavascriptInterface
    public String oidoEstado(String k) {
        if (!llave.equals(k)) return "{}";
        boolean ok = Process.is64Bit() && Build.SUPPORTED_64_BIT_ABIS.length > 0 && memoria() > 3_400_000_000L;
        return String.format(Locale.ROOT, "{\"ok\":%b,\"mb\":%d,\"seis\":%d,\"gb\":%.1f,\"libre\":%d,\"ocupado\":%b}", ok, Math.round(faltan(MODELOS) / 1e6), Math.round(faltan(INSTRUMENTOS) / 1e6), memoria() / 1e9, app.getFilesDir().getUsableSpace() / 1_000_000, ocupado.get());
    }

    /** Recibe el audio por partes. pista: «est» (estéreo 44,1 kHz) o «mix» (mono 16 kHz), 16 bits. */
    @JavascriptInterface
    public boolean oidoDato(String k, String pista, boolean primero, String b64) {
        if (!llave.equals(k) || ocupado.get() || !(pista.equals("est") || pista.equals("mix"))) return false;
        tmp.mkdirs();
        File f = new File(tmp, pista + ".s16");
        if (f.length() > 200_000_000L && !primero) return false;
        try (FileOutputStream o = new FileOutputStream(f, !primero)) {
            o.write(Base64.decode(b64, Base64.DEFAULT));
            return true;
        } catch (Exception e) { return false; }
    }

    /** Devuelve por partes el acompañamiento ya separado (mono 11,025 kHz, 16 bits). */
    @JavascriptInterface
    public String oidoLee(String k, int desde, int n) { return lee(k, "aco.s16", desde, n); }

    /** Lo mismo con la voz (mono 44,1 kHz, 16 bits). */
    @JavascriptInterface
    public String oidoVoz(String k, int desde, int n) { return lee(k, "voz44.s16", desde, n); }

    private String lee(String k, String cual, int desde, int n) {
        if (!llave.equals(k) || ocupado.get()) return "";
        try (RandomAccessFile r = new RandomAccessFile(new File(tmp, cual), "r")) {
            r.seek(desde);
            byte[] b = new byte[Math.max(0, Math.min(Math.min(n, 1 << 20), (int) (r.length() - desde)))];
            r.readFully(b);
            return Base64.encodeToString(b, Base64.NO_WRAP);
        } catch (Exception e) { return ""; }
    }

    @JavascriptInterface
    public void oidoLimpia(String k) {
        if (!llave.equals(k) || ocupado.get()) return;
        File[] l = tmp.listFiles();
        if (l != null) for (File f : l) f.delete();
    }

    /** Una de las seis pistas (mono 32 kHz, 16 bits). */
    @JavascriptInterface
    public String oidoPista(String k, int cual, int desde, int n) { return lee(k, "p" + Math.max(0, Math.min(5, cual)) + ".s16", desde, n); }

    private interface Trabajo { String hace(Oido o) throws Exception; }

    /** Separa la voz y saca la letra. */
    @JavascriptInterface
    public boolean oidoCorre(String k) {
        return corre(k, MODELOS, o -> {
            File voz = new File(tmp, "voz.s16");
            o.separa(new File(mod, "voz.onnx"), new File(mod, "acompanamiento.onnx"), new Oido.Pista(new File(tmp, "est.s16")), voz, new File(tmp, "aco.s16"), new File(tmp, "voz44.s16"), this::avisa);
            avisa("letra", 0);
            o.preparaLetra(mod);
            return Oido.json(o.transcribe(new Oido.Pista(new File(tmp, "mix.s16")), new Oido.Pista(voz), this::avisa));
        });
    }

    /** Separa cada instrumento. Devuelve cuánto suena cada pista. */
    @JavascriptInterface
    public boolean oidoSeis(String k) {
        return corre(k, INSTRUMENTOS, o -> {
            File[] p = new File[6];
            for (int i = 0; i < 6; i++) p[i] = new File(tmp, "p" + i + ".s16");
            double[] db = o.seis(new File(mod, "seis.onnx"), new Oido.Pista(new File(tmp, "est.s16")), p, this::avisa);
            return "{\"db\":" + Arrays.toString(db) + "}";
        });
    }

    private boolean corre(String k, String[][] modelos, Trabajo t) {
        if (!llave.equals(k) || !ocupado.compareAndSet(false, true)) return false;
        Thread h = new Thread(() -> {
            String r;
            Oido o = null;
            try {
                baja(modelos);
                o = new Oido(Math.max(2, Math.min(4, Runtime.getRuntime().availableProcessors() - 2)), memoria() < 7_000_000_000L);
                r = "{\"ok\":" + t.hace(o) + "}";
            } catch (Throwable e) {
                android.util.Log.w("Ensayo", "No pude escuchar la canción", e);
                r = "{\"error\":\"" + (e instanceof OutOfMemoryError ? "memoria" : e instanceof java.io.IOException ? "red" : "oido") + "\"}";
            }
            if (o != null) o.cierra();
            ocupado.set(false);
            dile(r);
        }, "oido");
        h.setPriority(Thread.NORM_PRIORITY - 1);
        h.start();
        return true;
    }

    private void dile(String json) { app.runOnUiThread(() -> web.evaluateJavascript("window.__oido&&window.__oido(" + json.replace("\u2028", " ").replace("\u2029", " ") + ")", null)); }

    private long ultimo = 0;
    private void avisa(String fase, double p) { avisa(fase, p, 0); }
    private void avisa(String fase, double p, long mb) {
        long t = System.currentTimeMillis();
        if (p > 0 && p < 1 && t - ultimo < 250) return;
        ultimo = t;
        dile(String.format(Locale.ROOT, "{\"avance\":{\"fase\":\"%s\",\"p\":%.4f,\"mb\":%d}}", fase, p, mb));
    }

    /** Descarga lo que falte, retoma lo que quedó a medias y comprueba la huella de cada archivo. */
    private void baja(String[][] cuales) throws Exception {
        mod.mkdirs();
        long tot = faltan(cuales), van = 0;
        for (String[] m : cuales) {
            File f = new File(mod, m[0]), p = new File(mod, m[0] + ".parte");
            long n = Long.parseLong(m[2]);
            if (f.length() == n) continue;
            for (int vez = 0; ; vez++) {
                try {
                    baja(new URL(m[1] + m[0]), p, n, van, tot);
                    break;
                } catch (java.io.IOException e) {
                    if (vez > 5) throw e;
                    Thread.sleep(1500L * (vez + 1));
                }
            }
            MessageDigest h = MessageDigest.getInstance("SHA-256");
            try (InputStream i = new FileInputStream(p)) {
                byte[] b = new byte[1 << 16];
                for (int q; (q = i.read(b)) > 0; ) h.update(b, 0, q);
            }
            StringBuilder s = new StringBuilder();
            for (byte b : h.digest()) s.append(String.format("%02x", b));
            if (!s.toString().equals(m[3]) || !p.renameTo(f)) {
                p.delete();
                throw new java.io.IOException("huella de " + m[0]);
            }
            van += n;
        }
    }

    private void baja(URL u, File p, long n, long van, long tot) throws Exception {
        long ya = p.length();
        if (ya > n) { p.delete(); ya = 0; }
        if (ya == n) return;
        HttpURLConnection c = null;
        // HttpURLConnection no sigue solo los saltos con «Range» en todos los casos
        for (int i = 0; i < 6; i++) {
            c = (HttpURLConnection) u.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(20000);
            c.setReadTimeout(30000);
            c.setRequestProperty("Accept-Encoding", "identity");
            if (ya > 0) c.setRequestProperty("Range", "bytes=" + ya + "-");
            int r = c.getResponseCode();
            if (r / 100 != 3) break;
            u = new URL(u, c.getHeaderField("Location"));
            c.disconnect();
            if (!u.getProtocol().equals("https")) throw new java.io.IOException("salto");
        }
        int r = c.getResponseCode();
        if (r == 200) ya = 0; else if (r != 206) throw new java.io.IOException("respuesta " + r);
        try (InputStream i = c.getInputStream(); FileOutputStream o = new FileOutputStream(p, ya > 0)) {
            byte[] b = new byte[1 << 16];
            for (int q; (q = i.read(b)) > 0; ) {
                o.write(b, 0, q);
                ya += q;
                if (ya > n) throw new java.io.IOException("tamaño");
                avisa("modelo", (van + ya) / (double) tot, Math.round(tot / 1e6));
            }
        } finally { c.disconnect(); }
        if (ya != n) throw new java.io.IOException("incompleto");
    }
}
