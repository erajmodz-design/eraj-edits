"""Where FlashMuz takes music from. Legal first (Jamendo: Creative Commons), YouTube behind the «Больше» button,
links from TikTok / Instagram / YouTube / SoundCloud / VK ... through yt-dlp, recognition through shazamio."""
import asyncio, hashlib, os, re, shutil, tempfile
from dataclasses import dataclass
import aiohttp

JAMENDO_ID = os.environ.get("JAMENDO_CLIENT_ID", "")   # free key from developer.jamendo.com (set on the server, never in chat)
YT_COOKIES = os.environ.get("YT_COOKIES", "")           # optional cookies.txt path if YouTube asks «are you a bot»
URL_RE = re.compile(r"https?://\S+")

@dataclass
class Track:
    src: str        # "jamendo" | "audius" | "yt" | "sc" | "link"
    id: str         # unique inside the source
    title: str
    artist: str
    url: str        # jamendo: direct mp3; yt / link: page url
    dur: int = 0
    img: str = ""   # cover picture url (may be empty)
    genre: str = ""  # for «Для тебя» (Audius genre / Jamendo tag)

    @property
    def key(self): return f"{self.src}:{self.id}"
    @property
    def label(self): return (f"{self.artist} — {self.title}" if self.artist else self.title)[:60]

async def jamendo(query: str = "", tag: str = "", artist: str = "", limit: int = 8, order: str = "popularity_month") -> list[Track]:
    if not JAMENDO_ID: return []
    p = {"client_id": JAMENDO_ID, "format": "json", "limit": limit, "audioformat": "mp32", "order": order, "include": "musicinfo"}
    if query: p["search"] = query
    if tag: p["tags"] = tag
    if artist: p["artist_name"] = artist
    try:
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=15)) as s:
            async with s.get("https://api.jamendo.com/v3.0/tracks/", params=p) as r:
                data = await r.json(content_type=None)
    except Exception:
        return []
    return [Track("jamendo", str(t["id"]), t["name"], t["artist_name"], t.get("audiodownload") or t["audio"], int(t.get("duration", 0)), t.get("album_image") or t.get("image") or "",
                  ((t.get("musicinfo") or {}).get("tags") or {}).get("genres", [""])[0] if ((t.get("musicinfo") or {}).get("tags") or {}).get("genres") else "")
            for t in data.get("results", []) if t.get("audiodownload") or t.get("audio")]

# ---------- Audius (open music platform: lots of phonk / drift from young artists; no key) ----------
AUDIUS_APP = "FlashMuz"
_audius_host = None
_audius_bad: set = set()   # hosts that failed: never picked again until the bot restarts
async def _audius(path: str, **params):
    """GET an Audius API path on a working host (the host list comes from api.audius.co)."""
    global _audius_host
    params["app_name"] = AUDIUS_APP
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=15)) as s:
        if not _audius_host:
            try:
                async with s.get("https://api.audius.co") as r: hosts = (await r.json(content_type=None)).get("data") or []
            except Exception: hosts = []
            import random
            good = [h.rstrip("/") for h in hosts if h.rstrip("/") not in _audius_bad]
            _audius_host = random.choice(good) if good else "https://api.audius.co"
        try:
            async with s.get(_audius_host + path, params=params) as r:
                return (await r.json(content_type=None)).get("data") or []
        except Exception:
            _audius_bad.add(_audius_host); _audius_host = None   # next call picks another host
            return []

AUDIUS_NODES = ["creatornode.audius.co", "creatornode2.audius.co", "creatornode3.audius.co"]

async def same_song_elsewhere(t, skip: set | None = None):
    """The same song (by its name, main artist) on YouTube or SoundCloud, a full track, or None. YouTube first:
    SoundCloud locks label tracks with DRM (owner's test 2026-12-02)."""
    q = f"{main_artist(t.artist)} {music_query(t.title)}".strip()
    found = []
    for r in await asyncio.gather(youtube(q, limit=6), soundcloud(q, limit=6), return_exceptions=True):
        if not isinstance(r, Exception): found += r
    m = [x for x in song_match(found, t.artist, t.title) if x.key != t.key and x.key not in (skip or set())]
    return m[0] if m else None

