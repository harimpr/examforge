# ExamForge AI — Limited Edition: Deployment Guide (no coding)

You deploy it yourself in your own Vercel account. Never share passwords or secret keys with anyone, including in chat.

## What this is
Static website + small server functions. This is the simplest Vercel fit: no build step, nothing to install, free tier friendly.
Limits enforced on the server: **3 uploads total** (PDF or paste), **max 10 questions** per generation, **question paper download only**, **no admin page**.

## Step 1 — Database (Supabase, free) — 5 minutes
1. Go to supabase.com, sign in, **New project**. Name: `examforge`. Set a database password and save it safely (you will not paste it anywhere here).
2. Open **SQL Editor → New query**, paste everything from `supabase/schema.sql`, click **Run**.
3. Open **Project Settings → API**. You will need two values in Step 3:
   - **Project URL** → goes into `SUPABASE_URL`
   - **secret key** → goes into `SUPABASE_SERVICE_ROLE_KEY`. New projects show `sb_secret_...`; older projects show a legacy `service_role` JWT starting `eyJ`. Both work. Do NOT use the publishable (`sb_publishable_...`) or anon key.
   Keep the secret key private. It is only pasted into Vercel settings, never into files or chat.

## Step 2 — Put the project on Vercel
Option A (GitHub, recommended for updates): create a private GitHub repo, upload this folder's files, then in Vercel click **Add New → Project → Import** that repo.
Option B (drag and drop): in Vercel, **Add New → Project**, use the upload option if shown and drop this folder.
Framework preset: **Other**. No build command. Output: leave default (the `public` folder is served automatically; if Vercel asks, root directory = project root).

## Step 3 — Environment variables in Vercel
Project → **Settings → Environment Variables**. Add each name and value, then redeploy:

| Name | Value | Where to get it |
|---|---|---|
| `SUPABASE_URL` | Project URL | Supabase → Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | secret key (`sb_secret_...` or legacy `service_role` `eyJ...`) | Supabase → Project Settings → API Keys (secret) |
| `OPENAI_API_KEY` | your AI key | platform.openai.com → API keys (optional; without it, offline draft mode) |
| `OPENAI_MODEL` | `gpt-4o-mini` | leave as shown |
| `ACCESS_CODES` | e.g. `FORGE2027,STUDENT99` | codes you invent; give one to each Payhip buyer (optional; empty = open demo) |
| `PAYHIP_URL` | your Payhip product link | Payhip product page |

## Step 4 — Deploy and test
1. Click **Deploy**. Open the public link on your phone and laptop.
2. Test: upload a small text PDF → Generate 10 → Start mock test → Submit → Download question paper.
3. Upload 2 more times, then try a 4th: it must show the upgrade message.
4. Check there is no admin page: yourlink.vercel.app/admin must show 404.

## Step 5 — Connect Payhip (earn)
1. In Payhip, create a digital product: "ExamForge AI Limited Edition Access".
2. As the deliverable, upload a small text/PDF file containing: the Vercel link + one access code from `ACCESS_CODES`.
3. Put the Payhip product link into `PAYHIP_URL` in Vercel and redeploy, so upgrade buttons point to your store.
4. To give codes: add codes to `ACCESS_CODES` (comma-separated), redeploy, and put one code in each buyer's deliverable. One shared code is simplest to start; change it if it leaks.

## Updating later
Replace files in GitHub (Option A) → Vercel redeploys automatically. Or re-upload the folder (Option B). Environment variables stay saved in Vercel.

## Costs and honest limits
- Vercel free + Supabase free can start at ₹0; both have usage limits — check current plan rules before heavy traffic.
- AI generation costs per use on your OpenAI account. The 3-upload / 10-question limits protect your cost.
- Without Supabase, limits are per device/browser (demo mode) and can reset if a student clears browser data or changes phone. With Supabase, limits are durable per device id; a student using a new device still gets a fresh count — true per-student limits need student login (Full Edition work).
- Scanned PDFs need OCR (not included); students paste text instead.
- AI answers are not externally verified. The app says so; students must check official sources.
- Payhip payments are via PayPal/Stripe, not UPI. Offer UPI manually on WhatsApp for students who ask.

