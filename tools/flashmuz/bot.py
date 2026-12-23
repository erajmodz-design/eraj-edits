"""FlashMuz: Telegram music bot. No forced subscriptions, rare ads. Token comes from the BOT_TOKEN env var on the server.
Search by text, links (TikTok / Instagram / YouTube ...), recognition of voice / video / video notes, favourites,
recent tracks, followed artists with new-track notices, gentle daily limits (VIP = no limits, payments come later)."""
import asyncio, html, re, logging, os, shutil, sqlite3, tempfile, time
import aiohttp
from aiogram import Bot, Dispatcher, F
from aiogram.filters import Command, CommandObject, CommandStart
from aiogram.types import (KeyboardButton as KB, ReplyKeyboardMarkup, ForceReply, CallbackQuery, FSInputFile, InlineKeyboardButton as B, InlineKeyboardMarkup, LabeledPrice, Message,
                           MenuButtonWebApp, PreCheckoutQuery, WebAppInfo, InlineQuery, ChosenInlineResult, InlineQueryResultArticle,
                           InlineQueryResultCachedAudio, InputTextMessageContent, InputMediaAudio, InlineQueryResultsButton)
import sources as S

async def legal(query: str = "", limit: int = 6) -> list:
    """Free music first: Audius (phonk, young artists) + Jamendo (Creative Commons), mixed, no duplicates."""
    a, j = await asyncio.gather(S.audius(query=query, limit=limit), S.jamendo(query=query, limit=limit))
    out, seen = [], set()
    for t in [x for pair in zip(a, j) for x in pair] + a[len(j):] + j[len(a):]:
        k = (t.artist.lower(), t.title.lower())
        if k not in seen: seen.add(k); out.append(t)
    return out[:limit]

logging.basicConfig(level=logging.INFO)
bot = Bot(os.environ["BOT_TOKEN"]); dp = Dispatcher()
FREE_DL = int(os.environ.get("FM_FREE_DL", "10"))     # downloads per day without VIP
FREE_REC = int(os.environ.get("FM_FREE_REC_SECS", "180"))  # (the old FM_FREE_REC=5 in .env counted tries, ignored) SECONDS of sound recognised per day without PRO (owner 2026-12-03: 3 minutes)
FREE_VID = int(os.environ.get("FM_FREE_VID", "4"))    # TikTok / Instagram videos per day without PRO (owner 2026-12-03)
REC_LISTEN = 20                                        # Shazam hears at most this many seconds of a clip: only they are counted
ADMIN = int(os.environ.get("FM_ADMIN_ID", "0"))       # the owner's Telegram id: only he sees /stats
SPONSOR = os.environ.get("FM_SPONSOR", "")            # e.g. "Монтаж и эдиты: @eraj_editz"; empty = none
AD_EVERY = int(os.environ.get("FM_AD_EVERY", "0"))    # 0 = never; N = one sponsor line after every N-th track
FOLLOW_EVERY = int(os.environ.get("FM_FOLLOW_HOURS", "6")) * 3600
WEBAPP_URL = os.environ.get("FM_WEBAPP_URL", "")     # https address of the mini app (empty = no mini app button)
WEB_PORT = int(os.environ.get("FM_WEB_PORT", "8080"))
# PRO in Telegram Stars (owner 2026-12-01): first month 37, then 67 a month, or 597 a year
PRICES = {"first": int(os.environ.get("FM_PRO_FIRST", "37")), "month": int(os.environ.get("FM_PRO_MONTH", "67")),
          "year": int(os.environ.get("FM_PRO_YEAR", "597"))}
PLAN_DAYS = {"first": 30, "month": 30, "year": 365}

DB = sqlite3.connect(os.environ.get("FM_DB", "flashmuz.db"), check_same_thread=False)
DB.executescript("""
CREATE TABLE IF NOT EXISTS files (key TEXT PRIMARY KEY, file_id TEXT);
CREATE TABLE IF NOT EXISTS tracks (key TEXT PRIMARY KEY, src TEXT, id TEXT, title TEXT, artist TEXT, url TEXT, dur INTEGER);
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, vip INTEGER DEFAULT 0, day TEXT, dl INTEGER DEFAULT 0, rec INTEGER DEFAULT 0, sent INTEGER DEFAULT 0, joined INTEGER);
CREATE TABLE IF NOT EXISTS favs (uid INTEGER, key TEXT, ts INTEGER, PRIMARY KEY (uid, key));
CREATE TABLE IF NOT EXISTS recent (uid INTEGER, key TEXT, ts INTEGER, PRIMARY KEY (uid, key));
CREATE TABLE IF NOT EXISTS follows (uid INTEGER, artist TEXT, PRIMARY KEY (uid, artist));
CREATE TABLE IF NOT EXISTS seen (artist TEXT, key TEXT, PRIMARY KEY (artist, key));
CREATE TABLE IF NOT EXISTS stats (day TEXT PRIMARY KEY, dl INTEGER DEFAULT 0, rec INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS events (uid INTEGER, key TEXT, kind TEXT, ts INTEGER);
CREATE INDEX IF NOT EXISTS ev_uid ON events (uid);
CREATE INDEX IF NOT EXISTS ev_key ON events (key);
CREATE TABLE IF NOT EXISTS searches (uid INTEGER, q TEXT, ts INTEGER);
CREATE TABLE IF NOT EXISTS snipped (key TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS payments (charge TEXT PRIMARY KEY, uid INTEGER, stars INTEGER, plan TEXT, ts INTEGER);
CREATE TABLE IF NOT EXISTS referrals (invitee INTEGER PRIMARY KEY, inviter INTEGER, ts INTEGER, done INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS ref_inviter ON referrals (inviter);
CREATE TABLE IF NOT EXISTS ref_tiers (uid INTEGER, tier INTEGER, ts INTEGER, PRIMARY KEY (uid, tier));
CREATE TABLE IF NOT EXISTS bonus_log (uid INTEGER, kind TEXT, day TEXT, ts INTEGER, PRIMARY KEY (uid, kind, day));
""")
for col, sql in (("img", "ALTER TABLE tracks ADD COLUMN img TEXT DEFAULT ''"), ("vip_until", "ALTER TABLE users ADD COLUMN vip_until INTEGER DEFAULT 0"),
                 ("genre", "ALTER TABLE tracks ADD COLUMN genre TEXT DEFAULT ''")):
    try: DB.execute(sql)   # older databases get the new column; newer ones already have it
    except sqlite3.OperationalError: pass
DB.commit()
SEM = asyncio.Semaphore(2)   # a 1-core server converts two tracks at once at most
esc = lambda s: html.escape(str(s or ""))   # user/source text goes into messages only escaped
today = lambda: time.strftime("%Y-%m-%d")

# ---------- storage helpers ----------
def remember(t: S.Track):
    DB.execute("INSERT OR REPLACE INTO tracks (key,src,id,title,artist,url,dur,img,genre) VALUES (?,?,?,?,?,?,?,?,?)",
               (t.key, t.src, t.id, t.title, t.artist, t.url, t.dur, t.img or "", t.genre or "")); DB.commit()
def track(key: str) -> S.Track | None:
    r = DB.execute("SELECT src,id,title,artist,url,dur,img,genre FROM tracks WHERE key=?", (key,)).fetchone()
    return S.Track(*r) if r else None
def event(uid: int, key: str, kind: str):   # kind: play (listened 10 s+) | dl | fav — what «Для тебя» learns from
    # owner 2026-12-03: sounds from TikTok/Instagram links carry the uploader's name, not an artist - they never teach «Для тебя»
    if key.startswith(("link:", "shz:", "vid:")): return
    DB.execute("INSERT INTO events VALUES (?,?,?,?)", (uid, key, kind, int(time.time()))); DB.commit()
def logq(uid: int, q: str):   # popular searches for the owner's cabinet
    DB.execute("INSERT INTO searches VALUES (?,?,?)", (uid, q.lower()[:60], int(time.time()))); DB.commit()
def user(uid: int) -> dict:
    DB.execute("INSERT OR IGNORE INTO users (id, day, joined) VALUES (?,?,?)", (uid, today(), int(time.time())))
    r = DB.execute("SELECT vip, day, dl, rec, vip_until, vid FROM users WHERE id=?", (uid,)).fetchone()
    if r[1] != today(): DB.execute("UPDATE users SET day=?, dl=0, rec=0, vid=0 WHERE id=?", (today(), uid)); r = (r[0], today(), 0, 0, r[4], 0)
    DB.commit()
    until = r[4] or 0
    owner = bool(ADMIN) and uid == ADMIN   # the owner always has PRO, free, unless he switched himself to Free to see what people see
    as_free = owner and bool(DB.execute("SELECT owner_free FROM users WHERE id=?", (uid,)).fetchone()[0])
    if as_free: owner_pro = False
    else: owner_pro = owner
    paid = bool(DB.execute("SELECT 1 FROM payments WHERE uid=? LIMIT 1", (uid,)).fetchone())   # a promo or a gift keeps the first-month discount
    return {"vip": owner_pro or bool(r[0]) or until > time.time(), "until": 0 if owner_pro else until, "owner": owner, "as_free": as_free,
            "dl": r[2], "rec": r[3], "vid": r[5] or 0, "paid_before": paid}
LIMITS = {"dl": lambda: FREE_DL, "rec": lambda: FREE_REC, "vid": lambda: FREE_VID}
def count(uid: int, what: str, n: int = 1):   # what = "dl" | "rec" (n = seconds heard) | "vid"; stats count events
    assert what in LIMITS
    DB.execute(f"UPDATE users SET {what}={what}+? WHERE id=?", (max(1, int(n)), uid))
    DB.execute(f"INSERT INTO stats (day, {what}) VALUES (?,1) ON CONFLICT(day) DO UPDATE SET {what}={what}+1", (today(),)); DB.commit()
    if what in ("dl", "vid"): ref_qualify(uid)   # a friend counts only after his first real download