async def audius_stream(tid: str) -> str:
    """A fresh stream address on a host that answers NOW (a stored one can point to a host that has died)."""
    for _ in range(3):
        data = await _audius(f"/v1/tracks/{tid}")
        if data and _audius_host: return f"{_audius_host}/v1/tracks/{tid}/stream?app_name={AUDIUS_APP}"
    return ""

def _audius_tracks(data, limit):
    out = []
    for t in data:
        if not t.get("id") or t.get("is_streamable") is False: continue
        if (t.get("duration") or 0) > 900: continue
        url = f"{_audius_host}/v1/tracks/{t['id']}/stream?app_name={AUDIUS_APP}"
        out.append(Track("audius", str(t["id"]), t.get("title") or "?", (t.get("user") or {}).get("name") or "", url, int(t.get("duration") or 0),
                         (t.get("artwork") or {}).get("480x480") or (t.get("artwork") or {}).get("150x150") or "", t.get("genre") or ""))
        if len(out) >= limit: break
    return out

async def audius(query: str = "", limit: int = 8, trending: bool = False, genre: str = "") -> list[Track]:
    if trending:
        params = {"time": "week"}
        if genre: params["genre"] = genre
        return _audius_tracks(await _audius("/v1/tracks/trending", **params), limit)
    return _audius_tracks(await _audius("/v1/tracks/search", query=query), limit)

def _yt_opts(extra=None):
    o = {"quiet": True, "no_warnings": True, "noplaylist": True}
    if YT_COOKIES and os.path.exists(YT_COOKIES): o["cookiefile"] = YT_COOKIES
    return {**o, **(extra or {})}

async def youtube(query: str, limit: int = 8) -> list[Track]:
    import yt_dlp
    def run():
        with yt_dlp.YoutubeDL(_yt_opts({"extract_flat": True})) as y:
            return y.extract_info(f"ytsearch{limit}:{query}", download=False).get("entries", [])
    out = []
    for e in await asyncio.to_thread(run):
        if not e or not e.get("id"): continue
        if (e.get("duration") or 0) > 900: continue   # no hour-long mixes
        out.append(Track("yt", e["id"], e.get("title") or "?", e.get("uploader") or e.get("channel") or "", f"https://www.youtube.com/watch?v={e['id']}", int(e.get("duration") or 0),
                         f"https://i.ytimg.com/vi/{e['id']}/mqdefault.jpg"))
    return out

async def soundcloud(query: str, limit: int = 8) -> list[Track]:
    """SoundCloud search through yt-dlp (no API key needed)."""
    import yt_dlp
    def run():
        with yt_dlp.YoutubeDL(_yt_opts({"extract_flat": True})) as y:
            return y.extract_info(f"scsearch{limit}:{query}", download=False).get("entries", [])
    out = []
    for e in await asyncio.to_thread(run):
        u = e and (e.get("webpage_url") or e.get("url"))
        if not u: continue
        tid = str(e.get("id") or hashlib.sha1(u.encode()).hexdigest()[:16])
        thumbs = e.get("thumbnails") or []
        out.append(Track("sc", tid, e.get("title") or "?", e.get("uploader") or "", u, int(e.get("duration") or 0),
                         (thumbs[-1].get("url") if thumbs else "") or e.get("thumbnail") or ""))
    return out

def link_track(url: str) -> Track:
    """A link from TikTok / Instagram / YouTube / ...: YouTube links get their own id, others a hash of the url."""
    m = re.search(r"(?:youtu\.be/|v=|shorts/)([\w-]{11})", url)
    if m: return Track("yt", m.group(1), "Трек по ссылке", "", f"https://www.youtube.com/watch?v={m.group(1)}")
    return Track("link", hashlib.sha1(url.encode()).hexdigest()[:16], "Звук из видео", "", url)

