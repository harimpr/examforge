# QA Report — ExamForge AI Limited Edition (Vercel)

Tested locally with the included server (`node server.js`), which runs the same `/api/index.js` handler Vercel runs. Automated suite: `node tests/qa.js` — **24 passed, 0 failed**.

## Workflow tests
- Home page loads with branding + LIMITED EDITION badge; dashboard/session returns real counts.
- Upload material → generate 10 questions (4 options, correct index, explanation, verification=pending) → result saved → history updated.
- Question paper download returns printable HTML with questions/options only.

## Limit tests (all passed)
- Uploads 1–3 succeed (uploadsLeft 2 → 0); 4th upload blocked 403 with upgrade flag.
- Requesting 25 questions blocked 400 with upgrade flag (max 10).
- `/admin` page 404; API actions `admin`, `download-answer-key`, `download-solutions`, `download-package` all 404.
- Short text rejected without consuming an upload; oversized material (>500k chars) rejected 413; invalid device id 400.
- Access-code mode: upload without code 403; correct code grants access; PAYHIP_URL returned for upgrade CTA.

## Mobile / accessibility
- Viewport meta, fluid grid (`auto-fit/minmax`), wrapping nav, no fixed-width layout; checked CSS for overflow risks at phone widths.
- Form labels tied to inputs, aria-labels on nav/palette, visible gold focus outline, navy-on-white contrast.
- Note: no physical Android/iOS device test was possible in this environment; test the deployed link on your phone (Step 4 of deployment guide).

## Security
- No secrets in project (grep clean); keys only via Vercel env vars; `.env.example` has names only.
- XSS: script payloads in topic/title are escaped in downloads; frontend escapes all rendered user text.
- File validation client-side (PDF only, 10 MB); server validates text size; basic per-IP rate limit (60/min).
- Supabase table has RLS enabled with no public policies; only server service-role access.

## Error states
- No AI key → clearly labelled offline draft mode + warning; no DB → demo-mode banner; scanned PDF → OCR-not-available message with paste fallback; empty/short text → clear error.

## Known limitations
- Offline questions are fill-in-the-blank draft quality; AI mode needs owner's OpenAI key (not tested with a real key here — code path follows OpenAI chat completions JSON format).
- Supabase path not tested against a live project (no credentials used); SQL + REST calls included, verify after Step 1–4.
- Per-device limits (see README-DEPLOY costs/limits). Downloads are printable HTML (Print → Save as PDF), not direct PDF.
- PDF text extraction uses pdf.js from CDN in the browser; needs internet on student device (true for any hosted use).

## Fix update — 31 Dec 2026 (live submit bug)
- Root cause: "Submit test" relied on the browser native `confirm()` dialog. When that dialog is suppressed/not handled (in-app webviews, some mobile browsers, automation), clicks silently did nothing — no results, no history.
- Fix: inline confirmation panel (answered/unanswered/marked summary, "Yes, submit and see result" / "Keep answering"), double-click guard, submitting state, visible error if result saving fails (result still shown), auto-submit on timer expiry bypasses confirmation. Native `confirm()`/`alert()` removed everywhere.
- Generation count: API now returns requested/generated + countNote explaining fewer questions (needs more full sentences in material); UI displays it.
- Student wording: "Free trial mode" / "Practice mode"; no Supabase/OPENAI_API_KEY/Vercel names in student-facing text (owner guidance stays in README-DEPLOY.md).
- QA: `node tests/qa.js` — 33/33 passed, including new submit-regression, count-note, wording and history/dashboard checks. Inline script syntax-checked.
