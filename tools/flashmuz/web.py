"""FlashMuz mini app: static page + small JSON API inside the bot process (aiohttp, behind Caddy for https).
Every API call carries Telegram's initData; it is checked with the bot token (HMAC), so the user id cannot be faked.
Only fields the screen needs are returned; nothing secret ever goes to the page."""
import asyncio, hashlib, hmac, json, logging, os, shutil, tempfile, time
from urllib.parse import parse_qsl
from aiohttp import web
import sources as S
import taste

HERE = os.path.dirname(os.path.abspath(__file__))
PREVIEWS = os.path.join(HERE, "previews")     # 30-second cuts of SoundCloud / link tracks (cache)
os.makedirs(PREVIEWS, exist_ok=True)
B = None   # the bot module, set by start()

def check_init(init: str) -> dict | None:
    """Telegram Mini App initData -> user dict, or None if the signature is wrong or too old."""
    try:
        data = dict(parse_qsl(init or "", keep_blank_values=True))
        h = data.pop("hash", None)
        if not h: return None
        check = "\n".join(f"{k}={v}" for k, v in sorted(data.items()))
        secret = hmac.new(b"WebAppData", os.environ["BOT_TOKEN"].encode(), hashlib.sha256).digest()
        if not hmac.compare_digest(hmac.new(secret, check.encode(), hashlib.sha256).hexdigest(), h): return None
        if time.time() - int(data.get("auth_date", 0)) > 7 * 86400: return None
        u = json.loads(data.get("user") or "{}")
        return u if isinstance(u.get("id"), int) else None
    except Exception:
        return None

def who(req) -> dict:
    u = check_init(req.headers.get("X-Init-Data") or req.query.get("init", ""))
    if not u: raise web.HTTPUnauthorized(text="bad init data")
    return u

def tj(t) -> dict:   # a track for the page: only what the screen shows
    return {"key": t.key, "title": t.title, "artist": t.artist, "dur": t.dur, "img": t.img or "", "src": t.src}

_cache: dict = {}
async def cached(name: str, ttl: int, fn):
    hit = _cache.get(name)
    if hit and time.time() - hit[0] < ttl: return hit[1]
    val = await fn(); _cache[name] = (time.time(), val); return val

async def home(req):
    who(req)
    async def build():
        trend, phonk = await asyncio.gather(S.audius(trending=True, limit=10), S.audius(query="phonk", limit=12))
        top = trend + await S.jamendo(limit=6)
        if not phonk: phonk = await S.jamendo(tag="phonk", limit=10)
        for t in trend + top + phonk: B.remember(t)
        return {"trending": [tj(t) for t in trend[:8]], "top": [tj(t) for t in top[:14]], "phonk": [tj(t) for t in phonk[:12]]}
    return web.json_response(await cached("home", 600, build))

_fy: dict = {}
async def foryou(req):
    u = who(req); hit = _fy.get(u["id"])
    if hit and time.time() - hit[0] < 900 and not req.query.get("fresh"): r = hit[1]
    else:
        r = await taste.for_you(B, u["id"]); _fy[u["id"]] = (time.time(), r)
    for t in r["tracks"]: B.remember(t)
    return web.json_response({"why": r["why"], "personal": r["personal"], "tracks": [tj(t) for t in r["tracks"]]})

async def search(req):
    who(req)
    q = S.clean(req.query.get("q", ""))[:100]
    if not q: return web.json_response({"tracks": []})
    if req.query.get("where") == "sc":
        try: tr = await S.soundcloud(q, limit=10)
        except Exception: tr = []
    else:
        tr = await B.legal(q, limit=12)
    for t in tr: B.remember(t)
    return web.json_response({"tracks": [tj(t) for t in tr]})

async def preview(req):
    """30 seconds to listen: free streams go straight to the player, others are cut once on the server and cached."""
    u = who(req); t = B.track(req.match_info["key"])
    if not t: raise web.HTTPNotFound()
    if req.headers.get("Range", "bytes=0-").startswith("bytes=0-"): B.event(u["id"], t.key, "play")   # one listen, not every chunk
    if t.src in ("jamendo", "audius"): raise web.HTTPFound(t.url)
    name = os.path.join(PREVIEWS, hashlib.sha1(t.key.encode()).hexdigest() + ".mp3")
    if not os.path.exists(name):
        async with B.SEM:
            path, _ = await S.download(t)
        try:
            start = "30" if (t.dur or 0) > 75 else "0"
            p = await asyncio.create_subprocess_exec("ffmpeg", "-y", "-loglevel", "error", "-ss", start, "-t", "30", "-i", path, "-b:a", "128k", name)
            await p.wait()
        finally:
            shutil.rmtree(os.path.dirname(path), ignore_errors=True)
        files = sorted((os.path.join(PREVIEWS, f) for f in os.listdir(PREVIEWS)), key=os.path.getmtime)
        for f in files[:-300]: os.remove(f)   # keep the cache small
    return web.FileResponse(name, headers={"Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=86400"})

