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

# per person per minute (owner 2026-12-03): heavy calls cost the server real work (YouTube, Shazam, ffmpeg)
HEAVY = {"/api/search": 20, "/api/recognize": 6, "/api/send": 15, "/api/more": 20, "/api/foryou": 10, "/api/promo": 10, "/api/bonus/claim": 10, "/api/bonus": 30, "/api/artist": 30}
def who(req) -> dict:
    ip = req.headers.get("X-Forwarded-For", req.remote or "").split(",")[0].strip()
    if not B.rate_ok(("ip", ip), 600): raise web.HTTPTooManyRequests(text="slow down")   # whole page from one address
    u = check_init(req.headers.get("X-Init-Data") or req.query.get("init", ""))
    if not u: raise web.HTTPUnauthorized(text="bad init data")
    if B.is_banned(u["id"]): raise web.HTTPForbidden(text="banned")
    if u["id"] != B.ADMIN:
        if not B.rate_ok(("web", u["id"]), 240): raise web.HTTPTooManyRequests(text="slow down")
        path = req.path if req.path in HEAVY else ("/api/preview" if req.path.startswith("/api/preview") else "")
        if path == "/api/preview" and not B.rate_ok(("pv", u["id"]), 40): raise web.HTTPTooManyRequests(text="slow down")
        if path in HEAVY and not B.rate_ok((path, u["id"]), HEAVY[path]): raise web.HTTPTooManyRequests(text="slow down")
    return u

def tj(t) -> dict:   # a track for the page: only what the screen shows
    return {"key": t.key, "title": t.title, "artist": t.artist, "dur": t.dur, "img": t.img or "", "src": t.src}

_cache: dict = {}
async def cached(name: str, ttl: int, fn):
    hit = _cache.get(name)
    if hit and time.time() - hit[0] < ttl: return hit[1]
    val = await fn(); _cache[name] = (time.time(), val); return val

async def build_home():
        # owner 2026-12-02: the big catalogue on the home screen too - YouTube hits and phonk mixed with Audius/Jamendo
        res = await asyncio.gather(S.audius(trending=True, limit=10), S.audius(query="phonk", limit=12),
                                   S.yt_songs(S.HITS_Q), S.yt_songs(S.PHONK_Q), return_exceptions=True)
        a_trend, a_phonk, y_top, y_phonk = [[] if isinstance(r, Exception) else r for r in res]
        song = lambda ts: [t for t in ts if S.songlike(t, 90, 480)]   # songs, not mixes or shorts (YouTube often gives no duration)
        y_top, y_phonk = song(y_top), song(y_phonk)
        mix = lambda a, b: [x for pair in zip(a, b) for x in pair] + a[len(b):] + b[len(a):]
        trend = mix(y_top[:5], a_trend[:5])
        try: jam = await S.jamendo(limit=6)
        except Exception: jam = []
        top = (y_top + a_trend + jam)[:150]
        phonk = mix(y_phonk, a_phonk)
        if not phonk: phonk = await S.jamendo(tag="phonk", limit=10)
        for t in trend + top + phonk: B.remember(t)
        return {"trending": [tj(t) for t in trend[:10]], "top": [tj(t) for t in top[:150]], "phonk": [tj(t) for t in phonk[:120]]}

async def home(req):
    who(req)
    return web.json_response(await cached("home", 600, build_home))

async def warm_home():   # the first person after a restart should not wait for the music lists
    while True:
        try: _cache["home"] = (time.time(), await build_home())
        except Exception as e: logging.warning("warm home: %s", e)
        await asyncio.sleep(540)

_fy: dict = {}
async def foryou(req):
    u = who(req); hit = _fy.get(u["id"])
    if hit and time.time() - hit[0] < 900 and not req.query.get("fresh"): r = hit[1]
    else:
        r = await taste.for_you(B, u["id"]); _fy[u["id"]] = (time.time(), r)
    for t in r["tracks"]: B.remember(t)
    return web.json_response({"why": r["why"], "personal": r["personal"], "tracks": [tj(t) for t in r["tracks"]]})

