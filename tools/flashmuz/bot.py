"""FlashMuz: Telegram music bot. No forced subscriptions, rare ads. Token comes from the BOT_TOKEN env var on the server."""
import asyncio, logging, os, shutil, sqlite3, time
from aiogram import Bot, Dispatcher, F
from aiogram.filters import Command, CommandStart
from aiogram.types import CallbackQuery, FSInputFile, InlineKeyboardButton, InlineKeyboardMarkup, Message
import sources as S

logging.basicConfig(level=logging.INFO)
bot = Bot(os.environ["BOT_TOKEN"]); dp = Dispatcher()
DB = sqlite3.connect(os.environ.get("FM_DB", "flashmuz.db"), check_same_thread=False)
DB.execute("CREATE TABLE IF NOT EXISTS files (key TEXT PRIMARY KEY, file_id TEXT)")   # Telegram remembers sent files: repeat = no upload
DB.execute("CREATE TABLE IF NOT EXISTS stats (day TEXT, n INTEGER, PRIMARY KEY(day))")
DB.execute("CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, sent INTEGER DEFAULT 0)")
DB.commit()
CACHE: dict[str, S.Track] = {}   # tracks of the latest result lists, so a button press knows what to download
SEM = asyncio.Semaphore(2)       # a 1-core server converts two tracks at once at most
SPONSOR = os.environ.get("FM_SPONSOR", "")        # e.g. "Монтаж и эдиты: @eraj_editz"; empty = no sponsor line
AD_EVERY = int(os.environ.get("FM_AD_EVERY", "0"))  # 0 = never; N = one sponsor line after every N-th track of a user

def kb(tracks, more=None):
    rows = []
    for t in tracks:
        CACHE[t.key] = t
        rows.append([InlineKeyboardButton(text=t.label, callback_data=f"dl:{t.key}")])
    if more: rows.append([InlineKeyboardButton(text="Больше треков ➡️", callback_data=more)])
    if len(CACHE) > 3000:
        for k in list(CACHE)[:1500]: CACHE.pop(k, None)
    return InlineKeyboardMarkup(inline_keyboard=rows)

@dp.message(CommandStart())
async def start(m: Message):
    await m.answer("🎵 <b>FlashMuz</b>\n\nНапиши название трека или исполнителя, я пришлю mp3.\n\n"
                   "/phonk — фонк для эдитов\n/top — популярное сейчас", parse_mode="HTML")

@dp.message(Command("phonk"))
async def phonk(m: Message):
    tr = await S.jamendo(tag="phonk", limit=8) or await S.jamendo(query="phonk", limit=8)
    await m.answer("🔥 Фонк (без авторских прав, можно в эдиты):" if tr else "Пока пусто, попробуй поиск.", reply_markup=kb(tr, "yt:phonk") if tr else None)

@dp.message(Command("top"))
async def top(m: Message):
    tr = await S.jamendo(limit=10)
    await m.answer("⭐ Популярное сейчас:" if tr else "Топ пока не настроен.", reply_markup=kb(tr, "yt:top music") if tr else None)

@dp.callback_query(F.data.startswith("yt:"))
async def more(c: CallbackQuery):
    q = c.data[3:]
    await c.answer("Ищу…")
    try: tr = await S.youtube(q)
    except Exception as e:
        logging.warning("yt search: %s", e); return await c.message.answer("Больше треков сейчас недоступно, попробуй позже.")
    await c.message.answer(f"Нашёл по «{q}»:" if tr else "Ничего не нашлось.", reply_markup=kb(tr) if tr else None)

@dp.message(F.text & ~F.text.startswith("/"))
async def search(m: Message):
    q = S.clean(m.text)[:100]
    tr = await S.jamendo(query=q, limit=6)
    await m.answer(f"Нашёл по «{q}»:" if tr else f"В свободной музыке «{q}» нет, жми «Больше».",
                   reply_markup=kb(tr, f"yt:{q}") if tr else InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text="Больше треков ➡️", callback_data=f"yt:{q}")]]))

@dp.callback_query(F.data.startswith("dl:"))
async def dl(c: CallbackQuery):
    key = c.data[3:]; t = CACHE.get(key)
    row = DB.execute("SELECT file_id FROM files WHERE key=?", (key,)).fetchone()
    if row:
        await c.answer(); await c.message.answer_audio(row[0]); return await after(c)
    if not t: return await c.answer("Список устарел, повтори поиск", show_alert=True)
    await c.answer("Готовлю…")
    note = await c.message.answer("⏳ Скачиваю…")
    path = None
    try:
        async with SEM: path = await S.download(t)
        sent = await c.message.answer_audio(FSInputFile(path), title=t.title, performer=t.artist, duration=t.dur or None)
        DB.execute("INSERT OR REPLACE INTO files VALUES (?,?)", (key, sent.audio.file_id)); DB.commit()
    except Exception as e:
        logging.warning("download %s: %s", key, e); await c.message.answer("Не получилось скачать этот трек, попробуй другой.")
    finally:
        await note.delete()
        if path: shutil.rmtree(os.path.dirname(path), ignore_errors=True)
    await after(c)

async def after(c: CallbackQuery):
    DB.execute("INSERT INTO stats VALUES (?,1) ON CONFLICT(day) DO UPDATE SET n=n+1", (time.strftime("%Y-%m-%d"),))
    DB.execute("INSERT INTO users (id,sent) VALUES (?,1) ON CONFLICT(id) DO UPDATE SET sent=sent+1", (c.from_user.id,)); DB.commit()
    n = DB.execute("SELECT sent FROM users WHERE id=?", (c.from_user.id,)).fetchone()[0]
    if SPONSOR and AD_EVERY and n % AD_EVERY == 0: await c.message.answer(SPONSOR)

async def main(): await dp.start_polling(bot)
if __name__ == "__main__": asyncio.run(main())
