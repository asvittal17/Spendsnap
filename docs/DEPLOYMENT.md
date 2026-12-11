# Deploying SpendSnap

SpendSnap is one Node.js service (API + MCP + built dashboard) plus a Postgres database.
Recommended free setup: **Neon** (database) + **Render** (hosting).

## 1. Database: Neon

1. Sign up at https://neon.tech and create a project (region: Singapore or Mumbai if available).
2. Copy the **connection string**. It looks like
   `postgresql://user:password@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`

> Render's own free Postgres also works, but it expires after 30 days. Neon's free tier doesn't.

## 2. Code: GitHub

```bash
cd SpendSnap
git init
git add .
git commit -m "SpendSnap v1"
git branch -M main
git remote add origin https://github.com/<you>/spendsnap.git
git push -u origin main
```

`.env` files are ignored by `.gitignore`, so no secrets are pushed.

## 3. Hosting: Render

**Option A, Blueprint (uses `render.yaml`):**
1. https://dashboard.render.com → **New → Blueprint** → select the repo.
2. When asked, paste the Neon connection string into `DATABASE_URL`. `JWT_SECRET` is generated for you.
3. Click **Apply**. The first build takes about 3–5 minutes.

**Option B, manual Web Service:**

| Setting | Value |
|---|---|
| Runtime | Node |
| Build command | `npm run build` |
| Start command | `npm start` |
| Health check path | `/api/health` |
| Env vars | `NODE_ENV=production`, `DATABASE_URL=<neon url>`, `JWT_SECRET=<long random string>` |

`APP_URL` is optional on Render: the app reads `RENDER_EXTERNAL_URL` automatically. Set it only if you
use a custom domain.

On first start the app creates its tables and seeds the demo accounts and requests.

## 4. Check it works

- `https://<your-app>.onrender.com/api/health` returns `{"ok":true}`
- Open the app and sign in as **Employee** → **Connect Claude** → **Generate connector link**
- Add the link in Claude (see README) and ask: *"How much have I spent this month?"*

## Notes

- **Free Render services sleep** after about 15 minutes idle; the first request then takes ~30–50s.
  Before recording the demo or sending the link, open the app once to wake it. A free uptime pinger
  (for example UptimeRobot hitting `/api/health` every 10 minutes) keeps it awake.
- **Rotating secrets:** changing `JWT_SECRET` signs everyone out of the dashboard. MCP links are
  separate: regenerate them from the Connect Claude page.
- **Re-seeding production:** don't. `db:reset` drops all tables. Use it locally only.

## What to submit

1. **Live app:** `https://<your-app>.onrender.com` with the demo logins from the README.
2. **MCP link:** generate it while signed in as the employee, and include the Connect Claude steps.
   Anyone with that link can submit requests as that employee. That's fine for a demo account; you can
   regenerate it afterwards.