async def download(t: Track) -> tuple[str, Track]:
    """Downloads the track as mp3; returns (path, track with the real title/artist). Caller deletes the folder."""
    global _audius_host
    d = tempfile.mkdtemp(prefix="fm_")
    try:
        if t.src in ("jamendo", "audius"):   # direct mp3 (Audius answers with a redirect, aiohttp follows it)
            path = os.path.join(d, "t.mp3")
            async def fetch(url):
                async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=120)) as s:
                    async with s.get(url) as r:
                        r.raise_for_status()
                        with open(path, "wb") as f:
                            async for chunk in r.content.iter_chunked(1 << 16): f.write(chunk)
            if t.src == "jamendo":
                await fetch(t.url); return path, t
            for attempt in range(3):
                url = await audius_stream(t.id) or t.url
                try:
                    await fetch(url); return path, t
                except aiohttp.ClientResponseError as e:
                    # 2026-12-02: creatornode.audius.co answered 503 - the same signed address often works on another storage node
                    real = str(e.request_info.real_url) if e.request_info else ""
                    if e.status >= 500 and "/tracks/cidstream/" in real:
                        tail = real.split("/tracks/cidstream/", 1)[1]
                        for node in AUDIUS_NODES:
                            if node in real: continue
                            try: await fetch(f"https://{node}/tracks/cidstream/{tail}"); return path, t
                            except Exception: pass
                        break   # the file itself is unavailable: no point asking other API hosts
                    _audius_bad.add(_audius_host); _audius_host = None
                except Exception:
                    _audius_bad.add(_audius_host); _audius_host = None   # this API host failed: try another
            alt = await same_song_elsewhere(t)   # Audius cannot give the file: the same song from SoundCloud / YouTube
            if not alt: raise RuntimeError(f"audius unavailable: {t.key}")
            shutil.rmtree(d, ignore_errors=True)
            p2, _ = await download(alt)
            return p2, t
        import yt_dlp
        def run():
            o = _yt_opts({"format": "bestaudio/best", "outtmpl": os.path.join(d, "t.%(ext)s"), "max_filesize": 60 << 20,
                          "postprocessors": [{"key": "FFmpegExtractAudio", "preferredcodec": "mp3", "preferredquality": "192"}]})
            with yt_dlp.YoutubeDL(o) as y: return y.extract_info(t.url, download=True)
        info = await asyncio.to_thread(run) or {}
        if t.title in ("Трек по ссылке", "Звук из видео"):
            t = Track(t.src, t.id, info.get("track") or info.get("title") or t.title, info.get("artist") or info.get("uploader") or "", t.url, int(info.get("duration") or 0), info.get("thumbnail") or t.img, t.genre)
        return os.path.join(d, "t.mp3"), t
    except Exception:
        shutil.rmtree(d, ignore_errors=True)
        raise

VIDEO_HOSTS = ("tiktok.com", "instagram.com")   # owner 2026-12-03: video download only from TikTok and Instagram
def video_ok(url: str) -> bool:
    return any(h in (url or "").lower() for h in VIDEO_HOSTS)
YT_HOSTS = ("youtube.com", "youtu.be")   # owner 2026-12-03: YouTube video only for the owner himself
def is_yt(url: str) -> bool:
    return any(h in (url or "").lower() for h in YT_HOSTS)

async def yt_qualities(url: str) -> tuple[str, int, list]:
    """Owner-only YouTube menu: title, length and the heights the video really has, each with an approximate size in MB."""
    import yt_dlp
    def run():
        with yt_dlp.YoutubeDL(_yt_opts()) as y: return y.extract_info(url, download=False)
    info = await asyncio.to_thread(run)
    fmts = info.get("formats") or []; dur = info.get("duration") or 0
    def size(f): return f.get("filesize") or f.get("filesize_approx") or ((f.get("tbr") or 0) * 125 * dur)
    audio = max((size(f) for f in fmts if f.get("vcodec") == "none" and f.get("acodec") not in (None, "none")), default=0)
    best = {}
    for f in fmts:
        h = f.get("height")
        if not h or f.get("vcodec") in (None, "none") or h > 2160: continue
        h = min((x for x in (144, 240, 360, 480, 720, 1080, 1440, 2160) if x >= h), default=2160)
        sz = size(f) + (audio if f.get("acodec") in (None, "none") else 0)
        best[h] = max(best.get(h, 0), sz)
    return info.get("title") or "", int(dur), sorted(((h, int(best[h] / 1048576)) for h in best if h >= 240), reverse=True)