async def more(req):
    """The next page of an endless list (Топ / Фонк / Для тебя): fresh YouTube searches, songs only."""
    who(req)
    kind = req.query.get("list", "top"); kind = "phonk" if kind == "phonk" else "top"
    try: page = max(0, min(500, int(req.query.get("page", "0"))))
    except ValueError: page = 0
    tr = await S.more_page(kind, page)
    for t in tr: B.remember(t)
    return web.json_response({"tracks": [tj(t) for t in tr]})

async def played(req):
    """The mini app reports a track heard for 10+ seconds: only then it counts for «Для тебя»."""
    u = who(req); body = await req.json()
    t = B.track(str(body.get("key", ""))[:80])
    if t and B.rate_ok(("played", u["id"]), 30): B.event(u["id"], t.key, "play")
    return web.json_response({"ok": True})

async def search(req):
    u = who(req)
    q = S.clean(req.query.get("q", ""))[:100]
    if not q: return web.json_response({"tracks": []})
    if req.query.get("where") != "sc": B.logq(u["id"], q)
    if req.query.get("where") == "sc":
        try: tr = await S.soundcloud(q, limit=10)
        except Exception: tr = []
    else:   # owner 2026-12-02: the whole catalogue - YouTube (mainstream) + SoundCloud + Audius/Jamendo, mixed
        tr = await B.catalogue(q, limit=50)
    for t in tr: B.remember(t)
    return web.json_response({"tracks": [tj(t) for t in tr]})

async def preview(req):
    """Listening in the mini app: Free = 30 seconds (cut on the server), PRO = the whole track. Decided here, not in the page."""
    u = who(req); t = B.track(req.match_info["key"])
    if not t: raise web.HTTPNotFound()
    # a listen is recorded by /api/played after 10 real seconds, not when the file starts loading (owner 2026-12-03)
    pro = B.user(u["id"])["vip"]
    if t.src == "jamendo": raise web.HTTPFound(t.url)   # Jamendo's own stable CDN; the page limits Free to 30 s
    # Audius goes through OUR server: a stored Audius address can point to a host that has died (owner 2026-12-02)
    base = os.path.join(PREVIEWS, hashlib.sha1(t.key.encode()).hexdigest())
    full, cut = base + "-full.mp3", base + ".mp3"
    name = full if pro else cut
    if not os.path.exists(name):
        async with B.SEM:
            path, _ = await S.download(t)
        try:
            if pro: shutil.copy(path, full)
            else:
                start = "30" if (t.dur or 0) > 75 else "0"
                p = await asyncio.create_subprocess_exec("ffmpeg", "-y", "-loglevel", "error", "-ss", start, "-t", "30", "-i", path, "-b:a", "128k", cut)
                await p.wait()
        finally:
            shutil.rmtree(os.path.dirname(path), ignore_errors=True)
        files = sorted((os.path.join(PREVIEWS, f) for f in os.listdir(PREVIEWS)), key=os.path.getmtime)
        for f in files[:-300]: os.remove(f)   # keep the cache small (~300 files)
    return web.FileResponse(name, headers={"Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=86400"})

async def shz_preview(req):
    """Shazam's 30-second preview passed through our server (Telegram's in-app browser plays it reliably this way)."""
    who(req)
    from urllib.parse import urlparse
    url = req.query.get("u", "")
    host = urlparse(url).hostname or ""
    if not url.startswith("https://") or not (host.endswith(".apple.com") or host.endswith(".mzstatic.com") or host.endswith(".shazam.com")):
        raise web.HTTPBadRequest()
    import aiohttp
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=30)) as s:
        async with s.get(url) as r:
            if r.status != 200: raise web.HTTPNotFound()
            body = await r.read()
    return web.Response(body=body, content_type=r.headers.get("Content-Type", "audio/mp4").split(";")[0],
                        headers={"Cache-Control": "private, max-age=86400"})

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
        "dl": max(0, st["dl"]), "rec": st["rec"], "vid": st["vid"], "free_dl": B.FREE_DL + max(0, -st["dl"]), "free_rec": B.FREE_REC, "free_vid": B.FREE_VID,
        "favs": n("SELECT COUNT(*) FROM favs WHERE uid=?"), "recent": n("SELECT COUNT(*) FROM recent WHERE uid=?"), "artists": n("SELECT COUNT(*) FROM follows WHERE uid=?"),
        "prices": B.PRICES, "owner": st["owner"], "as_free": st["as_free"], "stats": my_stats(u["id"]),
        "now": {p: B.price_for(u["id"], p) for p in B.PRICES}, "disc": B.discount(u["id"])})