def allowed(uid: int, what: str) -> bool:
    u = user(uid)
    return u["vip"] or u[what] < LIMITS[what]()
def mins(s: int) -> str:   # 180 -> «3 мин», 90 -> «1:30»
    s = int(s); return f"{s // 60} мин" if s % 60 == 0 else f"{s // 60}:{s % 60:02d}"

def cut64(s: str) -> str:   # Telegram button data: 64 BYTES (a Russian letter = 2 bytes)
    b = s.encode()[:64]
    return b.decode(errors="ignore")
def kb(tracks, more=None, more2=None):
    rows = []
    tracks = [t for t in tracks if not DB.execute("SELECT 1 FROM snipped WHERE key=?", (t.key,)).fetchone()]
    for t in tracks:
        remember(t)
        rows.append([B(text=t.label, callback_data=f"dl:{t.key}")])
    extra = []
    if more: extra.append(B(text="▶️ YouTube", callback_data=cut64(more)))
    if more2: extra.append(B(text="☁️ SoundCloud", callback_data=cut64(more2)))
    if extra: rows.append(extra)
    return InlineKeyboardMarkup(inline_keyboard=rows)
def track_kb(uid: int, key: str):
    fav = DB.execute("SELECT 1 FROM favs WHERE uid=? AND key=?", (uid, key)).fetchone()
    return InlineKeyboardMarkup(inline_keyboard=[[B(text="★ В избранном" if fav else "☆ В избранное", callback_data=f"fav:{key}"),
                                                  B(text="🎤 Следить за автором", callback_data=f"fol:{key}")],
                                                 [B(text="📤 Отправить другу", switch_inline_query=(track(key).label if track(key) else ""))]])
    # the share button opens the chat list with «@FlashMuz_bot <song>» typed in: this is how people find inline mode (owner 2026-12-03)

# ---------- PRO for Telegram Stars ----------
def discount(uid: int) -> dict | None:
    """A discount from a promo code: {pct, plan: month|year|all, until, code} while it lasts, else None."""
    r = DB.execute("SELECT disc_pct, disc_plan, disc_until, disc_code FROM users WHERE id=?", (uid,)).fetchone()
    if not r or not r[0] or (r[2] or 0) < time.time(): return None
    return {"pct": r[0], "plan": r[1] or "all", "until": r[2], "code": r[3] or ""}
def price_for(uid: int, plan: str) -> int:
    """The price this person pays, decided HERE on the server (the invoice and the payment check use the same number)."""
    base = PRICES[plan]; d = discount(uid)
    if d and (d["plan"] == "all" or d["plan"] == ("month" if plan in ("first", "month") else "year")):
        return max(1, round(base * (100 - d["pct"]) / 100))
    return base
async def pro_invoice_link(uid: int, plan: str) -> str:
    if plan not in PRICES: plan = "month"
    if plan == "first" and user(uid)["paid_before"]: plan = "month"   # the discount is only for the very first month
    title = {"first": "FlashMuz PRO · первый месяц", "month": "FlashMuz PRO · месяц", "year": "FlashMuz PRO · год"}[plan]
    price = price_for(uid, plan)
    if price < PRICES[plan]: title += f" · скидка −{discount(uid)['pct']}%"
    return await bot.create_invoice_link(title=title, description="Без лимитов: треки, видео из TikTok и Instagram, распознавание. Без рекламы.",
                                         payload=f"pro:{plan}:{uid}", currency="XTR", prices=[LabeledPrice(label=title, amount=price)])

def pro_kb(uid: int):
    first = not user(uid)["paid_before"]
    plan = "first" if first else "month"
    tag = lambda p: f"{PRICES[p]} → {price_for(uid, p)}" if price_for(uid, p) < PRICES[p] else str(PRICES[p])
    return InlineKeyboardMarkup(inline_keyboard=[[B(text=f"⭐ PRO · {'первый месяц ' if first else ''}{tag(plan)} ⭐", callback_data=f"pro:{plan}")],
                                                 [B(text=f"Год · {tag('year')} ⭐", callback_data="pro:year")]])

@dp.message(Command("pro"))
async def pro_cmd(m: Message):
    u = user(m.from_user.id)
    if u["vip"]:
        return await m.answer(f"👑 У тебя PRO до {time.strftime('%d.%m.%Y', time.localtime(u['until']))}." if u["until"] else "👑 У тебя PRO.")
    d = discount(m.from_user.id)
    sale = f"\n\n🏷 Твоя скидка −{d['pct']}% {PLAN_WORD[d['plan']]} до {time.strftime('%d.%m', time.localtime(d['until']))}" if d else ""
    await m.answer("👑 <b>FlashMuz PRO</b>\n\n• Слушай треки целиком в приложении\n• Качай сколько хочешь, без паузы\n• Видео из TikTok и Instagram без лимита\n• Узнавай треки без ограничения по времени\n• Ни одной рекламы\n• Новинки любимых авторов первым\n\n🎟 Есть промокод? /promo" + sale,
                   parse_mode="HTML", reply_markup=pro_kb(m.from_user.id))

@dp.callback_query(F.data.startswith("pro:"))
async def pro_buy(c: CallbackQuery):
    link = await pro_invoice_link(c.from_user.id, c.data[4:])
    await c.answer()
    await c.message.answer("Нажми, чтобы оплатить звёздами:", reply_markup=InlineKeyboardMarkup(inline_keyboard=[[B(text="Оплатить ⭐", url=link)]]))

@dp.pre_checkout_query()
async def pre_checkout(q: PreCheckoutQuery):
    parts = (q.invoice_payload or "").split(":")
    ok = len(parts) == 3 and parts[0] == "pro" and parts[1] in PRICES and parts[2] == str(q.from_user.id) \
         and q.currency == "XTR" and q.total_amount == price_for(q.from_user.id, parts[1])
    await q.answer(ok=ok, error_message=None if ok else "Счёт устарел, открой PRO ещё раз.")

@dp.message(F.successful_payment)
async def paid(m: Message):
    sp = m.successful_payment; plan = sp.invoice_payload.split(":")[1]
    uid = m.from_user.id; u = user(uid)
    start = max(time.time(), u["until"] or 0)
    until = int(start + PLAN_DAYS.get(plan, 30) * 86400)
    DB.execute("INSERT OR IGNORE INTO payments VALUES (?,?,?,?,?)", (sp.telegram_payment_charge_id, uid, sp.total_amount, plan, int(time.time())))
    DB.execute("UPDATE users SET vip_until=? WHERE id=?", (until, uid))
    if sp.total_amount < PRICES.get(plan, 0): DB.execute("UPDATE users SET disc_pct=0 WHERE id=?", (uid,))   # a discount is for one purchase
    DB.commit()
    await m.answer(f"👑 PRO включён до {time.strftime('%d.%m.%Y', time.localtime(until))}. Спасибо!")

@dp.message(Command("paysupport"))
async def paysupport(m: Message):
    await m.answer("По оплате и возвратам напиши сюда, в этот чат, что случилось, — владелец бота ответит.")

# ---------- promo codes (owner 2026-12-02): N days of PRO, limited uses, expiry; created in the owner's cabinet ----------
DB.executescript("""
CREATE TABLE IF NOT EXISTS promos (code TEXT PRIMARY KEY, days INTEGER, max_uses INTEGER, expires INTEGER, created INTEGER, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS promo_uses (code TEXT, uid INTEGER, ts INTEGER, PRIMARY KEY (code, uid));
""")
for sql in ("ALTER TABLE promos ADD COLUMN kind TEXT DEFAULT 'code'",   # code = typed by people | link = only by the link
            "ALTER TABLE promos ADD COLUMN pct INTEGER DEFAULT 0",       # 0 = gives PRO days; N = gives −N % on one purchase
            "ALTER TABLE promos ADD COLUMN plan TEXT DEFAULT 'all'",     # the discount is for: month | year | all
            "ALTER TABLE users ADD COLUMN disc_pct INTEGER DEFAULT 0", "ALTER TABLE users ADD COLUMN disc_plan TEXT DEFAULT ''",
            "ALTER TABLE users ADD COLUMN disc_until INTEGER DEFAULT 0", "ALTER TABLE users ADD COLUMN disc_code TEXT DEFAULT ''",
            "ALTER TABLE users ADD COLUMN owner_free INTEGER DEFAULT 0"):
    try: DB.execute(sql)
    except sqlite3.OperationalError: pass