## Updating an existing deployment (e.g. submit-button fix)
1. Download the new ZIP and unzip it.
2. Replace the project files with the new version (GitHub: commit/push the changed files; drag-and-drop: re-upload the folder as a new deployment of the same project).
3. Redeploy in Vercel. Your Environment Variables stay as they are — do not delete or re-enter them.
4. Open the live link, hard-refresh (or open in a private/incognito window), and test: paste text → generate → start test → answer → Submit test → inline confirmation → result + history.

## Troubleshooting: uploads say error / dashboard shows dashes

First open this safe check in your browser (it never shows keys, safe to screenshot and share):

`https://YOUR-SITE.vercel.app/api/health`

Read `errorCategory`:

| errorCategory | Meaning | Fix |
|---|---|---|
| `null` and `"ok": true` | Database connected correctly | Nothing to fix |
| `not_configured` | Supabase variables missing in Vercel | Add them (Step 3), Production environment, redeploy |
| `wrong_key_type` | You pasted the publishable/anon key | Use the **secret** key: new `sb_secret_...` key, or legacy `service_role` JWT (starts `eyJ`). Never the publishable/`sb_publishable_...` or anon key |
| `auth_failed` | Key rejected: wrong key, key from another project, or extra spaces/quotes copied | Re-copy the secret key from Supabase → Project Settings → API Keys, paste carefully, redeploy |
| `table_missing` | `supabase/schema.sql` was not run, or run in a different project | Run it: Supabase → SQL Editor → New query → paste all of `supabase/schema.sql` → Run. Then verify below |
| `schema_mismatch` | Table exists but columns differ | Re-run `supabase/schema.sql`; if table was made differently, check columns below |
| `invalid_url` | `SUPABASE_URL` is not a valid project URL | It must look like `https://abcdefgh.supabase.co` — no quotes, no spaces, no `/rest/v1` at the end (the app now tolerates quotes/spaces, but keep it clean) |
| `network` | Server cannot reach Supabase | Check the URL is your project URL and the Supabase project is not paused (free projects pause after inactivity — open Supabase and restore/unpause if shown) |

### Verify the table exists (1 minute)
1. Supabase → **Table Editor** (left menu).
2. You should see table **`examforge_students`**.
3. Click it: columns must be `device_id`, `uploads`, `history`, `updated_at`.
4. If the table is missing, run `supabase/schema.sql` in SQL Editor (above), then refresh Table Editor.

### Checklist before redeploying
- [ ] Env names exact: `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (all caps, underscores).
- [ ] Values pasted with no surrounding quotes or spaces.
- [ ] Key is secret (`sb_secret_...`) or legacy service_role (`eyJ...`), from the **same** Supabase project as the URL.
- [ ] Variables saved for **Production** environment in Vercel.
- [ ] `supabase/schema.sql` run in that same project; table visible in Table Editor.
- [ ] Redeployed after adding/changing variables (variables only apply to new deployments).
- [ ] Opened `/api/health` and `"ok": true`.

### Check Vercel Logs
Vercel → your project → **Deployments** → latest deployment → **Logs** (or Functions → Logs). Look for lines starting `[examforge]`:
- `supabase request failed status=401 category=auth_failed` → wrong/rejected key (see table above).
- `status=404 category=table_missing` → run schema.sql.
- `supabase network error` → wrong URL or paused project.
Logs never contain your keys. Safe to screenshot the `[examforge]` lines when asking for help — never screenshot the Environment Variables page with values visible.

### If the database is down, students can still practise
If Supabase is configured but failing, the app now falls back to free-trial mode instead of showing errors: uploads, generation, mock test and results keep working, with a friendly "saved on this device/browser for now" message. Trade-off: in fallback, upload counts and history are kept only in the running server instance and can reset, so the 3-upload limit is not durable until `/api/health` shows `"ok": true`. Fix the database before selling access codes.