async def download_yt(url: str, height: int, progress: dict) -> str:
    """Owner-only: YouTube at the chosen height, any length; progress['p'] = 0..100 while it runs."""
    import yt_dlp
    d = tempfile.mkdtemp(prefix="fy_")
    def hook(x):
        if x.get("status") == "downloading":
            tot = x.get("total_bytes") or x.get("total_bytes_estimate") or 0
            if tot: progress["p"] = int(x.get("downloaded_bytes", 0) * 100 / tot)
        elif x.get("status") == "finished": progress["p"] = 100
    def run():
        o = _yt_opts({"format": f"bv*[height<={height}][ext=mp4]+ba[ext=m4a]/bv*[height<={height}]+ba/b[height<={height}]",
                      "outtmpl": os.path.join(d, "v.%(ext)s"), "merge_output_format": "mp4", "progress_hooks": [hook]})
        with yt_dlp.YoutubeDL(o) as y: y.extract_info(url, download=True)
    try:
        await asyncio.to_thread(run)
        files = [os.path.join(d, f) for f in os.listdir(d) if f.endswith(".mp4")]
        if not files: raise RuntimeError("no mp4 after download")
        return files[0]
    except Exception:
        shutil.rmtree(d, ignore_errors=True); raise

async def download_video(url: str, max_mb: int = 48) -> str:
    """TikTok / Instagram video as mp4 (Telegram bots can send up to 50 MB). Returns the path; caller deletes its folder."""
    import yt_dlp
    d = tempfile.mkdtemp(prefix="fv_")
    def run():
        if is_yt(url):   # YouTube keeps video and sound apart: take the best quality that still fits 50 MB (720p, then lower)
            for h in (720, 480, 360, 240):
                for f in os.listdir(d): os.remove(os.path.join(d, f))
                o = _yt_opts({"format": f"bv*[height<={h}][ext=mp4]+ba[ext=m4a]/b[height<={h}][ext=mp4]/b[height<={h}]",
                              "outtmpl": os.path.join(d, "v.%(ext)s"), "max_filesize": max_mb << 20, "merge_output_format": "mp4"})
                with yt_dlp.YoutubeDL(o) as y: y.extract_info(url, download=True)
                done = [f for f in os.listdir(d) if f.endswith(".mp4") and not f.endswith(".part")]
                if done and os.path.getsize(os.path.join(d, done[0])) <= max_mb << 20: return
            for f in os.listdir(d): os.remove(os.path.join(d, f))
            return
        o = _yt_opts({"format": f"best[ext=mp4][filesize<{max_mb}M]/best[ext=mp4]/best", "outtmpl": os.path.join(d, "v.%(ext)s"),
                      "max_filesize": max_mb << 20, "merge_output_format": "mp4"})
        with yt_dlp.YoutubeDL(o) as y: y.extract_info(url, download=True)
    try:
        await asyncio.to_thread(run)
        files = [os.path.join(d, f) for f in os.listdir(d) if not f.endswith(".part") and (f.endswith(".mp4") or not is_yt(url))]
        if not files: raise RuntimeError("video too big or not available")
        return files[0]
    except Exception:
        shutil.rmtree(d, ignore_errors=True); raise

async def audio_len(path: str) -> float:
    """Length of an audio file in seconds (ffprobe), 0 if unknown."""
    p = await asyncio.create_subprocess_exec("ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path,
                                             stdout=asyncio.subprocess.PIPE)
    out, _ = await p.communicate()
    try: return float(out.decode().strip())
    except ValueError: return 0.0

async def to_wav(src: str, dst: str, seconds: int = 20, start: int = 0, speed: float = 1.0):
    """Any voice / video / audio file -> 16 kHz mono wav (`seconds` from `start`), the format recognition likes best.
    speed != 1 changes tempo AND pitch together, like sped up / slowed edits do (0.8 undoes a 1.25x sped-up song)."""
    af = ["-af", f"aresample=44100,asetrate={int(44100 * speed)},aresample=16000"] if speed != 1.0 else []
    p = await asyncio.create_subprocess_exec("ffmpeg", "-y", "-loglevel", "error", "-ss", str(start), "-i", src, "-t", str(seconds),
                                             "-vn", *af, "-ac", "1", "-ar", "16000", dst)
    await p.wait()
    if p.returncode or not os.path.exists(dst): raise RuntimeError("ffmpeg failed")