PLAN_WORD = {"month": "на месяц", "year": "на год", "all": "на месяц и год"}
DB.execute("CREATE TABLE IF NOT EXISTS link_song (key TEXT PRIMARY KEY, artist TEXT, title TEXT)"); DB.commit()   # a link's song, found once
PROMO_RE = re.compile(r"^[A-Za-z0-9_-]{3,20}$")   # stored as the owner typed it; matched without caring about case
_promo_fails: dict = {}   # uid -> times of wrong codes: 5 wrong codes an hour, then a pause (no guessing)
def promo_norm(code: str) -> str: return (code or "").strip().replace(" ", "")[:20]
def redeem(uid: int, code: str) -> tuple[bool, str]:
    """Checks a code HERE on the server and turns PRO on. Returns (ok, text for the user)."""
    now = time.time(); code = promo_norm(code)
    fails = [t for t in _promo_fails.get(uid, []) if now - t < 3600]; _promo_fails[uid] = fails
    if len(fails) >= 5: return False, "Слишком много неверных кодов. Попробуй через час."
    r = DB.execute("SELECT code, days, max_uses, expires, active, pct, plan FROM promos WHERE UPPER(code)=UPPER(?)", (code,)).fetchone() if PROMO_RE.match(code) else None
    if not r: fails.append(now); return False, "Такого промокода нет. Проверь буквы и цифры."
    code, days, max_uses, expires, active, pct, plan = r
    used = DB.execute("SELECT COUNT(*) FROM promo_uses WHERE code=?", (code,)).fetchone()[0]
    if not active: return False, "Этот промокод выключен."
    if expires and now > expires: return False, "Срок промокода закончился."
    if DB.execute("SELECT 1 FROM promo_uses WHERE code=? AND uid=?", (code, uid)).fetchone(): return False, "Ты уже активировал этот промокод."
    if used >= max_uses: return False, "Активации закончились — кто-то успел раньше."
    u = user(uid)
    gift = f"скидка −{pct}% {PLAN_WORD.get(plan, '')}" if pct else f"{days} дн PRO"
    if u["owner"] and not u["as_free"]: return True, f"Код рабочий: {gift}, осталось {max_uses - used} из {max_uses}. У тебя PRO навсегда, поэтому активация не списана."
    if pct:
        DB.execute("INSERT INTO promo_uses VALUES (?,?,?)", (code, uid, int(now)))
        DB.execute("UPDATE users SET disc_pct=?, disc_plan=?, disc_until=?, disc_code=? WHERE id=?", (pct, plan, expires, code, uid)); DB.commit()
        ex = PRICES["year"] if plan == "year" else PRICES["first"] if not u["paid_before"] else PRICES["month"]
        return True, f"Скидка −{pct}% {PLAN_WORD.get(plan, '')}: {ex} → {max(1, round(ex * (100 - pct) / 100))} ⭐. Действует до {time.strftime('%d.%m', time.localtime(expires))}, купить — /pro"
    until = int(max(now, u["until"] or 0) + days * 86400)
    DB.execute("INSERT INTO promo_uses VALUES (?,?,?)", (code, uid, int(now)))
    DB.execute("UPDATE users SET vip_until=? WHERE id=?", (until, uid)); DB.commit()
    return True, f"PRO включён на {days} дн — до {time.strftime('%d.%m.%Y', time.localtime(until))}."

# ---------- invite friends + quick bonuses (owner 2026-12-10) ----------
# every decision is made HERE on the server; the mini app only shows it
REF_TIERS = [(1, 3), (3, 7), (8, 15), (15, 30)]   # friends -> PRO days (each step once, days stack)
CHANNEL = os.environ.get("FM_CHANNEL", "")        # e.g. @eraj_editz: subscribe = PRO 1 day (the bot must be an admin there to check)
ADS_ON = os.environ.get("FM_ADS", "") == "1"      # rewarded ads: off until an ad network is connected
BONUS_DAILY, BONUS_AD, AD_PER_DAY = 2, 5, 5
BOTNAME = os.environ.get("FM_BOT_USERNAME", "FlashMuz_bot")
def grant_days(uid: int, days: int):
    u = user(uid)
    until = int(max(time.time(), u["until"] or 0) + days * 86400)
    DB.execute("UPDATE users SET vip_until=? WHERE id=?", (until, uid)); DB.commit()
def grant_dl(uid: int, n: int):   # extra downloads for today: the counter goes below zero (it resets at midnight)
    user(uid); DB.execute("UPDATE users SET dl=dl-? WHERE id=?", (n, uid)); DB.commit()
def ref_register(invitee: int, raw: str):
    if not raw.isdigit() or len(raw) > 15: return
    inviter = int(raw)
    if inviter == invitee or DB.execute("SELECT 1 FROM users WHERE id=?", (invitee,)).fetchone(): return   # old users cannot be invited
    if not DB.execute("SELECT 1 FROM users WHERE id=?", (inviter,)).fetchone() or is_banned(inviter): return
    DB.execute("INSERT OR IGNORE INTO referrals (invitee, inviter, ts) VALUES (?,?,?)", (invitee, inviter, int(time.time()))); DB.commit()
def ref_stats(uid: int) -> tuple[int, int]:   # (people who came, people who really downloaded)
    r = DB.execute("SELECT COUNT(*), COALESCE(SUM(done),0) FROM referrals WHERE inviter=?", (uid,)).fetchone()
    return r[0], r[1]
def ref_qualify(uid: int):
    try:
        r = DB.execute("SELECT inviter FROM referrals WHERE invitee=? AND done=0", (uid,)).fetchone()
        if not r: return
        DB.execute("UPDATE referrals SET done=1 WHERE invitee=?", (uid,)); DB.commit()
        inviter = r[0]; done = ref_stats(inviter)[1]; got = 0
        for need, days in REF_TIERS:
            if done >= need and DB.execute("INSERT OR IGNORE INTO ref_tiers VALUES (?,?,?)", (inviter, need, int(time.time()))).rowcount:
                grant_days(inviter, days); got += days
        DB.commit()
        text = f"🎁 Твой друг скачал первую песню. Друзей: {done}." + (f" PRO +{got} дн!" if got else "")
        asyncio.get_running_loop().create_task(_tell(inviter, text))
    except Exception as e: logging.warning("ref_qualify: %s", e)
async def _tell(uid: int, text: str):
    try: await bot.send_message(uid, text)
    except Exception: pass
def ref_link(uid: int) -> str: return f"https://t.me/{BOTNAME}?start=ref_{uid}"
def bonus_state(uid: int) -> dict:
    came, done = ref_stats(uid)
    tiers = [{"n": n, "days": d, "got": bool(DB.execute("SELECT 1 FROM ref_tiers WHERE uid=? AND tier=?", (uid, n)).fetchone())} for n, d in REF_TIERS]
    used = lambda kind, day: DB.execute("SELECT COUNT(*) FROM bonus_log WHERE uid=? AND kind=? AND day LIKE ?", (uid, kind, day + "%")).fetchone()[0]
    tasks = [{"id": "daily", "title": "Ежедневный вход", "sub": f"+{BONUS_DAILY} скачивания в день", "state": "done" if used("daily", today()) else "ready"}]
    if CHANNEL: tasks.append({"id": "channel", "title": "Подписка на канал", "sub": "PRO на 1 день", "state": "done" if used("channel", "once") else "ready"})
    left = max(0, AD_PER_DAY - used("ad", today()))
    tasks.append({"id": "ad", "title": "Посмотреть рекламу", "sub": f"+{BONUS_AD} скачиваний · осталось {left} сегодня" if ADS_ON else "скоро",
                  "state": "off" if not ADS_ON else ("done" if not left else "ready")})
    return {"link": ref_link(uid), "came": came, "done": done, "days": sum(d for (n, d), t in zip(REF_TIERS, tiers) if t["got"]),
            "tiers": tiers, "tasks": tasks, "channel": CHANNEL}
async def bonus_claim(uid: int, task: str) -> tuple[bool, str]:
    if is_banned(uid): return False, "Недоступно"
    st = {t["id"]: t for t in bonus_state(uid)["tasks"]}
    if task not in st or st[task]["state"] != "ready": return False, "Сейчас недоступно"
    if task == "daily":
        if not DB.execute("INSERT OR IGNORE INTO bonus_log VALUES (?,?,?,?)", (uid, "daily", today(), int(time.time()))).rowcount: return False, "Уже получено"
        DB.commit(); grant_dl(uid, BONUS_DAILY); return True, f"+{BONUS_DAILY} скачивания"
    if task == "channel":
        try: member = (await bot.get_chat_member(CHANNEL, uid)).status in ("member", "administrator", "creator")
        except Exception as e: logging.warning("channel check: %s", e); return False, "Не смог проверить, попробуй позже"
        if not member: return False, "Сначала подпишись на канал"
        if not DB.execute("INSERT OR IGNORE INTO bonus_log VALUES (?,?,?,?)", (uid, "channel", "once", int(time.time()))).rowcount: return False, "Уже получено"
        DB.commit(); grant_days(uid, 1); return True, "PRO на 1 день"
    if task == "ad":   # TODO when an ad network (Adsgram / Monetag) is connected: verify its server callback here, not the page's word
        return False, "Скоро"
    return False, "Нет такого задания"
@dp.message(Command("invite"))
async def invite_cmd(m: Message):
    st = bonus_state(m.from_user.id)
    await m.answer("🎁 <b>Зови друзей — получай PRO</b>\n1 друг — 3 дня, 3 друга — 7 дней, 8 друзей — 15 дней, 15 друзей — 30 дней.\n"
                   f"Друг считается, когда скачает первую песню.\n\nТвоя ссылка:\n{esc(st['link'])}\n\nДрузей: {st['done']}", parse_mode="HTML")

PROMO_ASK = "🎟 Напиши промокод ответом на это сообщение"
@dp.message(Command("promo"))
async def promo_cmd(m: Message, command: CommandObject):
    if not command.args:
        return await m.answer(PROMO_ASK, reply_markup=ForceReply(input_field_placeholder="Промокод"))
    ok, text = redeem(m.from_user.id, command.args)
    await m.answer(("👑 " if ok else "❌ ") + text)

@dp.message(F.text, F.reply_to_message.text == PROMO_ASK)
async def promo_reply(m: Message):
    ok, text = redeem(m.from_user.id, m.text)
    await m.answer(("👑 " if ok else "❌ ") + text, reply_markup=main_kb())