async def artists_list(req):
    u = who(req)
    rows = B.DB.execute("SELECT artist, COALESCE(notify,1) FROM follows WHERE uid=? ORDER BY rowid DESC LIMIT 200", (u["id"],)).fetchall()
    return web.json_response({"artists": [{"name": a, "notify": bool(n)} for a, n in rows]})
async def artist_act(req):
    """follow / unfollow / notify on-off: only the caller's own rows, only these three fields are read from the request."""
    u = who(req)
    try: d = await req.json(); name = " ".join(str(d.get("name", "")).split())[:80]; act = str(d.get("act", ""))
    except Exception: raise web.HTTPBadRequest()
    if not name or act not in ("follow", "unfollow", "notify"): raise web.HTTPBadRequest()
    uid = u["id"]
    if act == "follow":
        n = B.DB.execute("SELECT COUNT(*) FROM follows WHERE uid=?", (uid,)).fetchone()[0]
        cap = 100 if B.user(uid)["vip"] else 10   # Free 10, PRO 100 (owner 2026-12-15)
        if n >= cap: return web.json_response({"ok": False, "text": f"Максимум {cap} авторов" + ("" if cap == 100 else " — в PRO до 100")})
        B.DB.execute("INSERT OR IGNORE INTO follows (uid, artist) VALUES (?,?)", (uid, name))
    elif act == "unfollow": B.DB.execute("DELETE FROM follows WHERE uid=? AND artist=?", (uid, name))
    else: B.DB.execute("UPDATE follows SET notify=1-COALESCE(notify,1) WHERE uid=? AND artist=?", (uid, name))
    B.DB.commit()
    return await artists_list(req)

async def bonus(req):
    u = who(req); return web.json_response(B.bonus_state(u["id"]))
async def bonus_claim(req):
    u = who(req)
    try: task = str((await req.json()).get("id", ""))[:20]
    except Exception: raise web.HTTPBadRequest()
    ok, text = await B.bonus_claim(u["id"], task)
    return web.json_response({"ok": ok, "text": text, "state": B.bonus_state(u["id"])})

async def owner_mode(req):
    """The owner switches himself between PRO and Free to see the app as people see it."""
    u = owner_only(req); free = bool((await req.json()).get("free"))
    B.DB.execute("UPDATE users SET owner_free=? WHERE id=?", (1 if free else 0, u["id"])); B.DB.commit()
    return web.json_response({"ok": True, "free": free})

def my_stats(uid: int) -> dict:
    """«Твоя музыка» in the profile: only this user's own numbers."""
    q = lambda sql: B.DB.execute(sql, (uid,)).fetchone()[0]
    top = lambda col: (B.DB.execute(f"SELECT t.{col}, COUNT(*) c FROM events e JOIN tracks t ON t.key=e.key WHERE e.uid=? AND t.{col}!='' "
                                    f"GROUP BY t.{col} ORDER BY c DESC LIMIT 1", (uid,)).fetchone() or ("",))[0]
    return {"plays": q("SELECT COUNT(*) FROM events WHERE uid=? AND kind='play'"), "dls": q("SELECT COUNT(*) FROM events WHERE uid=? AND kind='dl'"),
            "artist": top("artist")[:40], "genre": top("genre")[:30]}

def owner_only(req) -> dict:
    """The owner's cabinet: checked HERE on the server by the signed Telegram id, never trusted from the page."""
    u = who(req)
    if not B.ADMIN or u["id"] != B.ADMIN: raise web.HTTPForbidden()
    return u

