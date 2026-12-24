// Transcripción con Whisper dentro del navegador. Nada se envía a un servidor.
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.6';
env.allowLocalModels = false;
onmessage = async ({ data: { x, modelo } }) => {
  try {
    const bajado = {};
    const progreso = p => {
      if (p.status === 'progress' && p.total) {
        bajado[p.file] = [p.loaded, p.total];
        const v = Object.values(bajado),
          t = v.reduce((s, q) => s + q[1], 0);
        postMessage({ avance: { fase: 'modelo', p: v.reduce((s, q) => s + q[0], 0) / t, mb: Math.round(t / 1e6) } });
      }
    };
    const id = `onnx-community/whisper-${modelo}_timestamped`;
    const crea = (device, dtype) => pipeline('automatic-speech-recognition', id, { device, dtype, progress_callback: progreso });
    let voz,
      gpu = false;
    try {
      gpu = !!(navigator.gpu && (await navigator.gpu.requestAdapter()));
    } catch {}
    try {
      voz = gpu ? await crea('webgpu', { encoder_model: 'fp32', decoder_model_merged: 'q4' }) : null;
    } catch {
      voz = null;
    }
    voz ||= await crea('wasm', 'q8');
    // Se escucha por tramos para mostrar avance real y dar cada uno por separado
    const SR = 16000,
      TR = 28,
      PASO = 24,
      total = x.length / SR,
      pal = [];
    for (let t = 0; t < total; t += PASO) {
      postMessage({ avance: { fase: 'letra', p: Math.min(1, t / total) } });
      const y = x.subarray(t * SR, Math.min(x.length, (t + TR) * SR));
      let e = 0;
      for (let i = 0; i < y.length; i += 7) e += y[i] * y[i];
      if (y.length < SR || Math.sqrt(e / (y.length / 7)) < 0.004) continue;
      const r = await voz(y, { language: 'spanish', task: 'transcribe', return_timestamps: 'word', no_repeat_ngram_size: 8 });
      const corte = pal.length ? pal[pal.length - 1].timestamp[1] : -1;
      for (const c of r.chunks || []) {
        const a = c.timestamp[0] + t,
          z = (c.timestamp[1] ?? c.timestamp[0] + 0.4) + t;
        if (a < corte - 0.1 || (a >= t + PASO + 2 && t + PASO < total)) continue;
        pal.push({ text: c.text, timestamp: [a, z] });
      }
    }
    postMessage({ ok: pal });
  } catch (e) {
    postMessage({ error: String(e?.message || e) });
  }
};