HELP = ("🎵 <b>FlashMuz</b>\n\n"
        "🔍 Напиши название песни или исполнителя.\n"
        "🔗 Пришли ссылку на видео из TikTok, Instagram или YouTube — пришлю звук, а из TikTok и Instagram ещё и само видео.\n"
        "🎙 Отправь голосовое, видео или кружок — узнаю, что за трек играет.\n\n"
        "⭐ /favorites — избранное\n🎤 /artists — мои авторы\n🕘 /recent — недавние\n"
        "📈 /top — популярное\n⚡ /phonk — фонк для эдитов\n🎟 /promo — ввести промокод\n\n"
        "💬 В любом чате напиши <code>@FlashMuz_bot название</code> — и отправь песню другу.")

@dp.message(CommandStart())
async def start(m: Message, command: CommandObject):
    arg = (command.args or "")
    if arg.lower().startswith("ref_"): ref_register(m.from_user.id, arg[4:])   # must run BEFORE user(): only brand-new people can be invited
    user(m.from_user.id); DB.execute("UPDATE users SET kb=? WHERE id=?", (KB_VER, m.from_user.id)); DB.commit()
    await m.answer(HELP, parse_mode="HTML", reply_markup=main_kb())
    if arg.lower() == "bonus" and WEBAPP_URL:   # t.me/FlashMuz_bot?start=bonus from a broadcast button: one tap to the bonuses
        await m.answer("🎁 <b>Бонусы</b>\nЗови друзей и получай PRO. Нажми, чтобы открыть.", parse_mode="HTML",
                       reply_markup=InlineKeyboardMarkup(inline_keyboard=[[B(text="🎁 Открыть бонусы", web_app=WebAppInfo(url=WEBAPP_URL.rstrip("/") + "/#bonus"))]]))
    if (command.args or "").lower().startswith("promo_"):   # t.me/<bot>?start=promo_CODE from a channel post: one tap
        ok, text = redeem(m.from_user.id, command.args[6:])
        await m.answer(("👑 " if ok else "❌ ") + text)

for sql in ("ALTER TABLE users ADD COLUMN vid INTEGER DEFAULT 0", "ALTER TABLE stats ADD COLUMN vid INTEGER DEFAULT 0"):
    try: DB.execute(sql)
    except sqlite3.OperationalError: pass
try: DB.execute("ALTER TABLE files ADD COLUMN secs INTEGER DEFAULT 0")
except sqlite3.OperationalError: pass
try: DB.execute("ALTER TABLE follows ADD COLUMN notify INTEGER DEFAULT 1")   # the bell in «Мои авторы»
except sqlite3.OperationalError: pass
for col in ("kb INTEGER DEFAULT 0", "banned INTEGER DEFAULT 0", "name TEXT DEFAULT ''", "uname TEXT DEFAULT ''", "seen INTEGER DEFAULT 0"):
    try: DB.execute(f"ALTER TABLE users ADD COLUMN {col}")
    except sqlite3.OperationalError: pass
def is_banned(uid: int) -> bool:
    if ADMIN and uid == ADMIN: return False   # the owner can never be banned
    return bool((DB.execute("SELECT banned FROM users WHERE id=?", (uid,)).fetchone() or (0,))[0])
def touch(u):   # name / @username / last seen for the owner's cabinet
    DB.execute("UPDATE users SET name=?, uname=?, seen=? WHERE id=?", ((u.first_name or "")[:40], (u.username or "")[:40], int(time.time()), u.id))

@dp.callback_query.outer_middleware()
async def no_banned_buttons(handler, c, data):
    if is_banned(c.from_user.id): return await c.answer()
    if c.from_user.id != ADMIN and not rate_ok(("cb", c.from_user.id), 30):
        return await c.answer("Слишком часто, подожди минуту", show_alert=False)
    return await handler(c, data)

KB_VER = 2   # raise it to send the buttons again after they change

# ---------- rate limit (owner 2026-12-03): nobody can flood the server with searches / downloads ----------
from collections import defaultdict, deque
_hits: dict = defaultdict(deque)
def rate_ok(key, limit: int, per: float = 60.0) -> bool:
    """True while `key` made fewer than `limit` calls in the last `per` seconds (a sliding window, kept in memory)."""
    now = time.time(); q = _hits[key]
    while q and now - q[0] > per: q.popleft()
    if len(q) >= limit: return False
    q.append(now); return True
_warned: dict = {}

@dp.message.outer_middleware()
async def give_buttons(handler, m, data):
    """Banned users get no answer at all. Everyone else gets the command buttons once, without having to type /start."""
    if m.from_user and is_banned(m.from_user.id): return
    if m.from_user and m.from_user.id != ADMIN and not (rate_ok(("msg", m.from_user.id), 20) and rate_ok(("msg10", m.from_user.id), 6, 10)):
        if time.time() - _warned.get(m.from_user.id, 0) > 30:   # one calm answer, then silence until the minute passes
            _warned[m.from_user.id] = time.time()
            try: await m.answer("⏳ Слишком много сообщений подряд. Подожди минуту — и продолжим.")
            except Exception: pass
        return
    if m.from_user: user(m.from_user.id); touch(m.from_user); DB.commit()
    res = await handler(m, data)
    try:
        uid = m.from_user.id; user(uid)
        if (DB.execute("SELECT kb FROM users WHERE id=?", (uid,)).fetchone() or (0,))[0] < KB_VER and not (m.text or "").startswith("/start"):
            DB.execute("UPDATE users SET kb=? WHERE id=?", (KB_VER, uid)); DB.commit()
            tmp = await m.answer("⚡", reply_markup=main_kb())   # Telegram needs a message to show the buttons;
            await asyncio.sleep(1.5); await tmp.delete()         # the buttons stay after it is deleted
    except Exception as e: logging.warning("buttons: %s", e)
    return res

# buttons instead of the keyboard (owner 2026-12-02): always under the chat, like other bots
BTN = {"▶ Открыть FlashMuz": "open", "⚡ Фонк": "phonk", "📈 Топ": "top", "🎙 Узнать трек": "recognize", "⭐ Избранное": "favorites",
       "🎤 Мои авторы": "artists", "👑 PRO": "pro"}
def main_kb():
    rows = [[KB(text="⚡ Фонк"), KB(text="📈 Топ")], [KB(text="🎙 Узнать трек"), KB(text="⭐ Избранное")], [KB(text="🎤 Мои авторы"), KB(text="👑 PRO")]]
    if WEBAPP_URL: rows.insert(0, [KB(text="▶ Открыть FlashMuz")])   # a keyboard web-app button gets no user data from Telegram, so it answers with an inline one
    return ReplyKeyboardMarkup(keyboard=rows, resize_keyboard=True, is_persistent=True, input_field_placeholder="Название трека или ссылка")

@dp.message(F.text.in_(BTN.keys()))
async def menu_button(m: Message):
    if BTN[m.text] == "open":
        return await m.answer("👇 Нажми, чтобы открыть", reply_markup=InlineKeyboardMarkup(inline_keyboard=[[B(text="▶ Открыть FlashMuz", web_app=WebAppInfo(url=WEBAPP_URL))]]))
    await {"phonk": phonk, "top": top, "recognize": recognize_cmd, "favorites": favorites, "artists": artists, "pro": pro_cmd}[BTN[m.text]](m)

@dp.message(Command("help"))
async def help_(m: Message): await m.answer(HELP, parse_mode="HTML")

@dp.message(Command("recognize"))
async def recognize_cmd(m: Message):
    await m.answer("🎙 Отправь голосовое, видео или кружок, где играет музыка — скажу, что это за трек.")

@dp.message(Command("phonk"))
async def phonk(m: Message):
    tr = (await S.audius(query="phonk", limit=6)) + (await S.jamendo(tag="phonk", limit=4))
    if tr: await m.answer("⚡ <b>Фонк для эдитов</b>\nСвежие треки независимых артистов", parse_mode="HTML", reply_markup=kb(tr, "yt:phonk", "sc:phonk"))
    else: await m.answer("⚡ Фонк для эдитов:", reply_markup=kb([], "yt:phonk", "sc:phonk"))

@dp.message(Command("top"))
async def top(m: Message):
    tr = (await S.audius(trending=True, limit=6)) + (await S.jamendo(limit=4))
    if tr: await m.answer("📈 <b>Популярное сейчас</b>", parse_mode="HTML", reply_markup=kb(tr, "yt:top hits 2026", "sc:top hits"))
    else: await m.answer("📈 Популярное:", reply_markup=kb([], "yt:top hits 2026", "sc:top hits"))

@dp.message(Command("favorites"))
async def favorites(m: Message):
    keys = [r[0] for r in DB.execute("SELECT key FROM favs WHERE uid=? ORDER BY ts DESC LIMIT 30", (m.from_user.id,))]
    tr = [t for t in map(track, keys) if t]
    if not tr: return await m.answer("⭐ Избранное пока пусто.\nНажми «☆ В избранное» под любым треком.")
    await m.answer(f"⭐ <b>Избранное</b> · {len(tr)}", parse_mode="HTML", reply_markup=kb(tr))

@dp.message(Command("recent"))
async def recent(m: Message):
    keys = [r[0] for r in DB.execute("SELECT key FROM recent WHERE uid=? ORDER BY ts DESC LIMIT 15", (m.from_user.id,))]
    tr = [t for t in map(track, keys) if t]
    if not tr: return await m.answer("🕘 Здесь появятся треки, которые ты скачал.")
    await m.answer("🕘 <b>Недавние</b>", parse_mode="HTML", reply_markup=kb(tr))

@dp.message(Command("artists"))
async def artists(m: Message):
    rows = DB.execute("SELECT rowid, artist FROM follows WHERE uid=? ORDER BY artist", (m.from_user.id,)).fetchall()
    if not rows: return await m.answer("🎤 Ты пока ни за кем не следишь.\nНажми «🎤 Следить за автором» под треком — я напишу, когда у него выйдет новое.")
    kbd = [[B(text=f"🎤 {a}"[:60], callback_data=f"art:{rid}"), B(text="✕", callback_data=f"unf:{rid}")] for rid, a in rows]
    await m.answer("🎤 <b>Мои авторы</b>\nНажми на имя — покажу его треки. ✕ — перестать следить.", parse_mode="HTML", reply_markup=InlineKeyboardMarkup(inline_keyboard=kbd))