async def admin(req):
    owner_only(req)
    one = lambda sql, *a: B.DB.execute(sql, a).fetchone()[0] or 0
    now = int(time.time()); day, week = now - 86400, now - 7 * 86400
    days = [(d, dl, rec) for d, dl, rec in B.DB.execute("SELECT day, dl, rec FROM stats ORDER BY day DESC LIMIT 14")][::-1]
    top_q = B.DB.execute("SELECT q, COUNT(*) c FROM searches WHERE ts>? GROUP BY q ORDER BY c DESC LIMIT 10", (week,)).fetchall()
    top_t = B.DB.execute("SELECT t.title, t.artist, COUNT(*) c FROM events e JOIN tracks t ON t.key=e.key WHERE e.kind='dl' AND e.ts>? "
                         "GROUP BY e.key ORDER BY c DESC LIMIT 10", (week,)).fetchall()
    return web.json_response({
        "users": one("SELECT COUNT(*) FROM users"), "new_day": one("SELECT COUNT(*) FROM users WHERE joined>?", day),
        "new_week": one("SELECT COUNT(*) FROM users WHERE joined>?", week),
        "active_day": one("SELECT COUNT(DISTINCT uid) FROM events WHERE ts>?", day),
        "dl_day": one("SELECT COUNT(*) FROM events WHERE kind='dl' AND ts>?", day),
        "rec_day": (B.DB.execute("SELECT rec FROM stats WHERE day=?", (B.today(),)).fetchone() or (0,))[0],
        "pro_now": one("SELECT COUNT(*) FROM users WHERE vip_until>?", now),
        "stars_total": one("SELECT SUM(stars) FROM payments"), "stars_month": one("SELECT SUM(stars) FROM payments WHERE ts>?", now - 30 * 86400),
        "sales": one("SELECT COUNT(*) FROM payments"), "banned": one("SELECT COUNT(*) FROM users WHERE banned=1"),
        "days": [{"day": d[5:], "dl": dl, "rec": rec} for d, dl, rec in days],
        "top_queries": [{"q": q, "n": c} for q, c in top_q], "top_tracks": [{"t": f"{a} — {t}" if a else t, "n": c} for t, a, c in top_t]})

def person(uid: int) -> dict | None:
    r = B.DB.execute("SELECT id, name, uname, joined, seen, vip_until, banned FROM users WHERE id=?", (uid,)).fetchone()
    if not r: return None
    n = lambda sql: B.DB.execute(sql, (uid,)).fetchone()[0]
    return {"id": r[0], "name": r[1] or "", "uname": r[2] or "", "joined": r[3] or 0, "seen": r[4] or 0,
            "pro_until": r[5] or 0, "pro": (r[5] or 0) > time.time() or r[0] == B.ADMIN, "banned": bool(r[6]), "owner": r[0] == B.ADMIN,
            "dls": n("SELECT COUNT(*) FROM events WHERE uid=? AND kind='dl'"), "plays": n("SELECT COUNT(*) FROM events WHERE uid=? AND kind='play'"),
            "paid": n("SELECT COALESCE(SUM(stars),0) FROM payments WHERE uid=?")}

async def admin_people(req):
    """Recent users, or a search by id / name / @username (parameterised, never glued into SQL)."""
    owner_only(req); q = (req.query.get("q") or "").strip().lstrip("@")[:40]
    if q.isdigit(): rows = B.DB.execute("SELECT id FROM users WHERE id=?", (int(q),)).fetchall()
    elif q: rows = B.DB.execute("SELECT id FROM users WHERE name LIKE ? OR uname LIKE ? ORDER BY seen DESC LIMIT 30", (f"%{q}%", f"%{q}%")).fetchall()
    else: rows = B.DB.execute("SELECT id FROM users ORDER BY COALESCE(seen, joined) DESC LIMIT 30").fetchall()
    return web.json_response({"people": [person(i) for (i,) in rows]})

