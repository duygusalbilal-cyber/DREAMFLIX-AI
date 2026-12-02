"""DREAMFLIX AI — dizi replikleri için doğal Türkçe yapay zekâ seslendirme (GitHub Actions'ta çalışır).

Microsoft Edge'in nöral Türkçe seslerini (tr-TR-AhmetNeural, tr-TR-EmelNeural) ücretsiz
`edge-tts` paketiyle kullanır. Her karakter için ton/hız ayarı farklıdır.
Çıktı: assets/voice/<dizi>/e<bölüm>-s<sahne>-l<replik>.mp3 (var olanlar atlanır)
"""
import asyncio, json, os, sys
import edge_tts

SERIES = sys.argv[1] if len(sys.argv) > 1 else "golgedeki-varis"
OUT = f"assets/voice/{SERIES}"
os.makedirs(OUT, exist_ok=True)
s = json.load(open(f"data/series/{SERIES}.json", encoding="utf-8"))

MALE, FEMALE = "tr-TR-AhmetNeural", "tr-TR-EmelNeural"
# karakter → (ses, hız, perde)
DEFAULT = {"anlatici": (MALE, "-6%", "-8Hz")}

def voice_for(who):
    c = s["characters"].get(who, {})
    v = c.get("tts")
    if v:
        return (v.get("voice", MALE), v.get("rate", "+0%"), v.get("pitch", "+0Hz"))
    return DEFAULT.get(who, (MALE, "+0%", "+0Hz"))

# Duyguya göre küçük ayar
TONE = {"aksiyon": (8, 2), "gerilim": (-4, -2), "dram": (-6, -3), "romantik": (-4, 2)}

def adj(base, delta, unit):
    n = int(base.replace(unit, "").replace("+", "")) + delta
    return f"{'+' if n >= 0 else ''}{n}{unit}"

async def main():
    made = 0
    for e in s["episodes"]:
        for si, sc in enumerate(e["scenes"], 1):
            dr, dp = TONE.get(sc.get("mood"), (0, 0))
            for li, line in enumerate(sc["lines"], 1):
                path = f"{OUT}/e{e['n']}-s{si}-l{li}.mp3"
                if os.path.exists(path) and os.path.getsize(path) > 2000:
                    continue
                voice, rate, pitch = voice_for(line["who"])
                for attempt in range(4):
                    try:
                        await edge_tts.Communicate(line["text"], voice, rate=adj(rate, dr, "%"), pitch=adj(pitch, dp, "Hz")).save(path)
                        made += 1
                        print("✓", path)
                        break
                    except Exception as ex:
                        print(f"  deneme {attempt + 1}: {ex}")
                        await asyncio.sleep(3 * (attempt + 1))
    print(f"Bitti: {made} yeni ses dosyası")

asyncio.run(main())
