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
    src: str        # "jamendo" | "yt" | "link"
    id: str         # unique inside the source
    title: str
    artist: str
    url: str        # jamendo: direct mp3; yt / link: page url
    dur: int = 0

    @property
    def key(self): return f"{self.src}:{self.id}"
    @property
    def label(self): return (f"{self.artist} — {self.title}" if self.artist else self.title)[:60]

async def jamendo(query: str = "", tag: str = "", artist: str = "", limit: int = 8, order: str = "popularity_month") -> list[Track]:
    if not JAMENDO_ID: return []
    p = {"client_id": JAMENDO_ID, "format": "json", "limit": limit, "audioformat": "mp32", "order": order}
    if query: p["search"] = query
    if tag: p["tags"] = tag
    if artist: p["artist_name"] = artist
    try:
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=15)) as s:
            async with s.get("https://api.jamendo.com/v3.0/tracks/", params=p) as r:
                data = await r.json(content_type=None)
    except Exception:
        return []
    return [Track("jamendo", str(t["id"]), t["name"], t["artist_name"], t.get("audiodownload") or t["audio"], int(t.get("duration", 0)))
            for t in data.get("results", []) if t.get("audiodownload") or t.get("audio")]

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
        out.append(Track("yt", e["id"], e.get("title") or "?", e.get("uploader") or e.get("channel") or "", f"https://www.youtube.com/watch?v={e['id']}", int(e.get("duration") or 0)))
    return out

def link_track(url: str) -> Track:
    """A link from TikTok / Instagram / YouTube / ...: YouTube links get their own id, others a hash of the url."""
    m = re.search(r"(?:youtu\.be/|v=|shorts/)([\w-]{11})", url)
    if m: return Track("yt", m.group(1), "Трек по ссылке", "", f"https://www.youtube.com/watch?v={m.group(1)}")
    return Track("link", hashlib.sha1(url.encode()).hexdigest()[:16], "Звук из видео", "", url)

async def download(t: Track) -> tuple[str, Track]:
    """Downloads the track as mp3; returns (path, track with the real title/artist). Caller deletes the folder."""
    d = tempfile.mkdtemp(prefix="fm_")
    try:
        if t.src == "jamendo":
            path = os.path.join(d, "t.mp3")
            async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=120)) as s:
                async with s.get(t.url) as r:
                    r.raise_for_status()
                    with open(path, "wb") as f:
                        async for chunk in r.content.iter_chunked(1 << 16): f.write(chunk)
            return path, t
        import yt_dlp
        def run():
            o = _yt_opts({"format": "bestaudio/best", "outtmpl": os.path.join(d, "t.%(ext)s"), "max_filesize": 60 << 20,
                          "postprocessors": [{"key": "FFmpegExtractAudio", "preferredcodec": "mp3", "preferredquality": "192"}]})
            with yt_dlp.YoutubeDL(o) as y: return y.extract_info(t.url, download=True)
        info = await asyncio.to_thread(run) or {}
        if t.title in ("Трек по ссылке", "Звук из видео"):
            t = Track(t.src, t.id, info.get("track") or info.get("title") or t.title, info.get("artist") or info.get("uploader") or "", t.url, int(info.get("duration") or 0))
        return os.path.join(d, "t.mp3"), t
    except Exception:
        shutil.rmtree(d, ignore_errors=True)
        raise

async def to_wav(src: str, dst: str, seconds: int = 20):
    """Any voice / video / audio file -> 16 kHz mono wav (first `seconds`), the format recognition likes best."""
    p = await asyncio.create_subprocess_exec("ffmpeg", "-y", "-loglevel", "error", "-i", src, "-t", str(seconds), "-vn", "-ac", "1", "-ar", "16000", dst)
    await p.wait()
    if p.returncode or not os.path.exists(dst): raise RuntimeError("ffmpeg failed")

async def recognize(path: str) -> tuple[str, str] | None:
    """(artist, title) of the music in an audio file, or None."""
    from shazamio import Shazam
    out = await Shazam().recognize(path)
    tr = (out or {}).get("track")
    return (tr.get("subtitle", ""), tr.get("title", "")) if tr else None

def clean(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[\(\[].*?[\)\]]", "", text)).strip()
