"""«Для тебя»: picks music by the user's taste from what they listen to, download and save (no neural nets).
Signals: favourite = 3, download = 2, 30-second listen = 1 (fresher actions count more).
Candidates: 1) «people like you» — others who took the same tracks also took these; 2) more by the favourite artists;
3) trending in the favourite genres. Tracks the user already has are never suggested."""
import asyncio, math, time
from collections import Counter
import sources as S

W = {"fav": 3.0, "dl": 2.0, "play": 1.0}

def profile(B, uid: int):
    now = time.time(); keys = Counter(); artists = Counter(); genres = Counter()
    for key, kind, ts in B.DB.execute("SELECT key, kind, ts FROM events WHERE uid=? ORDER BY ts DESC LIMIT 400", (uid,)):
        w = W.get(kind, 1.0) * math.exp(-(now - ts) / (30 * 86400))   # a month old counts ~1/3
        keys[key] += w
        t = B.track(key)
        if t:
            if t.artist: artists[t.artist] += w
            if t.genre: genres[t.genre] += w
    return keys, artists, genres

def people_like_you(B, uid: int, mine: Counter, limit=30) -> Counter:
    if not mine: return Counter()
    top = [k for k, _ in mine.most_common(40)]
    marks = ",".join("?" * len(top))
    others = Counter(u for (u,) in B.DB.execute(f"SELECT uid FROM events WHERE key IN ({marks}) AND uid != ?", (*top, uid)))
    out = Counter()
    for other, shared in others.most_common(50):
        for (k,) in B.DB.execute("SELECT DISTINCT key FROM events WHERE uid=? ORDER BY ts DESC LIMIT 60", (other,)):
            if k not in mine: out[k] += shared
    return Counter(dict(out.most_common(limit)))

async def for_you(B, uid: int, limit=60) -> dict:
    mine, artists, genres = profile(B, uid)
    if not mine:
        res = await asyncio.gather(S.yt_songs(S.HITS_Q), S.audius(trending=True, limit=limit), return_exceptions=True)
        y, a = [[] if isinstance(r, Exception) else r for r in res]
        y = [t for t in y if S.songlike(t, 90, 480)]
        trend = ([x for pair in zip(y, a) for x in pair] + y[len(a):] + a[len(y):])[:limit]
        return {"tracks": trend, "why": "Слушай и сохраняй треки — подборка подстроится под тебя", "personal": False}
    have = set(mine) | {k for (k,) in B.DB.execute("SELECT key FROM favs WHERE uid=?", (uid,))}
    score: Counter = Counter(); pool = {}
    for k, w in people_like_you(B, uid, mine).items():
        t = B.track(k)
        if t: pool[k] = t; score[k] += 2.0 * w
    jobs = [S.audius(query=a, limit=8) for a, _ in artists.most_common(3)] + \
           [S.audius(trending=True, genre=g, limit=10) for g, _ in genres.most_common(2)] + \
           [S.youtube(S.main_artist(a), limit=8) for a, _ in artists.most_common(2)] + \
           [S.soundcloud(S.main_artist(a), limit=6) for a, _ in artists.most_common(2)]   # the big catalogue (owner 2026-12-02)
    results = await asyncio.gather(*jobs, return_exceptions=True)
    top_artists = {a.lower(): w for a, w in artists.most_common(3)}
    for res in results:
        if isinstance(res, Exception): continue
        for t in res:
            if t.src in ("yt", "sc") and not S.songlike(t, 60, 600): continue   # no cuts, no mixes
            if B.DB.execute("SELECT 1 FROM snipped WHERE key=?", (t.key,)).fetchone(): continue
            pool.setdefault(t.key, t)
            text = f"{t.artist} {t.title}".lower()   # YouTube channels are named «ArtistVEVO», «Artist - Topic»...
            hit = max([w for a, w in top_artists.items() if S.main_artist(a).lower() in text] or [0])
            score[t.key] += hit * 1.5 + genres.get(t.genre, 0) + 0.3
    picks, per_artist = [], Counter()
    for k, _ in score.most_common():
        t = pool[k]
        if k in have or per_artist[t.artist] >= 3: continue   # variety: at most 3 songs of one artist
        per_artist[t.artist] += 1; picks.append(t)
        if len(picks) >= limit: break
    # owner 2026-12-02: «Для тебя» must show the big catalogue too - every second track is a fresh YouTube hit
    try: hits = [h for h in await S.yt_songs(S.HITS_Q) if h.key not in have and h.key not in {p.key for p in picks}]
    except Exception: hits = []
    mixed = [x for pair in zip(picks, hits) for x in pair] + picks[len(hits):] + hits[len(picks):]
    picks = mixed[:limit]
    names = [a for a, _ in artists.most_common(2)]
    why = f"Потому что ты слушаешь {' и '.join(names)}" if names else "По твоим трекам"
    return {"tracks": picks, "why": why, "personal": True}