async def recognize(path: str) -> tuple[str, str] | None:
    """(artist, title) of the music in an audio file, or None."""
    from shazamio import Shazam
    out = await Shazam().recognize(path)
    tr = (out or {}).get("track")
    return (tr.get("subtitle", ""), tr.get("title", "")) if tr else None

async def recognize_full(path: str) -> dict | None:
    """Shazam result with its own 30-second preview and cover (so «Слушать» always works)."""
    from shazamio import Shazam
    out = await Shazam().recognize(path)
    tr = (out or {}).get("track")
    if not tr: return None
    def find_audio(o):   # the 30-second preview sits somewhere in «hub»: look through the whole answer
        if isinstance(o, str):
            return o if o.startswith("https://") and (".m4a" in o or "audio-ssl" in o or "/preview" in o.lower()) else ""
        if isinstance(o, dict): o = list(o.values())
        if isinstance(o, list):
            for x in o:
                r = find_audio(x)
                if r: return r
        return ""
    preview = find_audio(tr.get("hub") or {}) or find_audio(tr)
    return {"artist": tr.get("subtitle", ""), "title": tr.get("title", ""), "preview": preview,
            "cover": (tr.get("images") or {}).get("coverarthq") or (tr.get("images") or {}).get("coverart") or ""}

async def yt_title(url: str) -> str:
    """Title of a YouTube video through the public oEmbed page (works even when downloads are blocked)."""
    try:
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=10)) as s:
            async with s.get("https://www.youtube.com/oembed", params={"url": url, "format": "json"}) as r:
                d = await r.json(content_type=None)
        return music_query(d.get("title") or "")
    except Exception:
        return ""

def music_query(title: str) -> str:
    """'Song — Artist (Official Video) #phonk 🔥' -> 'Song Artist': no hashtags, brackets, emoji or junk words."""
    t = re.sub(r"#\S+", " ", title)
    t = re.sub(r"[\(\[].*?[\)\]]", " ", t)
    t = re.sub(r"(?i)\b(official|video|audio|lyrics?|music|clip|hd|4k|mv|shorts?|edit|slowed|reverb|sped up|tiktok)\b", " ", t)
    t = re.sub(r"[^\w\s'&-]", " ", t)
    return re.sub(r"\s+", " ", t).strip()[:80]

GENERIC = {"editing", "edit", "edits", "process", "tutorial", "compilation", "amv", "anime", "montage", "preset", "capcut",
           "alight", "motion", "alightmotion", "velocity", "transition", "transitions", "part", "pt", "fyp", "viral", "trend",
           "trending", "new", "best", "my", "the", "a", "of", "and", "in", "on", "for", "how", "to", "make", "video", "shorts"}
def real_words(q: str) -> list[str]:
    """Words of a query that can name a song (not 'editing process', 'amv', 'capcut' ...)."""
    return [w for w in re.findall(r"\w+", q.lower()) if w not in GENERIC and len(w) > 1]

def relevant(tracks: list, q: str) -> list:
    """Only results that really contain most of the query's meaningful words."""
    ws = real_words(q)
    if not ws: return []
    need = max(1, round(len(ws) * 0.6))
    return [t for t in tracks if sum(w in f"{t.artist} {t.title}".lower() for w in ws) >= need]

MIX_RE = re.compile(r"(?i)\b(mix|mixtape|playlist|full album|compilation|hour|hours|час|часа|часов|сборник|подборка|non.?stop|top \d+|топ \d+)\b")
def songlike(t, lo: int = 60, hi: int = 900) -> bool:
    """A single song, not a cut or an hour-long mix. YouTube search often gives NO duration (0): then judge by the title."""
    if t.dur: return lo <= t.dur <= hi
    return not MIX_RE.search(t.title or "")

# «новые хиты 2026» on YouTube gives only hour-long compilations (owner's server test 2026-12-02): ask for single tracks
# owner 2026-12-02: «такой маленький каталог» - many single-track searches, ~150 hits and ~100 phonk tracks
HITS_Q = ["премьера трека 2026", "official audio 2026", "премьера клипа 2026", "новый трек 2026", "official music video 2026",
          "рэп премьера 2026", "премьера песни 2026", "lyric video 2026", "хит 2026 official audio", "премьера 2025 трек"]
