# Deployment & AI Configuration Guide — Bharat Market Intelligence v2.0

## 1. Local Installation & Startup
```bash
# 1. Clone and configure environment
cp .env.example .env
# Edit .env and add your server-side GROQ_API_KEY=gsk_...

# 2. Install Python backend dependencies
pip install -r backend/requirements.txt

# 3. Install & build Next.js frontend
cd frontend
npm install
npm run build
cd ..

# 4. Run Backend (FastAPI on port 8000) & Frontend (Next.js on port 3000)
uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
cd frontend && npm run start -- -p 3000 -H 127.0.0.1
```

## 2. Render Backend Deployment (`render.yaml`)
1. Connect GitHub repository `aniruddhabhutada/bharat-market-intelligence` to Render Web Service.
2. `render.yaml` configures:
   - **Build:** `pip install -r backend/requirements.txt`
   - **Start:** `uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT`
   - **Env Vars:** `TIMEZONE=Asia/Kolkata`, `DEFAULT_AI_PROVIDER=groq`, `GROQ_BASE_URL=https://api.groq.com/openai/v1`, `GROQ_MODEL=llama-3.3-70b-versatile`.
3. In the **Render Dashboard -> Environment**, add the secret variable:
   - `GROQ_API_KEY`: `<your-groq-api-key>` (`sync: false` keeps it out of Git).

## 3. Netlify Frontend Deployment (`netlify.toml`)
1. Connect the same GitHub repository to Netlify (base directory: `frontend`, publish: `.next`, plugin: `@netlify/plugin-nextjs`).
2. In **Netlify Site Configuration -> Environment variables**, add:
   - `GROQ_API_KEY`: `<your-groq-api-key>` *(Server-side ONLY — used by `/api/groq` Next.js server route; never prefix with `NEXT_PUBLIC_`)*
   - `GROQ_BASE_URL`: `https://api.groq.com/openai/v1`
   - `GROQ_MODEL`: `llama-3.3-70b-versatile`
   - Optional: `NEXT_PUBLIC_API_URL`: `https://bharat-market-intelligence.onrender.com/api`

## 4. Security Checklist
- `.env` is ignored by `.gitignore`; `.env.example` contains placeholders only.
- `GROQ_API_KEY` is never exposed in client-side JavaScript or API responses.
- Verify deployment health via `GET https://<backend-url>/api/ai/health` (`has_api_key: true`, `connection_status: "CONNECTED"` or `"READY"`).