async def admin_action(req):
    owner_only(req); body = await req.json()
    try: uid = int(body.get("uid")); act = str(body.get("action")); days = max(1, min(3650, int(body.get("days", 30))))
    except (TypeError, ValueError): return web.json_response({"ok": False, "error": "Неверный ID"})
    if act not in ("pro", "unpro", "ban", "unban"): return web.json_response({"ok": False, "error": "Неизвестное действие"})
    if not B.DB.execute("SELECT 1 FROM users WHERE id=?", (uid,)).fetchone():
        return web.json_response({"ok": False, "error": "Этот человек ещё не запускал бота"})
    if uid == B.ADMIN and act in ("ban", "unpro"): return web.json_response({"ok": False, "error": "Себя нельзя"})
    if act == "pro":
        cur = B.DB.execute("SELECT vip_until FROM users WHERE id=?", (uid,)).fetchone()[0] or 0
        B.DB.execute("UPDATE users SET vip_until=? WHERE id=?", (int(max(time.time(), cur) + days * 86400), uid))
    elif act == "unpro": B.DB.execute("UPDATE users SET vip_until=0, vip=0 WHERE id=?", (uid,))
    else: B.DB.execute("UPDATE users SET banned=? WHERE id=?", (1 if act == "ban" else 0, uid))
    B.DB.commit()
    return web.json_response({"ok": True, "person": person(uid)})

# ---------- broadcast + news (owner 2026-12-03) ----------
URL_OK = ("https://", "http://", "tg://")
async def admin_media(req):
    """A photo or video for a broadcast: uploaded once to Telegram (the owner's chat, deleted at once) to get a file_id."""
    owner_only(req)
    ctype = (req.headers.get("Content-Type") or "").lower()
    kind = "photo" if ctype.startswith("image/") else "video" if ctype.startswith("video/") else ""
    if not kind: return web.json_response({"ok": False, "error": "Нужно фото или видео"})
    limit = (10 if kind == "photo" else 50) << 20
    d = tempfile.mkdtemp(prefix="fb_")
    try:
        path = os.path.join(d, "m.jpg" if kind == "photo" else "m.mp4"); size = 0
        with open(path, "wb") as f:
            async for chunk in req.content.iter_chunked(1 << 16):
                size += len(chunk)
                if size > limit: return web.json_response({"ok": False, "error": f"Файл больше {limit >> 20} МБ"})
                f.write(chunk)
        from aiogram.types import FSInputFile
        send = B.bot.send_photo if kind == "photo" else B.bot.send_video
        m = await send(B.STORE, FSInputFile(path), disable_notification=True)
        fid = m.photo[-1].file_id if kind == "photo" else m.video.file_id
        try: await m.delete()
        except Exception: pass
        return web.json_response({"ok": True, "media": {"kind": kind, "file_id": fid}})
    except Exception as e:
        logging.warning("broadcast media: %s", e); return web.json_response({"ok": False, "error": "Telegram не принял файл"})
    finally: shutil.rmtree(d, ignore_errors=True)

def clean_bcast(body: dict):
    """Allow-listed fields only; the page can never choose anything else."""
    text = str(body.get("text") or "").strip()[:4000]
    btn = str(body.get("btn") or "").strip()[:40]; url = str(body.get("url") or "").strip()[:300]
    if url and not url.startswith(URL_OK): url = "https://" + url
    if not (btn and url): btn = url = ""
    m = body.get("media")
    media = {"kind": m["kind"], "file_id": str(m["file_id"])[:300]} if isinstance(m, dict) and m.get("kind") in ("photo", "video") and m.get("file_id") else None
    return text, media, btn, url

