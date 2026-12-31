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
   - **service_role key** (secret) → goes into `SUPABASE_SERVICE_ROLE_KEY`
   Keep the service_role key private. It is only pasted into Vercel settings, never into files or chat.

## Step 2 — Put the project on Vercel
Option A (GitHub, recommended for updates): create a private GitHub repo, upload this folder's files, then in Vercel click **Add New → Project → Import** that repo.
Option B (drag and drop): in Vercel, **Add New → Project**, use the upload option if shown and drop this folder.
Framework preset: **Other**. No build command. Output: leave default (the `public` folder is served automatically; if Vercel asks, root directory = project root).

## Step 3 — Environment variables in Vercel
Project → **Settings → Environment Variables**. Add each name and value, then redeploy:

| Name | Value | Where to get it |
|---|---|---|
| `SUPABASE_URL` | Project URL | Supabase → Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key | Supabase → Settings → API (secret) |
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