@dp.message(Command("stats"))
async def stats(m: Message):
    if not ADMIN or m.from_user.id != ADMIN: return   # only the owner; nobody else even gets an answer
    users = DB.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    new = DB.execute("SELECT COUNT(*) FROM users WHERE joined>?", (int(time.time()) - 86400,)).fetchone()[0]
    d = DB.execute("SELECT dl, rec FROM stats WHERE day=?", (today(),)).fetchone() or (0, 0)
    await m.answer(f"👥 Пользователей: {users} (+{new} за сутки)\n⬇️ Скачиваний сегодня: {d[0]}\n🎙 Распознаваний сегодня: {d[1]}")

# ---------- buttons ----------
@dp.callback_query(F.data.startswith("yt:") | F.data.startswith("sc:"))
async def more(c: CallbackQuery):
    q = c.data[3:]
    await c.answer("Ищу…")
    try: tr = await (S.soundcloud(q) if c.data.startswith("sc:") else S.youtube(q))
    except Exception as e:
        logging.warning("yt search: %s", e); return await c.message.answer("Сейчас больше треков найти не получилось, попробуй чуть позже.")
    await c.message.answer(f"🔍 По запросу «{esc(q)}»:" if tr else "Ничего не нашлось.", parse_mode="HTML", reply_markup=kb(tr) if tr else None)

@dp.callback_query(F.data.startswith("dl:"))
async def dl(c: CallbackQuery):
    key = c.data[3:]; t = track(key)
    if not t: return await c.answer("Список устарел, повтори поиск", show_alert=True)
    await send_track(c.message, c.from_user.id, t, c)

def is_snippet(t: S.Track, seconds: float) -> bool:
    """A cut: SoundCloud's 30-second Go+ preview, or a file much shorter than the track says it is."""
    if seconds <= 0: return False
    if t.src == "sc" and seconds <= 31: return True
    return bool(t.dur) and t.dur > 45 and seconds < 0.6 * t.dur

async def send_track(msg: Message, uid: int, t: S.Track, c: CallbackQuery | None = None, fallback: bool = True) -> bool:
    """Sends the track; returns False (without sending) when only a cut of it exists and fallback is off."""
    if DB.execute("SELECT 1 FROM snipped WHERE key=?", (t.key,)).fetchone():
        if c: await c.answer()
        if fallback: await full_version(msg, t, uid)
        return False
    row = DB.execute("SELECT file_id FROM files WHERE key=?", (t.key,)).fetchone()
    if row and t.src == "sc" and not (DB.execute("SELECT secs FROM files WHERE key=?", (t.key,)).fetchone() or (0,))[0]:
        row = None   # cached before the cut check existed: download again and check it
    if not row and not allowed(uid, "dl"):
        if c: await c.answer()
        return await msg.answer(f"⏳ На сегодня всё: {FREE_DL} треков. Хочешь дальше без паузы?", reply_markup=pro_kb(uid))
    if c: await c.answer("Готовлю…" if not row else "")
    if row:
        await msg.answer_audio(row[0], reply_markup=track_kb(uid, t.key))
    else:
        note = await msg.answer("⏳ Загружаю трек…"); path = None
        try:
            pre = PREFETCHED.pop(t.key, None)
            if pre and os.path.exists(pre[0]): path, t2 = pre[0], pre[1]
            else:
                async with SEM: path, t2 = await S.download(t)
            if t2 is not t: t = t2; remember(t)
            secs = await S.audio_len(path)
            if is_snippet(t, secs):   # never send a 30-second cut as a song
                DB.execute("INSERT OR IGNORE INTO snipped VALUES (?)", (t.key,)); DB.execute("DELETE FROM files WHERE key=?", (t.key,)); DB.commit()
                if fallback: await full_version(msg, t, uid)
                return False
            sent = await msg.answer_audio(FSInputFile(path, filename=f"{t.label}.mp3"[:60]), title=t.title, performer=t.artist or None,
                                          duration=t.dur or None, reply_markup=track_kb(uid, t.key))
            DB.execute("INSERT OR REPLACE INTO files (key, file_id, secs) VALUES (?,?,?)", (t.key, sent.audio.file_id, int(secs))); DB.commit()
            count(uid, "dl")
        except Exception as e:
            logging.warning("download %s: %s", t.key, e)
            if "confirm you" in str(e) and "bot" in str(e):   # YouTube blocks the server: find the same song elsewhere
                await youtube_fallback(msg, t)
            elif fallback and t.src in ("sc", "yt", "audius", "jamendo"):
                # DRM on SoundCloud, a removed video...: never show this track again and send the same song from elsewhere
                DB.execute("INSERT OR IGNORE INTO snipped VALUES (?)", (t.key,)); DB.commit()
                bad = {k for (k,) in DB.execute("SELECT key FROM snipped")}
                alt = None
                try: alt = await S.same_song_elsewhere(t, skip=bad)
                except Exception as e2: logging.warning("alt for %s: %s", t.key, e2)
                if alt:
                    remember(alt); await note.delete(); note = await msg.answer("⏳ Этот файл закрыт — беру ту же песню с другой площадки…")
                    if await send_track(msg, uid, alt, fallback=False): return True
                why = f"\n\n🛠 Видно только тебе: {t.src} · {type(e).__name__}: {str(e)[:300]}" if ADMIN and uid == ADMIN else ""
                await msg.answer("Не получилось загрузить этот трек, и другой версии не нашёл." + why)
            else:
                if not fallback:   # the caller tries the next candidate: no error message for each one
                    DB.execute("INSERT OR IGNORE INTO snipped VALUES (?)", (t.key,)); DB.commit(); return False
                why = f"\n\n🛠 Видно только тебе: {t.src} · {type(e).__name__}: {str(e)[:300]}" if ADMIN and uid == ADMIN else ""
                await msg.answer("Не получилось загрузить этот трек. Попробуй другой из списка." + why)
            return
        finally:
            await note.delete()
            if path: shutil.rmtree(os.path.dirname(path), ignore_errors=True)
    DB.execute("INSERT OR REPLACE INTO recent VALUES (?,?,?)", (uid, t.key, int(time.time()))); event(uid, t.key, "dl")
    DB.execute("UPDATE users SET sent=sent+1 WHERE id=?", (uid,)); DB.commit()
    n = DB.execute("SELECT sent FROM users WHERE id=?", (uid,)).fetchone()[0]
    if SPONSOR and AD_EVERY and n % AD_EVERY == 0 and not user(uid)["vip"]: await msg.answer(SPONSOR)
    return True

VERSIONS = [("slowed", "Slowed"), ("sped up", "Sped up"), ("remix", "Remix")]
PREFETCHED: dict = {}   # key -> (path, track, time): a link's sound kept for 15 minutes for the «Звук из видео» button

async def full_version(msg: Message, t: S.Track, uid: int = 0):
    """The track turned out to be a cut: find a full version of the same song and send it at once (no lists)."""
    note = await msg.answer("⏳ Это был отрывок — ищу полную версию…")
    q = S.music_query(f"{t.artist} {t.title}")
    tr = []
    for job in (S.youtube(q, limit=6), S.soundcloud(q, limit=10), legal(q, limit=4)):   # YouTube first: SoundCloud has DRM locks
        try: tr += await job
        except Exception as e: logging.warning("full version: %s", e)
    want = S.relevant(tr, q)
    same = [x for x in want if x.key != t.key and S.songlike(x)]
    same.sort(key=lambda x: -(x.dur or 0))
    for x in same[:5]:
        remember(x)
        if await send_track(msg, uid, x, fallback=False):
            try: await note.delete()
            except Exception: pass
            return
    try: await note.edit_text("Полной версии этого трека пока нигде нет 😕")
    except Exception: pass

