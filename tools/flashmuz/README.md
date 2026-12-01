# FlashMuz (Telegram music bot)

Search text -> buttons -> mp3. Legal source first (Jamendo), YouTube behind «Больше треков». Not tested against
real Telegram/YouTube from the cloud (no access): first real test is on the owner's server.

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
- `FM_SPONSOR` + `FM_AD_EVERY`: one sponsor line after every N-th track (0 = no ads; start with none).