PHONK_Q = ["phonk official audio", "drift phonk 2026 track", "brazilian phonk 2026", "funk phonk official audio",
           "phonk 2025 track", "montagem phonk", "gym phonk track"]
# endless lists (owner 2026-12-02: «за один клик весь каталог закончится»): each next page = 3 new searches from a big pool
_G = ["поп", "рэп", "рок", "r&b", "электроника", "dance", "инди", "кавказская музыка", "таджикская музыка", "узбекская музыка",
      "казахская музыка", "турецкая музыка", "k-pop", "latin", "hip hop", "edm", "lofi", "house", "trap", "drill", "русский рэп",
      "грустная песня", "afrobeats", "reggaeton", "arabic song", "indian song", "rock ballad", "techno", "deep house", "шансон"]
_S = ["премьера трека 2026", "official audio 2025", "new song 2026", "хит"]
MORE_POOL = {"top": [f"{g} {s}" for s in _S for g in _G],
             "phonk": [f"{g} {s}" for s in ("official audio", "2026", "2025", "track", "new")
                       for g in ("phonk", "brazilian phonk", "drift phonk", "funk", "montagem", "slowed phonk", "aggressive phonk",
                                 "house phonk", "phonk remix", "jersey club", "sigma phonk", "anime phonk")]}
async def more_page(kind: str, page: int) -> list:
    pool = MORE_POOL.get(kind) or MORE_POOL["top"]
    qs = [pool[(page * 3 + i) % len(pool)] for i in range(3)]
    return await yt_songs(qs)

_yts: dict = {}
async def yt_songs(queries: list, lo: int = 90, hi: int = 480) -> list:
    """Single songs from several YouTube searches, no compilations, no duplicates (kept 10 minutes)."""
    import time as _t
    k = (tuple(queries), lo, hi); hit = _yts.get(k)
    if hit and _t.time() - hit[0] < 600: return hit[1]
    out, seen = [], set()
    for r in await asyncio.gather(*[youtube(q, limit=25) for q in queries], return_exceptions=True):
        if isinstance(r, Exception): continue
        for t in r:
            if t.key not in seen and songlike(t, lo, hi): seen.add(t.key); out.append(t)
    if out: _yts[k] = (_t.time(), out)
    return out

def near(word: str, text: str) -> bool:
    """The word is in the text, or a word there differs by a letter or two (long words only)."""
    if word in text: return True
    if len(word) < 6: return False
    from difflib import SequenceMatcher
    return any(SequenceMatcher(None, word, x).ratio() >= 0.85 for x in re.findall(r"\w+", text) if abs(len(x) - len(word)) <= 3)

def main_artist(artist: str) -> str:
    """'h6itam, Penkramin & SNYSTA' -> 'h6itam' (re-uploads and slowed versions rarely list every artist)."""
    return re.split(r"\s*(?:,|&|\bfeat\.?|\bft\.?|\bx\b)\s*", artist or "", maxsplit=1, flags=re.I)[0].strip()

def song_match(tracks: list, artist: str, title: str, need: list | None = None) -> list:
    """This song by its NAME: every meaningful word of the title must be there (a one-word title also needs the
    main artist). Extra words in `need` (e.g. 'slowed') must be in the track's title too."""
    tw = real_words(music_query(title)); aw = real_words(main_artist(artist))
    if not tw: return []
    out = []
    for t in tracks:
        text = f"{t.artist} {t.title}".lower()
        text += " " + " ".join(w for w in tw if near(w, text))   # Shazam «Eletrosoul» = YouTube «ELECTROSOULS»
        # a one-word title also needs the artist, unless the word is long and rare (Eletrosoul): slowed uploads are by others
        if all(w in text for w in tw) and (len(tw) >= 2 or len(tw[0]) >= 7 or any(w in text for w in aw)) \
           and all(w in t.title.lower() for w in (need or [])) and songlike(t):
            out.append(t)
    return out

def clean(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[\(\[].*?[\)\]]", "", text)).strip()