async def admin_broadcast(req):
    owner_only(req); body = await req.json()
    text, media, btn, url = clean_bcast(body)
    if not text and not media: return web.json_response({"ok": False, "error": "Напиши текст или добавь фото/видео"})
    if body.get("test"):
        ok = await B.deliver(B.ADMIN, text, media, btn, url)
        return web.json_response({"ok": ok, "error": "" if ok else "Не отправилось — проверь ссылку кнопки"})
    if B.BCAST["state"] == "running": return web.json_response({"ok": False, "error": "Предыдущая рассылка ещё идёт"})
    to = body.get("to")
    if to == "all":
        ids = [i for (i,) in B.DB.execute("SELECT id FROM users WHERE COALESCE(banned,0)=0")]
    else:
        try: want = {int(x) for x in (to or [])}
        except (TypeError, ValueError): return web.json_response({"ok": False, "error": "Неверный список"})
        ids = [i for i in want if B.DB.execute("SELECT 1 FROM users WHERE id=? AND COALESCE(banned,0)=0", (i,)).fetchone()]
    if not ids: return web.json_response({"ok": False, "error": "Некому отправлять"})
    if body.get("news") and text:   # the same text as a banner on the app's home screen
        B.DB.execute("UPDATE news SET active=0")
        B.DB.execute("INSERT INTO news (text, btn, url, ts) VALUES (?,?,?,?)", (text[:600], btn, url, int(time.time()))); B.DB.commit()
    asyncio.create_task(B.broadcast(ids, text, media, btn, url))
    return web.json_response({"ok": True, "total": len(ids)})

async def admin_bstatus(req):
    owner_only(req)
    n = B.DB.execute("SELECT id, text FROM news WHERE active=1 ORDER BY id DESC LIMIT 1").fetchone()
    return web.json_response({**B.BCAST, "all": B.DB.execute("SELECT COUNT(*) FROM users WHERE COALESCE(banned,0)=0").fetchone()[0],
                              "news": {"id": n[0], "text": n[1]} if n else None})

async def admin_news_off(req):
    owner_only(req); B.DB.execute("UPDATE news SET active=0"); B.DB.commit()
    return web.json_response({"ok": True})

async def news(req):
    who(req)
    n = B.DB.execute("SELECT id, text, btn, url FROM news WHERE active=1 ORDER BY id DESC LIMIT 1").fetchone()
    return web.json_response({"news": {"id": n[0], "text": n[1], "btn": n[2], "url": n[3]} if n else None})

# ---------- promo codes ----------
OWNER_TZ = os.environ.get("FM_TZ", "Asia/Dushanbe")   # «до 31 декабря» = the end of that day in the owner's time

async def promo(req):
    """Profile: the user enters a code; the server checks it (the page never decides)."""
    u = who(req); code = str((await req.json()).get("code", ""))[:40]
    ok, text = B.redeem(u["id"], code)
    if ok:   # the cabinet's list shows a name even for people who only use the mini app
        B.DB.execute("UPDATE users SET name=CASE WHEN name='' OR name IS NULL THEN ? ELSE name END, uname=CASE WHEN uname='' OR uname IS NULL THEN ? ELSE uname END WHERE id=?",
                     (str(u.get("first_name") or "")[:40], str(u.get("username") or "")[:40], u["id"])); B.DB.commit()
    return web.json_response({"ok": ok, "text": text})

def promo_row(code: str) -> dict:
    days, max_uses, expires, created, active, kind, pct, plan = B.DB.execute("SELECT days, max_uses, expires, created, active, kind, pct, plan FROM promos WHERE code=?", (code,)).fetchone()
    used = B.DB.execute("SELECT COUNT(*) FROM promo_uses WHERE code=?", (code,)).fetchone()[0]
    # who bought PRO after taking the code: does the code bring money
    bought = B.DB.execute("SELECT COUNT(DISTINCT p.uid) FROM payments p JOIN promo_uses u ON u.uid=p.uid AND p.ts>u.ts WHERE u.code=?", (code,)).fetchone()[0]
    last = B.DB.execute("SELECT u.uid, u.ts, s.name, s.uname FROM promo_uses u LEFT JOIN users s ON s.id=u.uid WHERE u.code=? ORDER BY u.ts DESC LIMIT 30", (code,)).fetchall()
    state = "off" if not active else "ended" if expires and time.time() > expires else "full" if used >= max_uses else "on"
    return {"code": code, "kind": kind or "code", "pct": pct or 0, "plan": plan or "all", "days": days, "max": max_uses, "used": used, "expires": expires, "created": created, "state": state, "bought": bought,
            "who": [{"id": i, "ts": t, "name": n or "", "uname": un or ""} for i, t, n, un in last]}

