"""Motor opcional en la nube para Sala de ensayo, en tu propia cuenta de Modal.

Separa la canción en seis pistas (HTDemucs, MIT) y escribe las notas de cada instrumento (Dettato, Apache-2.0).
Solo cobra mientras trabaja. Pasos para instalarlo: nube/README.md
"""

import hmac
import os
import subprocess

import modal

app = modal.App("sala-de-ensayo")
PISTAS = {"drums": "bateria", "bass": "bajo", "other": "otros", "vocals": "voz", "guitar": "guitarra", "piano": "piano"}
TOPE_MB, TOPE_MIN = 60, 12


def baja_modelos():
    from demucs.pretrained import get_model
    from dettato import Dettato

    get_model("htdemucs_6s")
    Dettato.from_pretrained("cpu")


gpu = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("ffmpeg", "libsndfile1")
    .pip_install("torch==2.6.0", "torchaudio==2.6.0", "demucs==4.1.0", "dettato==2.0.1", "numpy<2.3")
    .run_function(baja_modelos)
)
web = modal.Image.debian_slim(python_version="3.12").pip_install("fastapi==0.115.6")


def ffmpeg(entrada: bytes, *args: str) -> bytes:
    r = subprocess.run(["ffmpeg", "-v", "error", *args], input=entrada, capture_output=True)
    if r.returncode:
        raise ValueError("audio")
    return r.stdout


@app.cls(image=gpu, gpu="T4", cpu=2, memory=8192, timeout=900, scaledown_window=20, max_containers=1)
class Motor:
    @modal.enter()
    def abre(self):
        from demucs.pretrained import get_model
        from dettato import Dettato

        self.seis = get_model("htdemucs_6s").cuda().eval()
        self.oye = Dettato.from_pretrained("cuda")

    @modal.method()
    def trabaja(self, audio: bytes) -> dict:
        import numpy as np
        import torch
        from demucs.apply import apply_model

        pcm = ffmpeg(audio, "-i", "pipe:0", "-t", str(TOPE_MIN * 60 + 1), "-ac", "2", "-ar", "44100", "-f", "f32le", "pipe:1")
        x = torch.from_numpy(np.frombuffer(pcm, np.float32).copy()).view(-1, 2).t()
        if x.shape[1] > TOPE_MIN * 60 * 44100:
            raise ValueError("largo")
        m, sd = x.mean(0).mean(), x.mean(0).std() + 1e-8
        with torch.no_grad():
            y = apply_model(self.seis, ((x - m) / sd)[None], device="cuda", overlap=0.25)[0].cpu() * sd + m
        torch.cuda.empty_cache()
        pistas, notas = {}, {}
        for i, n in enumerate(self.seis.sources):
            k, z = PISTAS[n], y[i].mean(0).numpy().astype(np.float32)
            if 20 * np.log10(z.std() / (float(x.mean(0).std()) + 1e-9) + 1e-9) < -32:
                continue
            crudo = ("-f", "f32le", "-ar", "44100", "-ac", "1", "-i", "pipe:0")
            pistas[k] = ffmpeg(z.tobytes(), *crudo, "-c:a", "libopus", "-b:a", "72k", "-f", "ogg", "pipe:1")
            # la batería no tiene notas, y la voz la escribe la app con la letra a la vista
            if k in ("bateria", "voz"):
                continue
            z16 = np.frombuffer(ffmpeg(z.tobytes(), *crudo, "-ar", "16000", "-f", "f32le", "pipe:1"), np.float32).copy()
            r = self.oye.pitched(z16)[0]
            notas[k] = [
                [round(float(a), 3), round(float(max(b - a, 0.05)), 3), int(p)]
                for a, b, p in sorted(zip(r["onset"], r["offset"], r["pitch"]))
            ]
        return {"pistas": pistas, "notas": notas}


@app.function(image=web, secrets=[modal.Secret.from_name("sala-llave", required_keys=["LLAVE"])], max_containers=2)
@modal.asgi_app()
def servicio():
    return hace_web(lambda a: Motor().trabaja.spawn(a).object_id, lambda i: modal.FunctionCall.from_id(i).get(timeout=0))


def hace_web(encarga, consulta):
    """encarga(audio) -> id; consulta(id) -> resultado, o TimeoutError si todavía no termina."""
    from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response
    from fastapi.middleware.cors import CORSMiddleware

    def pasa(x_llave: str = Header("")):
        if not hmac.compare_digest(x_llave.encode(), os.environ["LLAVE"].encode()):
            raise HTTPException(401, "llave")

    def busca(i: str):
        if not i.startswith("fc-") or len(i) > 80:
            raise HTTPException(404, "no existe")
        try:
            return consulta(i)
        except TimeoutError:
            return None
        except Exception as e:  # el trabajo falló: se dice en corto, sin detalles internos
            raise HTTPException(422, str(e) if str(e) in ("audio", "largo") else "fallo") from None

    api = FastAPI(dependencies=[Depends(pasa)], docs_url=None, redoc_url=None, openapi_url=None)
    # la llave va en una cabecera, no en cookies: otra página no puede usar la tuya
    api.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET", "POST"], allow_headers=["*"])

    @api.get("/salud")
    def salud():
        return {"ok": True}

    @api.post("/trabajo")
    async def trabajo(req: Request):
        audio = bytearray()
        async for t in req.stream():
            audio += t
            if len(audio) > TOPE_MB * 1_000_000:
                raise HTTPException(413, "pesa")
        if len(audio) < 1000:
            raise HTTPException(422, "audio")
        return {"id": encarga(bytes(audio))}

    @api.get("/trabajo/{i}")
    def estado(i: str):
        r = busca(i)
        return {"listo": False} if r is None else {"listo": True, "pistas": list(r["pistas"]), "notas": r["notas"]}

    @api.get("/trabajo/{i}/{pista}")
    def pista(i: str, pista: str):
        r = busca(i)
        if not r or pista not in r["pistas"]:
            raise HTTPException(404, "no existe")
        return Response(r["pistas"][pista], media_type="audio/ogg")

    return api