async def link_flow(m: Message, t: S.Track):
    """A link from TikTok / Instagram / YouTube: name the song first and offer a menu (sound from the video + versions).
    If the song can't be named, the sound from the video is sent straight away."""
    uid = m.from_user.id
    note = await m.answer("🔎 Узнаю, что за песня…")
    keep = tempfile.mkdtemp(prefix="fl_"); path = None
    try:
        row = DB.execute("SELECT file_id FROM files WHERE key=?", (t.key,)).fetchone()
        if row:
            path = os.path.join(keep, "a.mp3"); await bot.download(row[0], destination=path)
        else:
            async with SEM: got, t2 = await S.download(t)
            path = os.path.join(keep, "a.mp3"); shutil.move(got, path); shutil.rmtree(os.path.dirname(got), ignore_errors=True)
            if t2 is not t: t = t2; remember(t)
        res = None
        secs = await S.audio_len(path)
        known = DB.execute("SELECT artist, title FROM link_song WHERE key=?", (t.key,)).fetchone()
        if known: res = tuple(known)   # recognised before: no Shazam again
        # reels often start with talking (listen further in) and edits use sped up / slowed songs that Shazam misses:
        # try the normal speed first, then put the song back to its normal tempo and pitch (owner 2026-12-02)
        # Shazam slows down (retries) after many calls in a row: 8 s per try, 40 s in all, then give up (owner saw it hang 2026-12-02)
        # edits are mostly SPED UP: 0.8 is tried early (owner's reel 443RAVES — Eletrosoul was found that way)
        tries = [(0, 1.0), (0, 0.8), (15, 1.0), (15, 0.8), (0, 1.25), (0, 0.87), (30, 1.0), (15, 1.25), (0, 1.15)]
        t0 = time.time(); slow_note = False
        for start, speed in ([] if res else tries):
            if start and start + 8 > secs: continue
            if time.time() - t0 > 150: break
            if speed != 1.0 and not slow_note:   # the slow part: tell the person the bot is still working
                slow_note = True
                try: await note.edit_text("🔎 Не узнал с первого раза — пробую ускоренную и замедленную версии, до 2 минут…")
                except Exception: pass
            try:
                await S.to_wav(path, path + ".wav", seconds=15, start=start, speed=speed)
                res = await asyncio.wait_for(S.recognize(path + ".wav"), timeout=30)   # Shazam answers slowly when busy (13:10 log)
            except Exception as e: logging.warning("link recognize %s@%s: %r", start, speed, e)
            if res:
                if speed != 1.0: logging.info("link %s: recognised at speed %s", t.key, speed)
                break
        logging.info("link %s: %s s, recognized=%s", t.key, int(secs), res)
        if res and not known: DB.execute("INSERT OR REPLACE INTO link_song VALUES (?,?,?)", (t.key, res[0], res[1])); DB.commit()
        PREFETCHED[t.key] = (path, t, time.time())
        for k in [k for k, v in PREFETCHED.items() if time.time() - v[2] > 900]:
            shutil.rmtree(os.path.dirname(PREFETCHED.pop(k)[0]), ignore_errors=True)
        await note.delete()
        if not res:   # say it plainly instead of silently sending the sound (owner 2026-12-02)
            await send_track(m, uid, t)
            rows = [[B(text="🎥 Скачать видео", callback_data=f"vid:{t.key}")]] if can_video(uid, t.url) else []
            if t.artist and t.artist.lower() not in (t.title or "").lower():   # Instagram/TikTok name the sound's author
                q = S.music_query(t.artist)[:40]
                if q: rows.append([B(text=f"▶️ «{q}» на YouTube", callback_data=cut64(f"yt:{q}")), B(text="☁️ SoundCloud", callback_data=cut64(f"sc:{q}"))])
            return await m.answer("🤷 Shazam не узнал песню в этом видео — похоже, это авторский звук, полной версии у него нет. "
                                  "Знаешь название? Напиши — пришлю полную.", reply_markup=InlineKeyboardMarkup(inline_keyboard=rows) if rows else None)
        artist, title = res; q = f"{artist} {title}"
        q2 = f"{S.main_artist(artist)} {S.music_query(title)}"   # the main artist only: re-uploads rarely list all of them
        tr = []
        for r in await asyncio.gather(legal(q2, limit=4), S.soundcloud(q2, limit=8), S.youtube(q2, limit=6), return_exceptions=True):
            if isinstance(r, Exception): logging.warning("link search: %s", r)
            else: tr += r
        seen = set(); tr = [x for x in S.song_match(tr, artist, title) if x.key != t.key and not (x.key in seen or seen.add(x.key))][:5]
        remember(t)
        rows = [[B(text="🎬 Звук из видео", callback_data=f"dl:{t.key}")] + ([B(text="🎥 Видео", callback_data=f"vid:{t.key}")] if can_video(uid, t.url) else [])] \
               + kb(tr).inline_keyboard
        song = f"{S.main_artist(artist)}~{S.music_query(title)}"
        rows += [[B(text=label, callback_data=cut64(f"ver:{v}|{song}")) for v, label in VERSIONS]]
        await m.answer(f"🎵 Это <b>{esc(artist)} — {esc(title)}</b>\nЧто прислать?", parse_mode="HTML", reply_markup=InlineKeyboardMarkup(inline_keyboard=rows))
    except Exception as e:
        logging.warning("link %s: %s", t.key, e)
        try: await note.delete()
        except Exception: pass
        shutil.rmtree(keep, ignore_errors=True)
        await send_track(m, uid, t)   # fall back to the plain behaviour

def can_video(uid: int, url: str) -> bool:
    """TikTok / Instagram for everyone; YouTube only for the owner (owner 2026-12-03, checked here on the server)."""
    return S.video_ok(url) or (bool(ADMIN) and uid == ADMIN and S.is_yt(url))

@dp.callback_query(F.data.startswith("vid:"))
async def video(c: CallbackQuery):
    """The video itself from TikTok / Instagram (owner 2026-12-03): Free 4 a day, PRO without a limit."""
    uid = c.from_user.id; t = track(c.data[4:])
    if not t or not can_video(uid, t.url): return await c.answer("Видео можно скачать только из TikTok и Instagram", show_alert=True)
    row = DB.execute("SELECT file_id FROM files WHERE key=?", ("vid:" + t.key,)).fetchone()
    if not row and not allowed(uid, "vid"):
        await c.answer()
        return await c.message.answer(f"⏳ На сегодня всё: {FREE_VID} видео. С PRO — без ограничений.", reply_markup=pro_kb(uid))
    await c.answer("Готовлю видео…")
    if row: return await c.message.answer_video(row[0])
    note = await c.message.answer("⏳ Скачиваю видео…"); path = None
    try:
        async with SEM: path = await S.download_video(t.url)
        sent = await c.message.answer_video(FSInputFile(path, filename="flashmuz.mp4"), supports_streaming=True, caption="🎥 через @FlashMuz_bot")
        DB.execute("INSERT OR REPLACE INTO files (key, file_id, secs) VALUES (?,?,0)", ("vid:" + t.key, sent.video.file_id)); DB.commit()
        count(uid, "vid")
    except Exception as e:
        logging.warning("video %s: %s", t.key, e)
        why = f"\n\n🛠 Видно только тебе: {type(e).__name__}: {str(e)[:300]}" if ADMIN and uid == ADMIN else ""
        await c.message.answer("Не получилось скачать это видео — возможно, оно закрыто или больше 50 МБ." + why)
    finally:
        try: await note.delete()
        except Exception: pass
        if path: shutil.rmtree(os.path.dirname(path), ignore_errors=True)

@dp.callback_query(F.data.startswith("ver:"))
async def version(c: CallbackQuery):
    """Slowed / Sped up / Remix: the best full version is sent at once (cuts and short clips are skipped)."""
    v, q = c.data[4:].split("|", 1)
    await c.answer("Ищу…")
    artist, _, title = q.partition("~") if "~" in q else ("", "", q)   # old buttons carried «artist title» in one piece
    strip = lambda s: S.music_query(re.sub(r"(?i)\b(super\s+|ultra\s+)?(slowed|sped\s*up|speed\s*up|reverb|remix|nightcore)\b", " ", s))
    base = strip(title); query = f"{base} {v}".strip()   # by the song name: slowed / sped up uploads are by other people
    # never stop at the first search (owner 2026-12-02): several wordings, every platform, up to 8 candidates tried in turn
    words_for = {"slowed": ["slowed", "slowed reverb", "super slowed"], "sped up": ["sped up", "speed up", "nightcore"],
                 "remix": ["remix", "phonk remix", "funk remix", "edit"]}.get(v, [v])
    note = await c.message.answer("🔎 Ищу версию…")
    tried, sent = set(), False
    for alt in words_for:
        queries = [f"{base} {alt}"] + ([f"{S.main_artist(artist)} {base} {alt}"] if artist else [])
        tr = []
        for r in await asyncio.gather(*[j for q2 in queries for j in (S.youtube(q2, limit=8), S.soundcloud(q2, limit=8), legal(q2, limit=4))],
                                      return_exceptions=True):
            if isinstance(r, Exception): logging.warning("version: %s", r)
            else: tr += r
        need = alt.split()[-1:]   # «phonk remix» -> must say «remix»; «nightcore» -> «nightcore»
        good = S.song_match(tr, artist, base, need=need) if artist else \
               [x for x in S.relevant(tr, base) if all(w in x.title.lower() for w in need) and S.songlike(x)]
        good.sort(key=lambda x: -(x.dur or 0) if v == "slowed" else 0)
        for t in good:
            if t.key in tried or len(tried) >= 8: continue
            if DB.execute("SELECT 1 FROM snipped WHERE key=?", (t.key,)).fetchone(): continue   # cuts / DRM-locked files
            tried.add(t.key); remember(t)
            if await send_track(c.message, c.from_user.id, t, fallback=False): sent = True; break
        if sent or len(tried) >= 8: break
    try: await note.delete()
    except Exception: pass
    if sent: return
    logging.info("version %s «%s»: nothing after %d tries", v, base, len(tried))
    await c.message.answer(f"{ {'slowed': 'Slowed', 'sped up': 'Sped up', 'remix': 'Remix'}.get(v, v) }-версию этой песни не нашёл 😕")

async def youtube_fallback(msg: Message, t: S.Track):
    """YouTube refused the server: take the video's title and look for the same song on SoundCloud / Audius / Jamendo."""
    q = await S.yt_title(t.url) if t.src == "yt" else ""
    if not q and t.title not in ("Трек по ссылке", "Звук из видео"): q = S.music_query(f"{t.artist} {t.title}")
    if not q:
        return await msg.answer("YouTube не отдал этот трек. Напиши название — найду в другом месте.")
    if not S.real_words(q):   # an edit / tutorial: the title has no song in it
        return await msg.answer("YouTube не отдал ролик, а в его названии нет песни.\n\n🎙 Запиши экран с этой музыкой и отправь мне видео — я узнаю трек.")
    tr = []
    try: tr = await S.soundcloud(q, limit=5)
    except Exception as e: logging.warning("sc fallback: %s", e)
    tr += await legal(q, limit=3)
    tr = S.relevant(tr, q)
    if not tr:
        return await msg.answer(f"YouTube не отдал трек, и «{esc(q)}» больше нигде не нашёлся. Попробуй ссылку из TikTok или Instagram.", parse_mode="HTML")
    await msg.answer(f"YouTube не отдал файл, но я нашёл «{esc(q)}» в других местах:", parse_mode="HTML", reply_markup=kb(tr))

