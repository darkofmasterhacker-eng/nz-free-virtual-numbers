# NZ Virtual Numbers

**Developer: Nawab Zada Hacker ☠️🦅**

Premium virtual numbers & live OTP website with Firebase Auth, Realtime Database, hidden admin panel, WhatsApp channel gate, and secure IVASMS API proxy on Vercel.

---

## Features

- 🔒 **Tool lock gate** — users must follow WhatsApp channels then Verify to unlock
- 📱 **Services + Countries + Numbers** — loads from your IVASMS panel via secure proxy
- 💬 **Live OTPs** — per-number poll + global live feed
- 👤 **User login/register** — Firebase Auth; profile shows numbers & OTP history
- 🔐 **Hidden admin panel** — path `/nz-secure-admin-x7k9p2` (not guessable)
- 📊 **Admin sees** — users, emails, IPs, visitor IPs, number usage counts
- 🛡️ **API key never in frontend** — only Vercel env `IVASMS_API_KEY`
- 📈 **SEO** — meta tags, blog, about, robots.txt, sitemap.xml

---

## Deploy on Vercel + GitHub

1. Push this folder to a GitHub repo.
2. Import project in [Vercel](https://vercel.com) → connect the repo.
3. **Environment Variables** (Project → Settings → Environment Variables):
   - `IVASMS_API_KEY` = your ivasms panel API key
   - `IVASMS_API_URL` = your panel API base URL (e.g. `https://your-panel.com` or `https://api.ivasms.com`)
4. Deploy. Site will be live.

### Local test

```bash
# optional: vercel CLI
npm i -g vercel
vercel dev
```

Set env vars in Vercel dashboard; for local use `.env` is not committed (see `.env.example`).

---

## Firebase setup

1. Project already configured: `nz-virtual-numbers`
2. Enable **Authentication → Email/Password**
3. Enable **Realtime Database**
4. Paste rules from `firebase-rules.json` into RTDB Rules tab → Publish
5. **Create admin user:**
   - Authentication → Add user (your Gmail + password)
   - Realtime Database → create:
     ```
     admins/
       {YOUR_USER_UID}: true
     ```
     Optional:
     ```
     adminsByEmail/
       your@gmail,com: true
     ```
     (dots in email replaced with commas)

---

## Admin panel access

- URL: `https://YOUR_DOMAIN/nz-secure-admin-x7k9p2`
- Login with the Firebase Auth email/password of the admin user you created
- No password is stored in any frontend file

---

## IVASMS API connection

All browser calls go to `/api/proxy?action=...`  
Server uses `IVASMS_API_KEY` and `IVASMS_API_URL`.

Supported actions:

| action         | params              | purpose                |
|----------------|---------------------|------------------------|
| getServices    | —                   | list services          |
| getCountries   | service             | countries for service  |
| getNumbers     | service, country    | available numbers      |
| getOtps        | number              | SMS for one number     |
| getLiveOtps    | —                   | global live messages   |
| getAllNumbers  | —                   | all numbers            |
| getBalance     | —                   | panel balance          |

If your panel uses different paths, edit `api/proxy.js` endpoint map (and alt paths). Auth header is `Bearer <key>`; change to query/`X-Api-Key` if your panel needs it.

---

## File structure

```
nz-virtual-numbers/
├── index.html              # Home + numbers + live OTP
├── login.html              # Login / Register
├── profile.html            # User history
├── about.html              # About + SEO
├── blog.html               # Guides + SEO
├── robots.txt
├── sitemap.xml
├── vercel.json             # Routes, headers, admin rewrite
├── package.json
├── firebase-rules.json     # Copy to Firebase RTDB rules
├── api/
│   ├── proxy.js            # Secure IVASMS proxy
│   └── track.js            # IP helper
├── admin/
│   └── index.html          # Hidden admin UI
└── public/
    ├── css/style.css
    └── js/
        ├── firebase-config.js
        └── app.js
```

---

## Security notes

- Admin path is non-obvious: `/nz-secure-admin-x7k9p2`
- API key only on server (Vercel env)
- Firebase rules: users read/write own data; admins read logs
- No admin password in source code

---

## After deploy checklist

1. [ ] Set `IVASMS_API_KEY` + `IVASMS_API_URL` on Vercel
2. [ ] Firebase Auth Email/Password ON
3. [ ] RTDB rules published from `firebase-rules.json`
4. [ ] Create admin user + `admins/{uid}: true`
5. [ ] Open site → follow channels → Verify unlock
6. [ ] Test service → country → numbers → OTP
7. [ ] Login user → check profile history
8. [ ] Open `/nz-secure-admin-x7k9p2` with admin account

---

© Nawab Zada Hacker ☠️🦅 · NZ Virtual Numbers
