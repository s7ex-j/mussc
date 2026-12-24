package pe.s7ex.ensayo;

import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtSession;
import java.io.File;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.nio.IntBuffer;
import java.nio.LongBuffer;
import java.nio.ShortBuffer;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Lo mismo que js/oido.js, con código nativo para que quepa en un teléfono: separa la voz (Spleeter) y saca la letra con
 * tiempos (Parakeet TDT 0.6B v3). No usa clases de Android, así se puede probar también en una computadora.
 */
final class Oido {
    interface Aviso { void va(String fase, double p); }

    /** Audio de 16 bits en disco: no ocupa la memoria de la app. */
    static final class Pista {
        final ShortBuffer d;
        final int n;

        Pista(File f) throws Exception {
            try (RandomAccessFile r = new RandomAccessFile(f, "r")) {
                d = r.getChannel().map(FileChannel.MapMode.READ_ONLY, 0, r.length() / 2 * 2).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer();
            }
            n = d.capacity();
        }

        float lee(int i) { return i < 0 || i >= n ? 0 : d.get(i) / 32768f; }

        float[] tramo(int a, int b) {
            a = Math.max(0, a);
            b = Math.min(n, b);
            float[] o = new float[Math.max(0, b - a)];
            for (int i = 0; i < o.length; i++) o[i] = d.get(a + i) / 32768f;
            return o;
        }
    }

    static final class Palabra {
        String x;
        double a, z, c;
        Palabra(String x, double a, double z, double c) { this.x = x; this.a = a; this.z = z; this.c = c; }
    }

    // ---- transformada de Fourier en el sitio
    static final class Fourier {
        final int n;
        final float[] cos, sen;
        final int[] rev;

        Fourier(int n) {
            this.n = n;
            cos = new float[n / 2];
            sen = new float[n / 2];
            rev = new int[n];
            int bits = Integer.numberOfTrailingZeros(n);
            for (int i = 0; i < n / 2; i++) {
                cos[i] = (float) Math.cos(2 * Math.PI * i / n);
                sen[i] = (float) Math.sin(2 * Math.PI * i / n);
            }
            for (int i = 0; i < n; i++) rev[i] = Integer.reverse(i) >>> (32 - bits);
        }

        void va(float[] re, float[] im) {
            for (int i = 0; i < n; i++) {
                int j = rev[i];
                if (j > i) {
                    float t = re[i]; re[i] = re[j]; re[j] = t;
                    t = im[i]; im[i] = im[j]; im[j] = t;
                }
            }
            for (int t = 2; t <= n; t *= 2) {
                int h = t / 2, p = n / t;
                for (int i = 0; i < n; i += t)
                    for (int j = 0, k = 0; j < h; j++, k += p) {
                        int a = i + j, b = a + h;
                        float c = cos[k], s = sen[k], tr = re[b] * c + im[b] * s, ti = im[b] * c - re[b] * s;
                        re[b] = re[a] - tr;
                        im[b] = im[a] - ti;
                        re[a] += tr;
                        im[a] += ti;
                    }
            }
        }
    }

    private final OrtEnvironment env = OrtEnvironment.getEnvironment();
    private final int hilos;
    private final boolean justo;

    /** justo: con poca memoria se renuncia a algo de velocidad para no duplicar los pesos del modelo. */
    Oido(int hilos, boolean justo) { this.hilos = hilos; this.justo = justo; }

    private OrtSession abre(File f) throws Exception {
        OrtSession.SessionOptions o = new OrtSession.SessionOptions();
        o.setIntraOpNumThreads(hilos);
        if (justo) o.addConfigEntry("session.disable_prepacking", "1");
        return env.createSession(f.getPath(), o);
    }

    private static FloatBuffer directo(int n) { return ByteBuffer.allocateDirect(n * 4).order(ByteOrder.nativeOrder()).asFloatBuffer(); }

    private OnnxTensor flo(float[] v, long... s) throws Exception {
        FloatBuffer b = directo(v.length);
        b.put(v).flip();
        return OnnxTensor.createTensor(env, b, s);
    }

    private OnnxTensor ent(int v, long... s) throws Exception { return OnnxTensor.createTensor(env, IntBuffer.wrap(new int[] {v}), s); }

