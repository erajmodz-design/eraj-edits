# FlashMuz (Telegram music bot)

Search text -> buttons -> mp3. Free sources first (Audius: no key, phonk/independent artists; Jamendo: Creative Commons), then buttons «▶️ YouTube» and «☁️ SoundCloud» (yt-dlp search). Audius/Jamendo commercial use (PRO) must be cleared first: Jamendo asks to write licensing@jamendo.com before monetising; check Audius API terms. Links from TikTok /
Instagram / YouTube / SoundCloud / VK (yt-dlp) -> mp3. Voice / video / video note -> Shazam (shazamio) -> buttons.
/favorites, /recent, /artists (follow an artist, a notice every FM_FOLLOW_HOURS when he has something new), /stats for
the owner only. Daily limits FM_FREE_DL / FM_FREE_REC (VIP column = no limits; Stars payments not built yet).
Checked here: code imports, limits, links, database. NOT checked from the cloud: Telegram, Jamendo, YouTube, Shazam
(hosts blocked here) - the first real test is on the owner's server.

## Server setup (Ubuntu 22.04/24.04, as root, from the phone via Termius)
```
apt update && apt install -y python3-venv ffmpeg git
git clone https://github.com/erajmodz-design/eraj-edits.git && cd eraj-edits && git checkout ccr-0ecbaab0-z35f7v
cd tools/flashmuz && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp env.example .env && nano .env      # paste BOT_TOKEN and JAMENDO_CLIENT_ID here (Ctrl+O, Enter, Ctrl+X)
cp flashmuz.service /etc/systemd/system/ && systemctl daemon-reload && systemctl enable --now flashmuz
systemctl status flashmuz             # must say «active (running)»; logs: journalctl -u flashmuz -f
```
Update later: `cd eraj-edits && git pull && systemctl restart flashmuz`.

## Keys (never in chat)
- `BOT_TOKEN`: @BotFather -> /newbot.
- `JAMENDO_CLIENT_ID`: free key at developer.jamendo.com.
- `YT_COOKIES` (optional): path to a cookies.txt if YouTube shows «sign in to confirm you're not a bot».
- `FM_ADMIN_ID`: the owner's Telegram id (@userinfobot), only he gets /stats.
- `FM_SPONSOR` + `FM_AD_EVERY`: one sponsor line after every N-th track (0 = no ads; start with none).
