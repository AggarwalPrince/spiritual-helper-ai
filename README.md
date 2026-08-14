# Spiritual Helper

Cross-religion guidance app: describe a problem, get a verse (original script +
Hindi + English translation) and practical steps, drawn from the tradition you
select — powered by Gemini, OpenRouter, and Groq (tried in that order, each a
fallback if the last one fails).

## Structure
```
spiritual-helper/
├── backend/     Express API (calls Gemini -> OpenRouter -> Groq)
└── frontend/    React + Vite app
```

## Local development

### 1. Backend
```bash
cd backend
npm install
cp .env.example .env
# edit .env and paste your API key(s) - see backend/.env.example for where to get free keys
npm run dev
```
Runs on `http://localhost:5000`.

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
Runs on `http://localhost:5173` and proxies `/api/*` calls to the backend automatically.

Open the frontend URL — you'll land on the welcome screen, pick a tradition,
and you're in.

## Deploying

This app deploys as **one service**: the Express backend also serves the
built React frontend, so you only need one host, one URL, and no CORS setup.

### Option A — Render (recommended, has a free tier)
1. Push this project to a GitHub repo.
2. On [render.com](https://render.com) → **New +** → **Web Service** → connect your repo.
3. Settings:
   - **Build Command:** `npm run build`
   - **Start Command:** `npm start`
   - **Node version:** 18+ (set via `.node-version` or the engines field, already included)
4. Add environment variables (Settings → Environment) — same names as in `backend/.env.example`:
   - `GEMINI_API_KEY`
   - `OPENROUTER_API_KEY`
   - `GROQ_API_KEY`
   - (`PORT` — leave unset, Render sets this automatically)
5. Deploy. Render gives you a public URL like `https://your-app.onrender.com` — that's your whole app, frontend and API together.

### Option B — Railway
Same idea: **New Project → Deploy from GitHub**, build command `npm run build`, start command `npm start`, add the same three env vars.

### Option C — Any Node host (VPS, etc.)
```bash
git clone <your-repo>
cd spiritual-helper
npm run build      # builds the frontend, installs backend deps
# create backend/.env with your API keys (see backend/.env.example)
npm start           # serves everything on process.env.PORT || 5000
```

You do **not** need to deploy `frontend/` separately or set `VITE_API_BASE` —
the backend serves the built frontend from the same origin. `VITE_API_BASE` is
only there for the rare case you want frontend and backend on two different
hosts; if so, set it to your backend's URL before running `npm run build` in
`frontend/`.

## Notes
- API keys live only on the backend — never exposed to the browser.
- Religion selection is remembered in localStorage for 24 hours, then you're
  asked again.
- Journal entries save to localStorage only (no database yet) — swap in
  MongoDB later by replacing `frontend/src/utils/storage.js` calls with API
  requests to a new `backend/routes/journal.js` if you want entries synced
  across devices.
- Currently there's no curated verse dataset — every result comes straight
  from the AI, so treat outputs as a starting point, not a citation-grade
  source (the app already disclaims this in the UI).

