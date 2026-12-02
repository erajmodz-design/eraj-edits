# FlashMuz (Telegram music bot)

Search text -> buttons -> mp3. Free sources first (Audius: no key, phonk/independent artists; Jamendo: Creative Commons), then buttons «▶️ YouTube» and «☁️ SoundCloud» (yt-dlp search). Audius/Jamendo commercial use (PRO) must be cleared first: Jamendo asks to write licensing@jamendo.com before monetising; check Audius API terms. Links from TikTok /
Instagram / YouTube / SoundCloud / VK (yt-dlp) -> mp3. Voice / video / video note -> Shazam (shazamio) -> buttons.
/favorites, /recent, /artists (follow an artist, a notice every FM_FOLLOW_HOURS when he has something new), /stats for
the owner only. Daily limits FM_FREE_DL / FM_FREE_REC (VIP column = no limits; Stars payments not built yet).
Checked here: code imports, limits, links, database. NOT checked from the cloud: Telegram, Jamendo, YouTube, Shazam
(hosts blocked here) - the first real test is on the owner's server.

## Server setup (Ubuntu 24.04, user `ubuntu`, from the phone via Termius)
The repo is private: the server reads it with a read-only deploy key (`~/.ssh/github`, added in GitHub repo settings).
```
sudo apt update && sudo apt install -y python3-venv ffmpeg git
ssh-keygen -t ed25519 -N "" -f ~/.ssh/github -C flashmuz-server && cat ~/.ssh/github.pub   # add as a read-only deploy key
cd ~ && GIT_SSH_COMMAND="ssh -i ~/.ssh/github -o StrictHostKeyChecking=accept-new" git clone --depth 1 --filter=blob:none --sparse -b ccr-0ecbaab0-z35f7v git@github.com:erajmodz-design/eraj-edits.git && cd eraj-edits && git sparse-checkout set tools/flashmuz && git config core.sshCommand "ssh -i ~/.ssh/github"
cd ~/eraj-edits/tools/flashmuz && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp env.example .env && nano .env      # BOT_TOKEN, JAMENDO_CLIENT_ID, FM_ADMIN_ID (Ctrl+O, Enter, Ctrl+X)
sudo cp flashmuz.service /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl enable --now flashmuz
systemctl status flashmuz             # «active (running)»; logs: journalctl -u flashmuz -f
```
Update later: `cd ~/eraj-edits && git pull && sudo systemctl restart flashmuz`.

## Mini app (Telegram Web App)
`web.py` serves `webapp/` and a JSON API from inside the bot (127.0.0.1:8080); Caddy gives https on
`51-83-130-10.sslip.io` (free certificate, no domain). Every API call is checked with Telegram's initData signature.
Search, 30-second previews, download to chat, favourites, profile with Free limits, PRO for Stars (`/pro` too),
recognition from the microphone. Setup:
```
sudo apt install -y caddy && sudo cp ~/eraj-edits/tools/flashmuz/Caddyfile /etc/caddy/Caddyfile && sudo systemctl reload caddy
echo "FM_WEBAPP_URL=https://51-83-130-10.sslip.io/app/" >> ~/eraj-edits/tools/flashmuz/.env && sudo systemctl restart flashmuz
```

## Keys (never in chat)
- `BOT_TOKEN`: @BotFather -> /newbot.
- `JAMENDO_CLIENT_ID`: free key at developer.jamendo.com.
- `YT_COOKIES` (optional): path to a cookies.txt if YouTube shows «sign in to confirm you're not a bot».
- `FM_ADMIN_ID`: the owner's Telegram id (@userinfobot), only he gets /stats.
- `FM_SPONSOR` + `FM_AD_EVERY`: one sponsor line after every N-th track (0 = no ads; start with none).