    // ---- separación. Entra estéreo intercalado a 44,1 kHz; salen la voz a 16 kHz, el acompañamiento a 11,025 kHz y la voz entera a 44,1 kHz
    void separa(File vozM, File acoM, Pista x, File voz, File aco, File ent, Aviso av) throws Exception {
        final int N = 4096, H = 1024, F = 1024, TR = 512, n = x.n / 2, nf = (n + N + H - 1) / H;
        Fourier f = new Fourier(N);
        float[] win = new float[N], re = new float[N], im = new float[N];
        for (int i = 0; i < N; i++) win[i] = (float) (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
        // solo se guarda la ventana de suma en curso; lo terminado pasa al remuestreador
        float[] sv = new float[N], sa = new float[N];
        try (OrtSession mv = abre(vozM); OrtSession ma = abre(acoM); Muestreo rv = new Muestreo(voz, 44100, 16000); Muestreo ra = new Muestreo(aco, 44100, 11025); java.io.BufferedOutputStream ve = new java.io.BufferedOutputStream(new java.io.FileOutputStream(ent), 1 << 16)) {
            float[][] mr = new float[TR][F], mi = new float[TR][F];
            for (int b = 0; b < nf; b += TR) {
                FloatBuffer e = directo(2 * TR * F);
                for (int k = 0; k < TR; k++) {
                    int ini = (b + k) * H - N + H;
                    boolean hay = b + k < nf;
                    for (int i = 0; i < N; i++) {
                        int j = ini + i;
                        boolean d = hay && j >= 0 && j < n;
                        re[i] = d ? x.d.get(2 * j) / 32768f * win[i] : 0;
                        im[i] = d ? x.d.get(2 * j + 1) / 32768f * win[i] : 0;
                    }
                    if (hay) f.va(re, im);
                    for (int i = 0; i < F; i++) {
                        int j = (N - i) & (N - 1);
                        float lr = (re[i] + re[j]) / 2, li = (im[i] - im[j]) / 2, rr = (im[i] + im[j]) / 2, ri = (re[j] - re[i]) / 2;
                        e.put(k * F + i, (float) Math.sqrt(lr * lr + li * li));
                        e.put((TR + k) * F + i, (float) Math.sqrt(rr * rr + ri * ri));
                        mr[k][i] = (lr + rr) / 2;
                        mi[k][i] = (li + ri) / 2;
                    }
                }
                try (OnnxTensor t = OnnxTensor.createTensor(env, e, new long[] {2, 1, TR, F}); OrtSession.Result qv = mv.run(Map.of("x", t)); OrtSession.Result qa = ma.run(Map.of("x", t))) {
                    FloatBuffer v = ((OnnxTensor) qv.get(0)).getFloatBuffer(), a = ((OnnxTensor) qa.get(0)).getFloatBuffer();
                    for (int k = 0; k < TR && b + k < nf; k++) {
                        Arrays.fill(re, 0);
                        Arrays.fill(im, 0);
                        for (int i = 0; i < F; i++) {
                            int p = k * F + i, q = (TR + k) * F + i;
                            float ev = v.get(p) * v.get(p) + v.get(q) * v.get(q) + 1e-10f, ea = a.get(p) * a.get(p) + a.get(q) * a.get(q) + 1e-10f, m = ev / (ev + ea);
                            float vr = mr[k][i] * m, vi = mi[k][i] * m, ar = mr[k][i] - vr, ai = mi[k][i] - vi;
                            re[i] = vr - ai;
                            im[i] = -(vi + ar);
                            if (i > 0) {
                                re[N - i] = vr + ai;
                                im[N - i] = -(-vi + ar);
                            }
                        }
                        f.va(re, im);
                        for (int i = 0; i < N; i++) {
                            float g = win[i] / (N * 1.5f);
                            sv[i] += re[i] * g;
                            sa[i] -= im[i] * g;
                        }
                        int ini = (b + k) * H - N + H;
                        for (int i = 0; i < H; i++)
                            if (ini + i >= 0 && ini + i < n) {
                                rv.pon(sv[i]);
                                int q = Math.max(-32768, Math.min(32767, Math.round(sv[i] * 32768)));
                                ve.write(q);
                                ve.write(q >> 8);
                                ra.pon(sa[i]);
                            }
                        System.arraycopy(sv, H, sv, 0, N - H);
                        Arrays.fill(sv, N - H, N, 0);
                        System.arraycopy(sa, H, sa, 0, N - H);
                        Arrays.fill(sa, N - H, N, 0);
                    }
                }
                av.va("separar", Math.min(1, (b + TR) / (double) nf));
            }
        }
    }

    /** Baja la frecuencia de muestreo mientras escribe, con un filtro de 48 cruces. */
    static final class Muestreo implements AutoCloseable {
        final java.io.BufferedOutputStream o;
        final double paso, corte;
        final int R;
        final float[] an;
        long lleva = 0, sale = 0;

        Muestreo(File f, int de, int a) throws Exception {
            o = new java.io.BufferedOutputStream(new java.io.FileOutputStream(f), 1 << 16);
            paso = de / (double) a;
            corte = 0.92 / paso;
            R = (int) Math.ceil(24 * paso);
            an = new float[4 * R];
        }

        void pon(float v) throws Exception {
            an[(int) (lleva++ % an.length)] = v;
            while (sale * paso + R < lleva) saca();
        }

        private void saca() throws Exception {
            double c = sale++ * paso, s = 0;
            long a = Math.max(Math.max(0, lleva - an.length), (long) Math.ceil(c - R)), z = Math.min(lleva - 1, (long) Math.floor(c + R));
            for (long i = a; i <= z; i++) {
                double d = i - c, y = Math.PI * d * corte;
                s += an[(int) (i % an.length)] * (Math.abs(y) < 1e-9 ? 1 : Math.sin(y) / y) * (0.5 + 0.5 * Math.cos(Math.PI * d / R));
            }
            int q = (int) Math.max(-32768, Math.min(32767, Math.round(s * corte * 32768)));
            o.write(q);
            o.write(q >> 8);
        }

        @Override public void close() throws Exception {
            while (sale * paso < lleva) saca();
            o.close();
        }
    }

    // ---- letra
    private static final int SR = 16000, NM = 128;
    private final Fourier f512 = new Fourier(512);
    private final float[] ven = new float[400];
    private final int[] desde = new int[NM];
    private final float[][] fil = new float[NM][];
    private OrtSession enc, dec, uni;
    private String[] lista;

    private static double aHz(double m) { return m < 15 ? m * 200 / 3 : 1000 * Math.exp(Math.log(6.4) * (m - 15) / 27); }

    void preparaLetra(File dir) throws Exception {
        for (int i = 0; i < 400; i++) ven[i] = (float) (0.5 - 0.5 * Math.cos(2 * Math.PI * i / 399));
        double tope = 15 + Math.log(8) * 27 / Math.log(6.4);
        for (int m = 0; m < NM; m++) {
            double a = aHz(tope * m / (NM + 1)), b = aHz(tope * (m + 1) / (NM + 1)), c = aHz(tope * (m + 2) / (NM + 1));
            List<Float> l = new ArrayList<>();
            desde[m] = -1;
            for (int k = 0; k <= 256; k++) {
                double h = k * SR / 512.0, v = Math.max(0, Math.min((h - a) / (b - a), (c - h) / (c - b)));
                if (v > 0) {
                    if (desde[m] < 0) desde[m] = k;
                    l.add((float) (v * 2 / (c - a)));
                }
            }
            fil[m] = new float[l.size()];
            for (int i = 0; i < l.size(); i++) fil[m][i] = l.get(i);
        }
        List<String> t = new ArrayList<>();
        for (String s : new String(Files.readAllBytes(new File(dir, "tokens.txt").toPath()), StandardCharsets.UTF_8).split("\n")) if (!s.isEmpty()) t.add(s.substring(0, s.lastIndexOf(' ')));
        lista = t.toArray(new String[0]);
        uni = abre(new File(dir, "joiner.int8.onnx"));
        dec = abre(new File(dir, "decoder.int8.onnx"));
        enc = abre(new File(dir, "encoder.int8.onnx"));
    }

    void cierra() {
        for (OrtSession s : new OrtSession[] {enc, dec, uni}) try { if (s != null) s.close(); } catch (Exception e) { /* ya cerrada */ }
        enc = dec = uni = null;
    }

    private float[] mel(float[] x, int T) {
        float[] o = new float[NM * T], re = new float[512], im = new float[512];
        for (int t = 0; t < T; t++) {
            Arrays.fill(re, 0);
            Arrays.fill(im, 0);
            int ini = t * 160 - 200;
            for (int i = 0; i < 400; i++) {
                int j = ini + i;
                if (j >= 0 && j < x.length) re[i + 56] = (x[j] - (j > 0 ? 0.97f * x[j - 1] : 0)) * ven[i];
            }
            f512.va(re, im);
            for (int m = 0; m < NM; m++) {
                double s = 0;
                for (int i = 0; i < fil[m].length; i++) {
                    int k = desde[m] + i;
                    s += fil[m][i] * (re[k] * re[k] + im[k] * im[k]);
                }
                o[m * T + t] = (float) Math.log(s + Math.pow(2, -24));
            }
        }
        for (int m = 0; m < NM; m++) {
            double s = 0, q = 0;
            for (int t = 0; t < T; t++) s += o[m * T + t];
            s /= T;
            for (int t = 0; t < T; t++) q += (o[m * T + t] - s) * (o[m * T + t] - s);
            q = Math.sqrt(q / Math.max(1, T - 1)) + 1e-5;
            for (int t = 0; t < T; t++) o[m * T + t] = (float) ((o[m * T + t] - s) / q);
        }
        return o;
    }

    private OrtSession.Result deco(int tok, OnnxTensor a, OnnxTensor b) throws Exception {
        try (OnnxTensor t = ent(tok, 1, 1); OnnxTensor l = ent(1, 1)) {
            return dec.run(Map.of("targets", t, "target_length", l, "states.1", a, "onnx::Slice_3", b));
        }
    }

    List<Palabra> oye(float[] x, double ini) throws Exception {
        List<Palabra> pal = new ArrayList<>();
        if (x.length < SR / 2) return pal;
        int T = x.length / 160 + 1, VOC = lista.length;
        float[] E;
        int D, paso, n;
        try (OnnxTensor a = flo(mel(x, T), 1, NM, T); OnnxTensor l = OnnxTensor.createTensor(env, LongBuffer.wrap(new long[] {T}), new long[] {1}); OrtSession.Result r = enc.run(Map.of("audio_signal", a, "length", l))) {
            OnnxTensor s = (OnnxTensor) r.get("outputs").get();
            long[] f = s.getInfo().getShape();
            D = (int) f[1];
            paso = (int) f[2];
            FloatBuffer b = s.getFloatBuffer();
            E = new float[b.remaining()];
            b.get(E);
            n = (int) Math.min(paso, ((OnnxTensor) r.get("encoded_lengths").get()).getLongBuffer().get(0));
        }
        OrtSession.Result d;
        try (OnnxTensor z1 = flo(new float[1280], 2, 1, 640); OnnxTensor z2 = flo(new float[1280], 2, 1, 640)) { d = deco(VOC - 1, z1, z2); }
        int t = 0, seg = 0;
        float[] c = new float[D], l = new float[0];
        try {
            while (t < n) {
                for (int i = 0; i < D; i++) c[i] = E[i * paso + t];
                try (OnnxTensor q = flo(c, 1, D, 1); OrtSession.Result r = uni.run(Map.of("encoder_outputs", q, "decoder_outputs", (OnnxTensor) d.get("outputs").get()))) {
                    FloatBuffer b = ((OnnxTensor) r.get(0)).getFloatBuffer();
                    if (l.length != b.remaining()) l = new float[b.remaining()];
                    b.get(l);
                }
                int k = 0, sal = VOC;
                for (int i = 1; i < VOC; i++) if (l[i] > l[k]) k = i;
                for (int i = VOC + 1; i < l.length; i++) if (l[i] > l[sal]) sal = i;
                sal -= VOC;
                if (k != VOC - 1) {
                    double s = 0, a = ini + t * 0.08, z = a + Math.max(1, sal) * 0.08;
                    for (int i = 0; i < VOC; i++) s += Math.exp(l[i] - l[k]);
                    String x1 = lista[k];
                    if (!(x1.startsWith("<") && x1.endsWith(">"))) {
                        boolean nueva = x1.startsWith("▁") || x1.startsWith(" ");
                        if (nueva || pal.isEmpty()) pal.add(new Palabra(x1.replaceFirst("^[▁ ]+", ""), a, z, 1 / s));
                        else {
                            Palabra u = pal.get(pal.size() - 1);
                            u.x += x1;
                            if (x1.codePoints().anyMatch(Character::isLetterOrDigit)) u.z = z;
                            u.c = Math.min(u.c, 1 / s);
                        }
                    }
                    OrtSession.Result v = d;
                    d = deco(k, (OnnxTensor) v.get("states").get(), (OnnxTensor) v.get("162").get());
                    v.close();
                    if (sal == 0 && ++seg > 8) sal = 1;
                } else if (sal == 0) sal = 1;
                if (sal > 0) seg = 0;
                t += sal;
            }
        } finally { d.close(); }
        pal.removeIf(p -> p.x.codePoints().noneMatch(Character::isLetterOrDigit));
        return pal;
    }

    private List<Palabra> trozo(Pista x, double a, double b) throws Exception {
        a = Math.max(0, a);
        return oye(x.tramo((int) Math.round(a * SR), (int) Math.round(b * SR)), a);
    }

    /** Las mismas tres pasadas que js/oido.js. */
    List<List<List<Palabra>>> transcribe(Pista x, Pista voz, Aviso av) throws Exception {
        double dur = x.n / (double) SR;
        List<List<Palabra>> uno = new ArrayList<>(), dos = new ArrayList<>(), tres = new ArrayList<>();
        List<double[]> fr = new ArrayList<>(), tr = new ArrayList<>();
        for (int t = 0; t < dur; t += 20) {
            if (t > 0 && dur - t < 1.5) break;
            final double lo = t > 0 ? t - 1 : 0, hi = t + 21;
            List<Palabra> w = trozo(x, t - 2, t + 22);
            for (Palabra p : w)
                if (p.a >= t && p.a < t + 20) {
                    double[] u = fr.isEmpty() ? null : fr.get(fr.size() - 1);
                    if (u != null && p.a - u[1] < 0.55) u[1] = p.z; else fr.add(new double[] {p.a, p.z});
                }
            w.removeIf(p -> p.a < lo || p.a >= hi);
            uno.add(w);
            av.va("letra", Math.min(0.5, 0.5 * (t + 20) / dur));
        }
        for (double[] q : fr) {
            double[] u = tr.isEmpty() ? null : tr.get(tr.size() - 1);
            if (u != null && q[1] - u[0] < 17 && q[0] - u[1] < 3.5) u[1] = q[1]; else tr.add(new double[] {q[0], q[1]});
        }
        for (int i = 0; i < tr.size(); i++) {
            double a = tr.get(i)[0], b = tr.get(i)[1];
            double A = Math.max(i > 0 ? (tr.get(i - 1)[1] + a) / 2 : 0, a - 1), B = Math.min(i + 1 < tr.size() ? (tr.get(i + 1)[0] + b) / 2 + 0.2 : dur, b + 1.2);
            for (Pista y : new Pista[] {x, voz}) for (double t = A; t < B - 2 || t == A; t += 20) (y == x ? dos : tres).add(trozo(y, t, Math.min(B, t + 23)));
            av.va("letra", 0.5 + 0.5 * (i + 1) / tr.size());
        }
        return List.of(uno, dos, tres);
    }

    static String json(List<List<List<Palabra>>> r) {
        StringBuilder s = new StringBuilder("[");
        for (List<List<Palabra>> p : r) {
            s.append(s.length() > 1 ? ",[" : "[");
            boolean c1 = false;
            for (List<Palabra> t : p) {
                s.append(c1 ? ",[" : "[");
                c1 = true;
                boolean c2 = false;
                for (Palabra w : t) {
                    s.append(c2 ? "," : "").append("[\"").append(w.x.replace("\\", "\\\\").replace("\"", "\\\"")).append(String.format(Locale.ROOT, "\",%.2f,%.2f,%.3f]", w.a, w.z, w.c));
                    c2 = true;
                }
                s.append(']');
            }
            s.append(']');
        }
        return s.append(']').toString();
    }

    /** Prueba en computadora: carpeta de modelos, audio estéreo 44,1 kHz s16, audio mono 16 kHz s16, carpeta de salida. */
    public static void main(String[] a) throws Exception {
        Oido o = new Oido(Runtime.getRuntime().availableProcessors(), true);
        File m = new File(a[0]), s = new File(a[3]);
        long t = System.nanoTime();
        o.separa(new File(m, "voz.onnx"), new File(m, "acompanamiento.onnx"), new Pista(new File(a[1])), new File(s, "voz.s16"), new File(s, "aco.s16"), new File(s, "voz44.s16"), (f, p) -> {});
        System.out.printf("separa %.1f s%n", (System.nanoTime() - t) / 1e9);
        t = System.nanoTime();
        o.preparaLetra(m);
        String j = json(o.transcribe(new Pista(new File(a[2])), new Pista(new File(s, "voz.s16")), (f, p) -> {}));
        Files.write(new File(s, "letra.json").toPath(), j.getBytes(StandardCharsets.UTF_8));
        System.out.printf("letra %.1f s%n%s%n", (System.nanoTime() - t) / 1e9, j);
        o.cierra();
    }
}
