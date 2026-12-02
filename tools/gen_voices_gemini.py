"""DREAMFLIX AI — Gemini TTS ile insan gibi Türkçe seslendirme (GitHub Actions'ta çalışır).

GEMINI_API_KEY ortam değişkenini kullanır (repo secret). Ücretsiz katmandaki TTS modellerini dener,
kota dolarsa durur; bir sonraki çalıştırma kaldığı yerden devam eder.
Çıktı: assets/voice-gemini/<dizi>/e<b>-s<s>-l<r>.mp3 + index.json
"""
import base64, json, os, subprocess, sys, time, urllib.request, urllib.error

SERIES = sys.argv[1] if len(sys.argv) > 1 else "golgedeki-varis"
KEY = os.environ.get("GEMINI_API_KEY", "").strip()
OUT = f"assets/voice-gemini/{SERIES}"
MODELS = ["gemini-3.8-flash-tts", "gemini-3.1-flash-tts-preview", "gemini-2.5-flash-preview-tts"]
BUDGET = float(os.environ.get("BUDGET_MIN", "25")) * 60
PAUSE = 6.5
START = time.time()
os.makedirs(OUT, exist_ok=True)
print("GEMINI_API_KEY:", "bulundu" if KEY else "YOK")
if not KEY:
    sys.exit(0)

s = json.load(open(f"data/series/{SERIES}.json", encoding="utf-8"))

# Karakter → Gemini hazır sesi + konuşma tarzı
VOICES = {
    "anlatici": ("Charon", "a deep, calm cinematic narrator, slightly mysterious"),
    "emir": ("Orus", "a 28-year-old man, determined and intense, with suppressed anger"),
    "defne": ("Sulafat", "a 26-year-old woman, warm, intelligent and confident"),
    "haldun": ("Algenib", "a 58-year-old powerful mafia boss, slow, gravelly and menacing"),
    "nuri": ("Enceladus", "a 66-year-old tired, emotional old mechanic, soft and breathy"),
    "kartal": ("Alnilam", "a cold, threatening enforcer, sharp and controlled"),
}
MOOD = {"gerilim": "tense and suspenseful", "aksiyon": "urgent and energetic", "dram": "emotional and heavy",
        "romantik": "soft and romantic"}


def tts(model, voice, prompt):
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    body = {"contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"responseModalities": ["AUDIO"],
                                 "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice}}}}}
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST",
                                 headers={"Content-Type": "application/json", "x-goog-api-key": KEY})
    with urllib.request.urlopen(req, timeout=120) as r:
        data = json.load(r)
    part = data["candidates"][0]["content"]["parts"][0]["inlineData"]
    return base64.b64decode(part["data"]), part.get("mimeType", "")


def save_mp3(pcm, mime, path):
    rate = "24000"
    if "rate=" in mime:
        rate = mime.split("rate=")[1].split(";")[0]
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "s16le", "-ar", rate, "-ac", "1", "-i", "pipe:0",
                    "-af", "silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse",
                    "-b:a", "64k", path], input=pcm, check=True)


model_i = 0
made = 0
fails429 = 0
stop = False
for e in s["episodes"]:
    for si, sc in enumerate(e["scenes"], 1):
        for li, line in enumerate(sc["lines"], 1):
            if stop:
                break
            path = f"{OUT}/e{e['n']}-s{si}-l{li}.mp3"
            if os.path.exists(path) and os.path.getsize(path) > 2000:
                continue
            if time.time() - START > BUDGET:
                print("Süre doldu; kalanlar sonraki çalıştırmada.")
                stop = True
                break
            voice, persona = VOICES.get(line["who"], VOICES["anlatici"])
            # Yalnızca Türkçe replik gönderilir (yönergeler sesli okunmasın diye); karakteri ses seçimi belirler
            prompt = line["text"]
            while model_i < len(MODELS):
                if time.time() - START > BUDGET:
                    stop = True
                    break
                try:
                    pcm, mime = tts(MODELS[model_i], voice, prompt)
                    save_mp3(pcm, mime, path)
                    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
                                               capture_output=True, text=True).stdout or 0)
                    limit = len(line["text"]) / 7 + 4
                    if dur > limit:  # metinden fazlası okunmuş olabilir → kullanma
                        print(f"  ✗ süre şüpheli ({dur:.1f}s > {limit:.1f}s), silindi: {path}")
                        os.remove(path)
                        time.sleep(PAUSE)
                        break
                    made += 1
                    fails429 = 0
                    print(f"✓ {path} [{MODELS[model_i]}/{voice}]")
                    time.sleep(PAUSE)
                    break
                except urllib.error.HTTPError as ex:
                    msg = ex.read().decode(errors="ignore")[:200]
                    print(f"  {MODELS[model_i]} → HTTP {ex.code}: {msg}")
                    if ex.code in (404, 400, 403):
                        model_i += 1  # bu model yok/izin yok → sıradaki
                    elif ex.code == 429:
                        fails429 += 1
                        if fails429 >= 3 or "quota" in msg.lower():
                            print(f"  {MODELS[model_i]} kotası doldu → sonraki model")
                            model_i += 1
                            fails429 = 0
                        else:
                            time.sleep(30)
                    else:
                        time.sleep(10)
                except Exception as ex:
                    print("  hata:", ex)
                    time.sleep(10)
                    break
            if model_i >= len(MODELS):
                print("Tüm modellerin kotası doldu; yarın devam edilecek.")
                stop = True

files = sorted(f for f in os.listdir(OUT) if f.endswith(".mp3"))
json.dump(files, open(f"{OUT}/index.json", "w"))
print(f"Bitti: {made} yeni, toplam {len(files)} Gemini ses dosyası.")