@dp.callback_query(F.data.startswith("fav:"))
async def fav(c: CallbackQuery):
    key, uid = c.data[4:], c.from_user.id
    if DB.execute("SELECT 1 FROM favs WHERE uid=? AND key=?", (uid, key)).fetchone():
        DB.execute("DELETE FROM favs WHERE uid=? AND key=?", (uid, key)); txt = "Убрано из избранного"
    else:
        DB.execute("INSERT INTO favs VALUES (?,?,?)", (uid, key, int(time.time()))); event(uid, key, "fav"); txt = "⭐ Добавлено в избранное"
    DB.commit()
    await c.answer(txt)
    try: await c.message.edit_reply_markup(reply_markup=track_kb(uid, key))
    except Exception: pass

@dp.callback_query(F.data.startswith("fol:"))
async def follow(c: CallbackQuery):
    t = track(c.data[4:])
    a = (t.artist or "").strip() if t else ""
    if not a: return await c.answer("У этого трека не указан автор", show_alert=True)
    DB.execute("INSERT OR IGNORE INTO follows (uid, artist) VALUES (?,?)", (c.from_user.id, a)); DB.commit()
    await c.answer(f"🎤 Слежу за «{a[:40]}». Напишу, когда выйдет новое.", show_alert=True)

@dp.callback_query(F.data.startswith("art:"))
async def artist_tracks(c: CallbackQuery):
    r = DB.execute("SELECT artist FROM follows WHERE rowid=? AND uid=?", (int(c.data[4:]), c.from_user.id)).fetchone()   # only his own row
    if not r: return await c.answer()
    await c.answer("Ищу…")
    tr = await S.jamendo(artist=r[0], limit=6, order="releasedate") or [t for t in await S.audius(query=r[0], limit=8) if t.artist.lower() == r[0].lower()]
    if not tr:
        try: tr = await S.youtube(r[0], limit=6)
        except Exception: tr = []
    await c.message.answer(f"🎤 <b>{esc(r[0])}</b>", parse_mode="HTML", reply_markup=kb(tr) if tr else None)

@dp.callback_query(F.data.startswith("unf:"))
async def unfollow(c: CallbackQuery):
    DB.execute("DELETE FROM follows WHERE rowid=? AND uid=?", (int(c.data[4:]), c.from_user.id)); DB.commit()
    await c.answer("Больше не слежу")
    try: await c.message.delete()
    except Exception: pass

# ---------- recognition: voice, audio, video, video note ----------
@dp.message(F.voice | F.audio | F.video | F.video_note | (F.document & F.document.mime_type.startswith("video/")))
async def recognize(m: Message):
    uid = m.from_user.id
    if not allowed(uid, "rec"): return await m.answer(f"⏳ На сегодня всё: {mins(FREE_REC)} распознавания. Хочешь дальше без паузы?", reply_markup=pro_kb(uid))
    f = m.voice or m.audio or m.video or m.video_note or m.document
    if (f.file_size or 0) > 20 << 20: return await m.answer("Файл слишком большой. Пришли отрывок покороче (до 20 МБ).")
    note = await m.answer("🎧 Слушаю…"); d = tempfile.mkdtemp(prefix="fr_")
    try:
        src, wav = os.path.join(d, "in"), os.path.join(d, "in.wav")
        await bot.download(f, destination=src)
        await S.to_wav(src, wav)
        res = await S.recognize(wav)
        if not res: return await m.answer("🤷 Не узнал трек. Попробуй отрывок, где музыка громче и без разговоров.")
        count(uid, "rec", min(REC_LISTEN, int(getattr(f, "duration", 0) or await S.audio_len(wav) or REC_LISTEN)))   # only a found song costs
        artist, title = res
        q = f"{artist} {title}"
        tr = await legal(q, limit=3)
        try: tr += await S.youtube(q, limit=3)
        except Exception: pass
        await m.answer(f"🎵 Это <b>{esc(artist)} — {esc(title)}</b>", parse_mode="HTML", reply_markup=kb(tr, f"yt:{q}"))
    except Exception as e:
        logging.warning("recognize: %s", e); await m.answer("Не получилось обработать файл, попробуй ещё раз.")
    finally:
        await note.delete(); shutil.rmtree(d, ignore_errors=True)

# ---------- the whole catalogue: one search for the mini app and inline mode ----------
async def catalogue(q: str, limit: int = 50) -> list:
    """YouTube (mainstream) + SoundCloud + Audius/Jamendo mixed (owner 2026-12-02): no hour-long mixes, no 30-second cuts."""
    yt, sc, lg = await asyncio.gather(S.youtube(q, limit=30), S.soundcloud(q, limit=15), legal(q, limit=8), return_exceptions=True)
    ok = lambda r: [] if isinstance(r, Exception) else r
    snipped = lambda t: DB.execute("SELECT 1 FROM snipped WHERE key=?", (t.key,)).fetchone()
    yt = [t for t in ok(yt) if S.songlike(t)]
    sc = [t for t in ok(sc) if (t.dur or 0) > 31 and not snipped(t)]
    tr, seen = [], set()
    for t in [x for trio in zip(yt, sc + [None] * len(yt), ok(lg) + [None] * len(yt)) for x in trio if x] + yt + sc + ok(lg):
        k = (t.artist.lower().strip(), t.title.lower().strip())
        if t.key in seen or k in seen: continue
        seen.add(t.key); seen.add(k); tr.append(t)
    return tr[:limit]

# ---------- inline mode (owner 2026-12-03): «@FlashMuz_bot песня» in any chat sends the track there ----------
# BotFather: /setinline (placeholder) and /setinlinefeedback 100% - without feedback the chosen song never arrives here.
STORE = int(os.environ.get("FM_STORE_CHAT") or ADMIN)   # where new files are uploaded once to get a file_id (deleted at once)
BOT_LINK = "https://t.me/FlashMuz_bot"
_inline_cache: dict = {}   # query -> (time, tracks): typing letter by letter must not search YouTube every time

def mm(s: int) -> str: return f"{s // 60}:{s % 60:02d}" if s else ""

async def file_for(t: S.Track) -> tuple[str | None, S.Track]:
    """A Telegram file_id for the track: cached, or downloaded, uploaded to STORE once and the upload deleted."""
    row = DB.execute("SELECT file_id FROM files WHERE key=?", (t.key,)).fetchone()
    if row: return row[0], t
    if not STORE: return None, t
    path = None
    try:
        async with SEM: path, t2 = await S.download(t)
        if t2 is not t: t = t2; remember(t)
        secs = await S.audio_len(path)
        if is_snippet(t, secs):
            DB.execute("INSERT OR IGNORE INTO snipped VALUES (?)", (t.key,)); DB.commit(); return None, t
        up = await bot.send_audio(STORE, FSInputFile(path, filename=f"{t.label}.mp3"[:60]), title=t.title, performer=t.artist or None,
                                  duration=t.dur or None, disable_notification=True)
        fid = up.audio.file_id
        DB.execute("INSERT OR REPLACE INTO files (key, file_id, secs) VALUES (?,?,?)", (t.key, fid, int(secs))); DB.commit()
        try: await up.delete()
        except Exception: pass
        return fid, t
    except Exception as e:
        logging.warning("inline download %s: %s", t.key, e)
        DB.execute("INSERT OR IGNORE INTO snipped VALUES (?)", (t.key,)); DB.commit(); return None, t
    finally:
        if path: shutil.rmtree(os.path.dirname(path), ignore_errors=True)

@dp.inline_query()
async def inline(q: InlineQuery):
    uid = q.from_user.id
    if is_banned(uid): return await q.answer([], cache_time=300, is_personal=True)
    text_ = S.clean(q.query)[:100]
    if len(text_) < 2:   # empty query: a hint, nothing to search yet
        return await q.answer([], cache_time=60, is_personal=False,
                              button=InlineQueryResultsButton(text="Напиши название песни 🎵", start_parameter="inline"))
    if uid != ADMIN and not rate_ok(("inl", uid), 30):
        return await q.answer([], cache_time=5, is_personal=True)
    hit = _inline_cache.get(text_.lower())
    if hit and time.time() - hit[0] < 600: tr = hit[1]
    else:
        try: tr = await asyncio.wait_for(catalogue(text_, limit=20), 8)   # Telegram waits ~10 s for an answer
        except asyncio.TimeoutError:
            try: tr = await asyncio.wait_for(legal(text_, limit=10), 1.5)
            except Exception: tr = []
        _inline_cache[text_.lower()] = (time.time(), tr)
        if len(_inline_cache) > 500: _inline_cache.clear()
        logq(uid, text_)
    # «📤 Отправить другу» types the exact song name: that very song goes first
    raw = (q.query or "").strip()
    exact = DB.execute("SELECT t.src,t.id,t.title,t.artist,t.url,t.dur,t.img,t.genre FROM tracks t JOIN files f ON f.key=t.key "
                       "WHERE substr(CASE WHEN t.artist!='' THEN t.artist||' — '||t.title ELSE t.title END,1,60)=? LIMIT 1", (raw,)).fetchone()
    if exact:
        e = S.Track(*exact); tr = [e] + [x for x in tr if x.key != e.key]
    res = []
    for t in tr:
        remember(t)
        row = DB.execute("SELECT file_id FROM files WHERE key=?", (t.key,)).fetchone()
        if row:   # already in Telegram: sent at once
            res.append(InlineQueryResultCachedAudio(id=cut64(t.key), audio_file_id=row[0]))
        else:     # a text placeholder with a button; the song replaces it as soon as it is ready (chosen_inline_result)
            res.append(InlineQueryResultArticle(
                id=cut64(t.key), title=t.label, description=" · ".join(x for x in (mm(t.dur or 0), {"yt": "YouTube", "sc": "SoundCloud"}.get(t.src, "FlashMuz")) if x),
                thumbnail_url=t.img or None,
                input_message_content=InputTextMessageContent(message_text=f"⏳ Загружаю: {esc(t.label)}", parse_mode="HTML"),
                reply_markup=InlineKeyboardMarkup(inline_keyboard=[[B(text="🎵 FlashMuz", url=BOT_LINK)]])))
    await q.answer(res[:20], cache_time=300, is_personal=False)