async def admin_promos(req):
    owner_only(req)
    codes = [c for (c,) in B.DB.execute("SELECT code FROM promos ORDER BY created DESC LIMIT 50")]
    try: botname = (await B.bot.me()).username
    except Exception: botname = ""
    return web.json_response({"bot": botname, "promos": [promo_row(c) for c in codes]})

async def admin_promo(req):
    """Create / switch off / switch on a code. Only allowed fields are read (no mass assignment)."""
    owner_only(req); body = await req.json()
    act = str(body.get("action", "")); kind = "link" if body.get("kind") == "link" else "code"
    if act == "create" and kind == "link":   # nobody types it: long and random, cannot be guessed
        import secrets; code = "L" + secrets.token_urlsafe(9).replace("-", "x").replace("_", "z")[:11]
    else: code = B.promo_norm(str(body.get("code", "")))
    if not B.PROMO_RE.match(code): return web.json_response({"ok": False, "error": "Код: 3–20 латинских букв или цифр"})
    found = B.DB.execute("SELECT code FROM promos WHERE UPPER(code)=UPPER(?)", (code,)).fetchone()
    exists = bool(found)
    if found and act != "create": code = found[0]
    if act == "create":
        if exists: return web.json_response({"ok": False, "error": "Такой код уже есть"})
        try:
            pct = int(body.get("pct") or 0) if body.get("gift") == "disc" else 0
            plan = str(body.get("plan")) if body.get("plan") in ("month", "year", "all") else "all"
            days = int(body.get("days") or 0) if not pct else 0; uses = int(body.get("uses"))
            y, m, d = (int(x) for x in str(body.get("until", "")).split("-"))
            from datetime import datetime; from zoneinfo import ZoneInfo
            expires = int(datetime(y, m, d, 23, 59, 59, tzinfo=ZoneInfo(OWNER_TZ)).timestamp())
        except Exception: return web.json_response({"ok": False, "error": "Проверь дни, активации и дату"})
        if body.get("gift") == "disc" and not (5 <= pct <= 95): return web.json_response({"ok": False, "error": "Скидка: от 5 до 95 %"})
        if not pct and not (1 <= days <= 365): return web.json_response({"ok": False, "error": "Дней PRO: от 1 до 365"})
        if not (1 <= uses <= 100000): return web.json_response({"ok": False, "error": "Активаций: от 1 до 100 000"})
        if expires < time.time(): return web.json_response({"ok": False, "error": "Дата уже прошла"})
        B.DB.execute("INSERT INTO promos (code, days, max_uses, expires, created, active, kind, pct, plan) VALUES (?,?,?,?,?,1,?,?,?)",
                     (code, days, uses, expires, int(time.time()), kind, pct, plan))
    elif act in ("off", "on"):
        if not exists: return web.json_response({"ok": False, "error": "Нет такого кода"})
        B.DB.execute("UPDATE promos SET active=? WHERE code=?", (1 if act == "on" else 0, code))
    else: return web.json_response({"ok": False, "error": "Неизвестное действие"})
    B.DB.commit()
    return web.json_response({"ok": True, "promo": promo_row(code)})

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
        res = await S.recognize_full(wav)
        if not res: return web.json_response({"found": False})   # nothing found = nothing spent (owner 2026-12-03)
        B.count(u["id"], "rec", min(B.REC_LISTEN, int(await S.audio_len(wav)) or B.REC_LISTEN))
        artist, title = res["artist"], res["title"]
        clean_title = S.music_query(title) or title
        jobs = [B.legal(f"{artist} {clean_title}", limit=4), S.soundcloud(f"{artist} {clean_title}", limit=6), S.soundcloud(clean_title, limit=6)]
        found = []
        for r in await asyncio.gather(*jobs, return_exceptions=True):
            if not isinstance(r, Exception): found += r
        # the song itself first: title words must match; the artist alone is not enough
        tw = S.real_words(clean_title) or [w.lower() for w in clean_title.split()]
        exact = [t for t in found if all(w in t.title.lower() for w in tw)]
        seen, tr = set(), []
        for t in exact:   # only THIS song — never another song of the same artist
            if t.key not in seen and not B.DB.execute("SELECT 1 FROM snipped WHERE key=?", (t.key,)).fetchone(): seen.add(t.key); tr.append(t)
        logging.info("recognize: %s — %s | preview=%s | exact=%d", artist, title, bool(res["preview"]), len(tr))
        for t in tr: B.remember(t)
        return web.json_response({"found": True, "artist": artist, "title": title, "preview": res["preview"], "cover": res["cover"],
                                  "tracks": [tj(t) for t in tr[:5]]})
    except web.HTTPException: raise
    except Exception as e:
        logging.warning("web recognize: %s", e); return web.json_response({"found": False, "error": True})
    finally:
        shutil.rmtree(d, ignore_errors=True)

