"""DREAMFLIX AI — dizi sahneleri için AI görsel üretici (GitHub Actions'ta çalışır).

Pollinations.ai'nin anahtarsız ücretsiz görsel uç noktasını kullanır (anonim kullanımda
yaklaşık 15 saniyede 1 istek sınırı vardır, bu yüzden istekler arasında beklenir).
Var olan görseller tekrar üretilmez. Kullanım: python tools/gen_images.py golgedeki-varis
"""
import json, os, sys, time, urllib.parse, urllib.request

SERIES = sys.argv[1] if len(sys.argv) > 1 else "golgedeki-varis"
OUT = f"assets/ai/{SERIES}"
KEY = os.environ.get("POLLINATIONS_KEY", "").strip()
WAIT = 4 if KEY else 17
BUDGET = float(os.environ.get("BUDGET_MIN", "35")) * 60
START = time.time()
os.makedirs(OUT, exist_ok=True)
print("POLLINATIONS_KEY:", "bulundu (anahtarlı mod)" if KEY else "YOK — anonim mod")
s = json.load(open(f"data/series/{SERIES}.json", encoding="utf-8"))

CAM = {"push": "medium close-up", "static": "medium shot", "pan-left": "wide shot", "pan-right": "wide shot",
       "tilt-up": "low angle shot", "shake": "dynamic action shot, motion blur"}
MOOD = {"gerilim": "tense suspenseful", "aksiyon": "intense action", "dram": "emotional dramatic", "romantik": "romantic warm"}
LOOK = "photorealistic cinematic film still, Turkish TV drama, shot on ARRI Alexa, 35mm, shallow depth of field, dramatic lighting, high detail, no text, no watermark"


def scene_prompt(sc):
    who = [k for k in dict.fromkeys(l["who"] for l in sc["lines"]) if k != "anlatici" and "look" in s["characters"][k]]
    looks = "; ".join(s["characters"][k]["look"] for k in who[:2])
    parts = [sc["shot"], s["locations"][sc["loc"]], looks, CAM.get(sc.get("cam"), ""), MOOD.get(sc.get("mood"), "") + " mood", s["style"], LOOK]
    return ", ".join(p for p in parts if p)


def fetch(prompt, path, w, h, seed):
    if os.path.exists(path) and os.path.getsize(path) > 20000:
        print("var:", path)
        return False
    q = urllib.parse.quote(prompt[:1500], safe="")
    params = f"width={w}&height={h}&seed={seed}&model=flux&nologo=true&enhance=false"
    if KEY:  # anahtarlı yeni uç nokta (logosuz, kota hesaba bağlı)
        urls = [f"https://gen.pollinations.ai/image/{q}?{params}", f"https://image.pollinations.ai/prompt/{q}?{params}"]
    else:
        urls = [f"https://image.pollinations.ai/prompt/{q}?{params}"]
    for attempt in range(2 * len(urls)):
        url = urls[attempt % len(urls)]
        try:
            headers = {"User-Agent": "dreamflix-ai-builder/1.0"}
            if KEY:
                headers["Authorization"] = f"Bearer {KEY}"
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=100) as r:
                data = r.read()
                ctype = r.headers.get("content-type", "")
            if not ctype.startswith("image") or len(data) < 20000:
                raise RuntimeError(f"görsel değil: {ctype} {len(data)}B")
            open(path, "wb").write(data)
            print(f"✓ {path} ({len(data)//1024} KB)")
            return True
        except Exception as e:
            print(f"  deneme {attempt + 1} başarısız ({url.split('/')[2]}): {e}")
            time.sleep(WAIT * 2)
    print("✗ üretilemedi:", path)
    return False


jobs = []
hero = s["characters"]["emir"]["look"] + "; " + s["characters"]["defne"]["look"]
jobs.append((f"Dramatic Turkish drama series poster, {hero}, standing close together, Istanbul Bosphorus bridge at night behind them, crimson moon, {s['style']}, {LOOK}", f"{OUT}/poster.jpg", 768, 1152, 7))
jobs.append((f"Cinematic wide key art, {hero}, Istanbul skyline and Bosphorus bridge at night, rain, crimson and teal light, {s['style']}, {LOOK}", f"{OUT}/backdrop.jpg", 1280, 720, 8))
for e in s["episodes"]:
    for i, sc in enumerate(e["scenes"], 1):
        jobs.append((scene_prompt(sc), f"{OUT}/e{e['n']}-s{i}.jpg", 720, 1280, 1000 + e["n"] * 37 + i))

made = 0
fails = 0
for prompt, path, w, h, seed in jobs:
    if time.time() - START > BUDGET:
        print("Süre doldu; kalanlar bir sonraki çalıştırmada üretilecek.")
        break
    if fails >= 4:
        print("Art arda 4 başarısızlık: servis şu an yanıt vermiyor, duruluyor.")
        break
    ok = fetch(prompt, path, w, h, seed)
    if ok:
        made += 1
        fails = 0
        time.sleep(WAIT)
    elif not (os.path.exists(path) and os.path.getsize(path) > 20000):
        fails += 1
print(f"Bitti: {made} yeni görsel, toplam {len(jobs)} iş.")
