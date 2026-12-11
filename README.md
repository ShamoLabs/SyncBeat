# SyncBeat

সবাই একসাথে একই গান শোনার web app। YouTube search, YouTube/Facebook/Instagram/TikTok/যেকোনো লিংক paste, অথবা audio/video upload — সব device-এ একই মুহূর্তে বাজে।

## ১) নিজের PC-তে চালানো (Windows)
PowerShell-এ একবার:
    winget install OpenJS.NodeJS.LTS
    winget install yt-dlp.yt-dlp
    winget install Gyan.FFmpeg
(install-এর পর PowerShell বন্ধ করে নতুন করে খোলো।) তারপর `start.bat` ডাবল-ক্লিক → http://localhost:3000
একই Wi-Fi-র অন্য ফোন: page-এর QR scan করো (LAN IP অটো বসে যায়)। Windows Firewall জিজ্ঞেস করলে "Allow" দাও।

## ২) Internet-এ live করা — সবচেয়ে সহজ ও নির্ভরযোগ্য (ফ্রি)
PC চালু রেখে Cloudflare Tunnel:
    winget install Cloudflare.cloudflared
    cloudflared tunnel --url http://localhost:3000
এটা `https://xxxx.trycloudflare.com` দেবে — এটাই তোমার public site। বন্ধুদের লিংক পাঠাও।
কেন এটা সেরা: তোমার বাসার IP দিয়ে YouTube/FB/IG আনে, তাই block হয় না। স্থায়ী নিজের domain চাইলে Cloudflare-এ free account + named tunnel বানাও।

## ৩) 24/7 server-এ host (Docker)
`Dockerfile` ready। Railway / Render / Fly.io / যেকোনো VPS-এ এই folder deploy করো (Docker detect হবে, PORT অটো)। VPS হলে:
    docker build -t syncbeat . && docker run -d --restart=always -p 3000:3000 syncbeat
সামনে Caddy/Cloudflare দিয়ে HTTPS বসাও (WebSocket চালু থাকতে হবে)।
**সতর্কতা:** cloud/datacenter IP থেকে YouTube প্রায়ই "Sign in to confirm you're not a bot" দিয়ে block করে। সমাধান: browser-এ YouTube login করে "Get cookies.txt LOCALLY" extension দিয়ে cookies.txt export করো, server-এ রেখে env দাও: `YTDLP_COOKIES=/app/cookies.txt`। (আলাদা/থ্রোওয়ে account ব্যবহার করো।) এজন্যই PC + Tunnel বেশি নির্ভরযোগ্য।

## রক্ষণাবেক্ষণ
- YouTube/FB/IG প্রায়ই বদলায়: মাসে একবার `yt-dlp -U` (Docker-এ প্রতি start-এ অটো)।
- ২৪ ঘণ্টার পুরনো গান অটো delete হয়। লিংক থেকে আনা audio সর্বোচ্চ ১ ঘণ্টার; upload ২০০MB।
- Facebook/Instagram শুধু public post। Private হলে error দেখাবে।
- Sync tuning: কোনো device দেরিতে বাজলে (Bluetooth) সেই device-এ স্লাইডার বাড়াও; মনে রাখে।

## সীমাবদ্ধতা ও আইন
এই app লিংক থেকে audio নামিয়ে বাজায় — YouTube/Meta-র ToS এটা অনুমোদন করে না এবং কপিরাইট প্রযোজ্য হতে পারে। বন্ধু/পরিবারের private ব্যবহারের জন্য ঠিক আছে; public বা পয়সা নিয়ে চালালে legal দেখে নাও।

## Render-এ free website (GitHub দিয়ে)
1. github.com-এ নতুন repo বানাও, এই folder-এর ভেতরের সব file upload করো (zip নয়, খুলে)।
2. render.com → New → Web Service → repo বেছে নাও → Docker, Instance Type: Free। (render.yaml আছে।)
3. Deploy শেষে `https://syncbeat-xxxx.onrender.com` পাবে — এটাই public site।
4. YouTube block করলে: Environment → Secret Files → `cookies.txt` (Netscape format) যোগ করো, আর env `YTDLP_COOKIES=/etc/secrets/cookies.txt` দাও।
Free plan: ১৫ মিনিট কেউ না ঢুকলে ঘুমায় (জাগতে ~১ মিনিট), room/queue মুছে যায়।

## Oracle Cloud / VPS-এ (24/7, ঘুমায় না)
VM-এ Ubuntu নিয়ে এই folder আপলোড করে: `sudo bash deploy/vps-setup.sh yourname.duckdns.org`
(duckdns.org-এ free subdomain নিয়ে VM-এর public IP বসাও। Caddy অটো HTTPS দেয়।) ARM VM-ও সাপোর্ট করে।