async def page(req):
    """index.html with ?v=<file time> on app.js / style.css: Telegram's browser keeps old files otherwise."""
    w = os.path.join(HERE, "webapp"); html = open(os.path.join(w, "index.html"), encoding="utf-8").read()
    for f in ("app.js", "style.css"):
        html = html.replace(f"/app/{f}\"", f"/app/{f}?v={int(os.path.getmtime(os.path.join(w, f)))}\"")
    return web.Response(text=html, content_type="text/html", headers={"Cache-Control": "no-cache"})

async def start(bot_module, port: int):
    global B
    B = bot_module
    app = web.Application(client_max_size=9 << 20)
    # the public site (owner 2026-12-03: визитка for search engines and AI answers) lives at "/", the mini app at /app/
    site = lambda req: web.FileResponse(os.path.join(HERE, "site", "index.html"), headers={"Cache-Control": "public, max-age=600"})
    base = "https://flashmuz.eframe-app.workers.dev"   # public site lives on Cloudflare (owner 2026-12-03); the VPS copy points search engines there
    robots = lambda req: web.Response(text=f"User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /app/\nSitemap: {base}/sitemap.xml\n", content_type="text/plain")
    sitemap = lambda req: web.Response(text=f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>{base}/</loc></url><url><loc>{base}/llms.txt</loc></url></urlset>', content_type="application/xml")
    llms = lambda req: web.FileResponse(os.path.join(HERE, "site", "llms.txt"), headers={"Content-Type": "text/markdown; charset=utf-8"})   # a plain summary for AI assistants
    app.router.add_get("/", site); app.router.add_get("/robots.txt", robots); app.router.add_get("/sitemap.xml", sitemap); app.router.add_get("/llms.txt", llms)
    app.router.add_static("/site/", os.path.join(HERE, "site"))
    app.router.add_get("/app", page); app.router.add_get("/app/", page)
    app.router.add_static("/app/", os.path.join(HERE, "webapp"))
    for path, fn in (("/api/home", home), ("/api/search", search), ("/api/preview/{key}", preview), ("/api/me", me),
                     ("/api/library", library), ("/api/foryou", foryou), ("/api/admin", admin), ("/api/admin/people", admin_people), ("/api/shz", shz_preview),
                     ("/api/admin/promos", admin_promos), ("/api/more", more), ("/api/admin/bstatus", admin_bstatus), ("/api/news", news), ("/api/bonus", bonus), ("/api/artists", artists_list)):
        app.router.add_get(path, fn)
    for path, fn in (("/api/played", played), ("/api/send", send), ("/api/fav", fav), ("/api/pro", pro), ("/api/recognize", recognize), ("/api/admin/action", admin_action),
                     ("/api/promo", promo), ("/api/admin/promo", admin_promo), ("/api/owner/mode", owner_mode),
                     ("/api/admin/media", admin_media), ("/api/admin/broadcast", admin_broadcast), ("/api/admin/news_off", admin_news_off), ("/api/bonus/claim", bonus_claim), ("/api/artist", artist_act)):
        app.router.add_post(path, fn)
    runner = web.AppRunner(app); await runner.setup()
    await web.TCPSite(runner, "127.0.0.1", port).start()   # only Caddy (on the same server) talks to it
    logging.info("mini app on 127.0.0.1:%s", port)
    asyncio.create_task(warm_home())
