"""Where FlashMuz takes music from. Legal first (Jamendo: Creative Commons), YouTube behind the «Больше» button."""
import asyncio, os, re, tempfile
from dataclasses import dataclass
import aiohttp

JAMENDO_ID = os.environ.get("JAMENDO_CLIENT_ID", "")   # free key from developer.jamendo.com (set on the server, never in chat)
YT_COOKIES = os.environ.get("YT_COOKIES", "")           # optional cookies.txt path if YouTube asks «are you a bot»

@dataclass
class Track:
    src: str        # "jamendo" | "yt"
    id: str         # unique inside the source
    title: str
    artist: str
    url: str        # jamendo: direct mp3; yt: page url
    dur: int = 0

    @property
    def key(self): return f"{self.src}:{self.id}"
    @property
    def label(self): return f"{self.artist} — {self.title}"[:60]

async def jamendo(query: str = "", tag: str = "", limit: int = 8, order: str = "popularity_month") -> list[Track]:
    if not JAMENDO_ID: return []
    p = {"client_id": JAMENDO_ID, "format": "json", "limit": limit, "audioformat": "mp32", "include": "musicinfo", "order": order}
    if query: p["search"] = query
    if tag: p["tags"] = tag
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=15)) as s:
        async with s.get("https://api.jamendo.com/v3.0/tracks/", params=p) as r:
            data = await r.json(content_type=None)
    return [Track("jamendo", str(t["id"]), t["name"], t["artist_name"], t.get("audiodownload") or t["audio"], int(t.get("duration", 0)))
            for t in data.get("results", []) if t.get("audiodownload_allowed", True) or t.get("audio")]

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

async def download(t: Track) -> str:
    """Returns the path of an mp3 file (caller deletes it)."""
    d = tempfile.mkdtemp(prefix="fm_")
    if t.src == "jamendo":
        path = os.path.join(d, "t.mp3")
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=120)) as s:
            async with s.get(t.url) as r:
                r.raise_for_status()
                with open(path, "wb") as f:
                    async for chunk in r.content.iter_chunked(1 << 16): f.write(chunk)
        return path
    import yt_dlp
    def run():
        o = _yt_opts({"format": "bestaudio/best", "outtmpl": os.path.join(d, "t.%(ext)s"),
                      "postprocessors": [{"key": "FFmpegExtractAudio", "preferredcodec": "mp3", "preferredquality": "192"}]})
        with yt_dlp.YoutubeDL(o) as y: y.download([t.url])
    await asyncio.to_thread(run)
    return os.path.join(d, "t.mp3")

def clean(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[\(\[].*?[\)\]]", "", text)).strip()