class ChatMsg:
    """Lets the bot's send_track() answer in the user's private chat when the request came from the mini app."""
    def __init__(self, chat_id): self.chat_id = chat_id
    async def answer(self, text, **kw): return await B.bot.send_message(self.chat_id, text, **kw)
    async def answer_audio(self, audio, **kw): return await B.bot.send_audio(self.chat_id, audio, **kw)

async def send(req):
    u = who(req); body = await req.json()
    t = B.track(str(body.get("key", "")))
    if not t: return web.json_response({"ok": False, "error": "gone"})
    cached_file = B.DB.execute("SELECT 1 FROM files WHERE key=?", (t.key,)).fetchone()
    if not cached_file and not B.allowed(u["id"], "dl"): return web.json_response({"ok": False, "limit": True})
    asyncio.create_task(B.send_track(ChatMsg(u["id"]), u["id"], t))
    return web.json_response({"ok": True})

async def me(req):
    u = who(req); st = B.user(u["id"])
    n = lambda sql: B.DB.execute(sql, (u["id"],)).fetchone()[0]
    return web.json_response({
        "name": (u.get("first_name") or "")[:40], "pro": st["vip"], "until": st["until"], "paid_before": st["paid_before"],
        "dl": st["dl"], "rec": st["rec"], "free_dl": B.FREE_DL, "free_rec": B.FREE_REC,
        "favs": n("SELECT COUNT(*) FROM favs WHERE uid=?"), "artists": n("SELECT COUNT(*) FROM follows WHERE uid=?"),
        "prices": B.PRICES})

async def library(req):
    u = who(req)
    def keys(sql): return [k for (k,) in B.DB.execute(sql, (u["id"],))]
    fav = [B.track(k) for k in keys("SELECT key FROM favs WHERE uid=? ORDER BY ts DESC LIMIT 60")]
    rec = [B.track(k) for k in keys("SELECT key FROM recent WHERE uid=? ORDER BY ts DESC LIMIT 30")]
    return web.json_response({"favs": [tj(t) for t in fav if t], "recent": [tj(t) for t in rec if t]})

async def fav(req):
    u = who(req); key = str((await req.json()).get("key", ""))
    if not B.track(key): return web.json_response({"fav": False})
    if B.DB.execute("SELECT 1 FROM favs WHERE uid=? AND key=?", (u["id"], key)).fetchone():
        B.DB.execute("DELETE FROM favs WHERE uid=? AND key=?", (u["id"], key)); on = False
    else:
        B.DB.execute("INSERT INTO favs VALUES (?,?,?)", (u["id"], key, int(time.time()))); B.event(u["id"], key, "fav"); on = True
    _fy.pop(u["id"], None)
    B.DB.commit()
    return web.json_response({"fav": on})

async def pro(req):
    u = who(req); plan = str((await req.json()).get("plan", ""))
    link = await B.pro_invoice_link(u["id"], plan)
    return web.json_response({"link": link})

async def recognize(req):
    u = who(req)
    if not B.allowed(u["id"], "rec"): return web.json_response({"found": False, "limit": True})
    d = tempfile.mkdtemp(prefix="fw_")
    try:
        src, wav = os.path.join(d, "in"), os.path.join(d, "in.wav")
        size = 0
        with open(src, "wb") as f:
            async for chunk in req.content.iter_chunked(1 << 16):
                size += len(chunk)
                if size > 8 << 20: raise web.HTTPRequestEntityTooLarge(max_size=8 << 20, actual_size=size)
                f.write(chunk)
        await S.to_wav(src, wav)
        res = await S.recognize(wav)
        B.count(u["id"], "rec")
        if not res: return web.json_response({"found": False})
        artist, title = res
        tr = await B.legal(f"{artist} {title}", limit=3)
        try: tr = (await S.soundcloud(f"{artist} {title}", limit=3)) + tr
        except Exception: pass
        tr = S.relevant(tr, f"{artist} {title}") or tr[:3]
        for t in tr: B.remember(t)
        return web.json_response({"found": True, "artist": artist, "title": title, "tracks": [tj(t) for t in tr]})
    except web.HTTPException: raise
    except Exception as e:
        logging.warning("web recognize: %s", e); return web.json_response({"found": False, "error": True})
    finally:
        shutil.rmtree(d, ignore_errors=True)

async def page(req):
    return web.FileResponse(os.path.join(HERE, "webapp", "index.html"), headers={"Cache-Control": "no-cache"})

async def start(bot_module, port: int):
    global B
    B = bot_module
    app = web.Application(client_max_size=9 << 20)
    app.router.add_get("/", page); app.router.add_get("/app", page); app.router.add_get("/app/", page)
    app.router.add_static("/app/", os.path.join(HERE, "webapp"))
    for path, fn in (("/api/home", home), ("/api/search", search), ("/api/preview/{key}", preview), ("/api/me", me),
                     ("/api/library", library), ("/api/foryou", foryou)):
        app.router.add_get(path, fn)
    for path, fn in (("/api/send", send), ("/api/fav", fav), ("/api/pro", pro), ("/api/recognize", recognize)):
        app.router.add_post(path, fn)
    runner = web.AppRunner(app); await runner.setup()
    await web.TCPSite(runner, "127.0.0.1", port).start()   # only Caddy (on the same server) talks to it
    logging.info("mini app on 127.0.0.1:%s", port)