@dp.chosen_inline_result()
async def inline_chosen(r: ChosenInlineResult):
    if not r.inline_message_id: return   # a cached audio: already sent
    uid = r.from_user.id; t = track(r.result_id)
    if not t: return
    link_kb = lambda text: InlineKeyboardMarkup(inline_keyboard=[[B(text=text, url=BOT_LINK)]])
    cached = bool(DB.execute("SELECT 1 FROM files WHERE key=?", (t.key,)).fetchone())   # like the chat: a file already in Telegram is free
    if not cached and not allowed(uid, "dl"):
        return await bot.edit_message_text(inline_message_id=r.inline_message_id, text=f"⏳ На сегодня всё: {FREE_DL} треков. Без паузы — с PRO в боте.",
                                           reply_markup=link_kb("👑 PRO в FlashMuz"))
    fid, t = await file_for(t)
    if not fid:   # closed or cut: the same song from another site
        bad = {k for (k,) in DB.execute("SELECT key FROM snipped")}
        try: alt = await S.same_song_elsewhere(t, skip=bad)
        except Exception: alt = None
        if alt: remember(alt); fid, t = await file_for(alt)
    if not fid:
        return await bot.edit_message_text(inline_message_id=r.inline_message_id, text="Не получилось загрузить этот трек 😕 Попробуй другой.",
                                           reply_markup=link_kb("🎵 Найти в FlashMuz"))
    await bot.edit_message_media(inline_message_id=r.inline_message_id, media=InputMediaAudio(media=fid),
                                 reply_markup=link_kb("🎵 FlashMuz"))
    if not cached: count(uid, "dl")
    DB.execute("INSERT OR REPLACE INTO recent VALUES (?,?,?)", (uid, t.key, int(time.time()))); event(uid, t.key, "dl")
    DB.execute("UPDATE users SET sent=sent+1 WHERE id=?", (uid,)); DB.commit()

# ---------- broadcast + news (owner 2026-12-03): the owner writes to everyone or to chosen people from his cabinet ----------
DB.execute("CREATE TABLE IF NOT EXISTS news (id INTEGER PRIMARY KEY AUTOINCREMENT, text TEXT, btn TEXT, url TEXT, ts INTEGER, active INTEGER DEFAULT 1)")
DB.commit()
BCAST = {"state": "idle", "sent": 0, "failed": 0, "total": 0, "ts": 0}   # one broadcast at a time, progress for the cabinet

def bcast_kb(btn: str, url: str):
    return InlineKeyboardMarkup(inline_keyboard=[[B(text=btn, url=url)]]) if btn and url else None

async def deliver(uid: int, text: str, media: dict | None, btn: str, url: str) -> bool:
    """One message: photo/video with the text as caption (a long text goes as a second message), or just the text.
    Plain text only (no HTML), so nothing the owner types can break the message."""
    markup = bcast_kb(btn, url)
    from aiogram.exceptions import TelegramRetryAfter
    for _ in range(3):
        try:
            if media:
                cap = text if len(text) <= 1024 else None
                send = bot.send_photo if media["kind"] == "photo" else bot.send_video
                await send(uid, media["file_id"], caption=cap, reply_markup=markup if cap is not None or not text else None)
                if text and cap is None: await bot.send_message(uid, text, reply_markup=markup, disable_web_page_preview=True)
            else:
                await bot.send_message(uid, text, reply_markup=markup, disable_web_page_preview=True)
            return True
        except TelegramRetryAfter as e:   # Telegram asks to slow down: wait exactly as long as it says
            await asyncio.sleep(e.retry_after + 1)
        except Exception as e:            # blocked the bot, deleted account...: count as not delivered
            logging.info("broadcast %s: %s", uid, type(e).__name__); return False
    return False

async def broadcast(ids: list, text: str, media: dict | None, btn: str, url: str):
    BCAST.update(state="running", sent=0, failed=0, total=len(ids), ts=int(time.time()))
    for uid in ids:
        if await deliver(uid, text, media, btn, url): BCAST["sent"] += 1
        else: BCAST["failed"] += 1
        await asyncio.sleep(0.05)   # ~20 messages a second, under Telegram's limit of 30
    BCAST["state"] = "done"
    logging.info("broadcast done: %s", BCAST)

# ---------- text: a link or a search ----------
GENERIC_SOUND = re.compile(r"(?i)^(original|оригинальн|suara asli|son original|sonido original|som original|origineel|originalton|orijinal|âm thanh gốc|ses|audio original|original audio)")
async def tiktok_sound_name(url: str):
    """A TikTok link can lead to a SOUND page (/music/<name>-<id>), not to a video: yt-dlp cannot open it.
    Returns None (not a sound page), "" (a sound page with a generic name) or the real song name."""
    if "tiktok.com" not in url.lower(): return None
    final = url
    if "/music/" not in url:
        try:
            async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=8), headers={"User-Agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36"}) as ses:
                async with ses.get(url, allow_redirects=True) as r: final = str(r.url)
        except Exception as e:
            logging.warning("tiktok resolve: %s", e); return None
    mm = re.search(r"/music/(.+?)-(\d{8,})", final)
    if not mm: return None
    from urllib.parse import unquote
    name = " ".join(unquote(mm.group(1)).replace("-", " ").split())
    if GENERIC_SOUND.match(name) or len(re.findall(r"[A-Za-zА-Яа-яЁё]", name)) < 3: return ""
    return name
async def search_flow(m: Message, q: str):
    logq(m.from_user.id, q)
    tr = await legal(q, limit=6)
    await m.answer(f"🔍 По запросу «{esc(q)}»:" if tr else f"🔍 Ищу «{esc(q)}» везде — жми ниже.", parse_mode="HTML", reply_markup=kb(tr, f"yt:{q}", f"sc:{q}"))

@dp.message(F.text & ~F.text.startswith("/"))
async def text(m: Message):
    link = S.URL_RE.search(m.text)
    if link:
        snd = await tiktok_sound_name(link.group(0))
        if snd is not None:   # a link to a TikTok sound page, not a video (owner 2026-12-21)
            if snd: return await search_flow(m, snd[:100])
            return await m.answer("🎵 Это ссылка на звук TikTok, а не на видео, поэтому я не могу его открыть.\n\n"
                                  "Открой само видео, нажми «Поделиться» → «Копировать ссылку» и пришли её сюда.")
        t = S.link_track(link.group(0))
        known = track(t.key)   # keep the real title / author saved after the first download (re-sending a link must not wipe them)
        if known and known.title not in ("Трек по ссылке", "Звук из видео"): t = known
        else: remember(t)
        if t.src in ("link", "yt"): return await link_flow(m, t)   # YouTube / Shorts get the same menu as TikTok (owner 2026-12-02)
        return await send_track(m, m.from_user.id, t)
    q = S.clean(m.text)[:100]
    if not q: return
    logq(m.from_user.id, q)
    tr = await legal(q, limit=6)
    await m.answer(f"🔍 По запросу «{esc(q)}»:" if tr else f"🔍 Ищу «{esc(q)}» везде — жми ниже.", parse_mode="HTML", reply_markup=kb(tr, f"yt:{q}", f"sc:{q}"))

# ---------- new tracks of followed artists ----------
async def watch_artists():
    while True:
        await asyncio.sleep(FOLLOW_EVERY)
        for (a,) in DB.execute("SELECT DISTINCT artist FROM follows").fetchall():
            try:
                tr = await S.jamendo(artist=a, limit=5, order="releasedate")
                if not tr:
                    tr = [t for t in await S.youtube(a, limit=5) if a.lower() in (t.artist + " " + t.title).lower()]
            except Exception: continue
            first = not DB.execute("SELECT 1 FROM seen WHERE artist=?", (a,)).fetchone()   # first look: remember, do not notify
            fresh = [t for t in tr if not DB.execute("SELECT 1 FROM seen WHERE artist=? AND key=?", (a, t.key)).fetchone()]
            for t in fresh: DB.execute("INSERT OR IGNORE INTO seen VALUES (?,?)", (a, t.key))
            DB.commit()
            if first or not fresh: continue
            for (uid,) in DB.execute("SELECT uid FROM follows WHERE artist=? AND notify=1", (a,)).fetchall():
                try: await bot.send_message(uid, f"🔔 Новое у <b>{esc(a)}</b>", parse_mode="HTML", reply_markup=kb(fresh[:3]))
                except Exception: pass
                await asyncio.sleep(0.05)   # Telegram allows ~30 messages a second
            await asyncio.sleep(2)

async def main():
    import sys, web
    asyncio.create_task(watch_artists())
    if WEBAPP_URL:
        await web.start(sys.modules[__name__], WEB_PORT)
        try: await bot.set_chat_menu_button(menu_button=MenuButtonWebApp(text="▶ Открыть", web_app=WebAppInfo(url=WEBAPP_URL)))
        except Exception as e: logging.warning("menu button: %s", e)
    await dp.start_polling(bot)
if __name__ == "__main__": asyncio.run(main())
