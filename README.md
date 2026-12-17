# AI-Powered Amazon Listing Optimizer

A production-ready full-stack web application that accepts an Amazon Standard Identification Number (ASIN), fetches the live product listing from Amazon in real time, optimizes the copy and keyword targeting using Google Gemini, renders a side-by-side Original vs. AI-Optimized comparison in React, and persists every optimization snapshot in MySQL for historical inspection.

---

## 1. System Architecture

```mermaid
flowchart LR
    U[React + Vite UI] -->|POST /api/optimize| E[Express API]
    U -->|GET /api/history/:asin| E
    U -->|GET /api/health| E
    E --> F[amazonFetcher.js<br/>Axios + Cheerio]
    F -->|Live HTTPS GET /dp/ASIN| A[(Amazon Product Page)]
    E --> L[llmOptimizer.js<br/>Google Gemini API]
    L -->|Strict JSON Output| G[(Gemini 2.5 Flash)]
    E --> D[(MySQL<br/>listing_optimizations)]
```

### Request Lifecycle (`POST /api/optimize`)
1. **Validate Input:** `validateAndNormalizeAsin` checks `^[A-Z0-9]{10}$` (case-insensitive normalized to uppercase) and validates the target marketplace (`com`, `in`, `co.uk`, `de`, `ca`).
2. **Live Amazon Fetch:** `amazonFetcher.js` requests the live `/dp/{ASIN}` HTML with realistic browser headers, cookie/session warm-up retry on soft blocks, and parses the DOM with `cheerio`.
3. **AI Optimization:** `llmOptimizer.js` passes the retrieved product context (`asin`, `marketplace`, `title`, `bullets`, `description`) into Google Gemini with strict JSON schema constraints and policy rules.
4. **Validation & Persistence:** The backend strips any markdown fences, validates types and bounds (`optimizedTitle < 200 chars`, `5` bullets, `3–5` suggested keywords), inserts the snapshot into MySQL `listing_optimizations`, and returns the saved row with its database `created_at` timestamp.
5. **Comparison & History:** React displays Original vs. AI-Optimized copy side-by-side and automatically refreshes the per-ASIN run history from `GET /api/history/:asin`.

---

## 2. Project Structure

```text
salesduo-listing-optimizer/
├── backend/
│   ├── src/
│   │   ├── db/
│   │   │   ├── pool.js             # MySQL2 promise pool (local + SSL support) & schema runner
│   │   │   └── schema.sql          # listing_optimizations table + indexes
│   │   ├── routes/
│   │   │   └── listing.routes.js   # POST /api/optimize, GET /api/history/:asin, GET /api/health
│   │   ├── services/
│   │   │   ├── amazonFetcher.js    # ASIN validation, live page fetch, Cheerio parsing, error mapping
│   │   │   └── llmOptimizer.js     # Grounded Gemini prompt, JSON parsing & strict schema validation
│   │   └── server.js               # Express app, CORS, Helmet, centralized error handler, auto-schema boot
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── AsinForm.jsx        # ASIN validation, marketplace selector, quick-fill examples, status steps
│   │   │   ├── ComparisonView.jsx  # Side-by-side Original vs. AI-Optimized cards + copyable keyword badges
│   │   │   └── HistoryPanel.jsx    # Timestamped optimization runs per ASIN
│   │   ├── services/
│   │   │   └── api.js              # Axios client reading VITE_API_BASE_URL / REACT_APP_API_BASE_URL
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── .gitignore
└── README.md
```

---

## 3. Tech Stack

- **Backend:** Node.js, Express.js, `axios`, `cheerio`, `@google/generative-ai`, `mysql2/promise`, `cors`, `helmet`, `dotenv`
- **Database:** MySQL 8.x (InnoDB, JSON columns, indexed on `asin` and `created_at`)
- **Frontend:** React 18, Vite, Tailwind CSS v4, Axios, `lucide-react`
- **AI Model:** Google Gemini (`gemini-2.5-flash` by default, configurable via `GEMINI_MODEL`)

---

## 4. Local Setup & Environment Configuration

### Prerequisites
- Node.js `>= 20.18.1` (tested on Node 24)
- MySQL `8.0+` (local instance or cloud MySQL such as Aiven, Railway, PlanetScale, or AWS RDS)
- Google Gemini API key from [Google AI Studio](https://aistudio.google.com/)

### Step 1: MySQL Database Setup
Create the target database in MySQL:

```sql
CREATE DATABASE IF NOT EXISTS salesduo_optimizer
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

> **Automatic Schema Initialization:** On backend startup, `server.js` automatically runs `backend/src/db/schema.sql` (`CREATE TABLE IF NOT EXISTS listing_optimizations ...`), creating the table and indexes (`idx_asin`, `idx_created_at`, `idx_asin_created_at`) if they do not exist. You can also run `schema.sql` manually via `mysql -u root -p salesduo_optimizer < backend/src/db/schema.sql`.

### Step 2: Configure Environment Variables

**Backend (`backend/.env`):**
Copy `backend/.env.example` to `backend/.env` and fill in your credentials:

```env
PORT=5000
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173

GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash

DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password_here
DB_NAME=salesduo_optimizer

# Set DB_SSL=true for cloud MySQL providers requiring TLS
DB_SSL=false
DB_SSL_REJECT_UNAUTHORIZED=true

AMAZON_FETCH_TIMEOUT_MS=15000
```

**Frontend (`frontend/.env`):**
Copy `frontend/.env.example` to `frontend/.env`:

```env
VITE_API_BASE_URL=http://localhost:5000
```

### Step 3: Install Dependencies & Run

```bash
# 1. Start the backend API
cd backend
npm install
npm run dev

# 2. In a second terminal, start the React frontend
cd ../frontend
npm install
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend Health Check: `http://localhost:5000/api/health`

---

## 5. ASIN Fetching Strategy & Edge Cases (`amazonFetcher.js`)

Amazon product pages vary across categories (electronics, books, apparel) and enforce anti-bot protections. The fetcher handles this deterministically without crashing:

1. **Pre-Request Input & SSRF Guards:**
   - Rejects malformed ASINs (`^[A-Z0-9]{10}$`) with HTTP `400` before any outbound network call.
   - Restricts marketplaces to an explicit allowlist (`com`, `in`, `co.uk`, `de`, `ca`).
2. **Realistic Headers & Session Warm-Up:**
   - Sends desktop Chrome `User-Agent`, `Accept-Language` matched to the chosen marketplace, `Accept-Encoding`, and `Sec-Fetch-*` headers.
   - Captures `Set-Cookie` headers into a per-request cookie jar. If an initial cold `GET /dp/{ASIN}` receives HTTP `503`/`403` or a CAPTCHA page, it performs one session warm-up request to the marketplace homepage (`amazon.{domain}`) to collect session cookies and retries `/dp/{ASIN}` with a `Referer` header.
3. **Fallback DOM Selectors (`cheerio`):**
   - **Title:** `#productTitle` -> `h1#title` -> `span#ebooksProductTitle` -> `#btAsinTitle` -> `h1.product-title-word-break`
   - **Bullet Points:** `#feature-bullets ul li span.a-list-item` -> `#featurebullets_feature_div ul li span.a-list-item` -> `.a-unordered-list` -> `#aplus` / `#detailBullets_feature_div`. Filters out empty strings and Amazon boilerplate (`"Make sure this fits"`, `"Enter your model number"`, `"See more product details"`).
   - **Description:** `#productDescription p` -> `#productDescription` -> `#bookDescription_feature_div` -> `#aplus` paragraphs. If a product has no description block (common on A+-only pages), passes `"Not provided on listing"` cleanly rather than failing.
4. **Actionable Error Mapping:**
   - Invalid ASIN / unsupported marketplace -> `400`
   - Amazon 404 / "Page Not Found" -> `404`
   - CAPTCHA / Robot Check (`/errors/validateCaptcha`, `#captchacharacters`) or HTTP 429 -> `429`
   - Blocked (`403`/`503`) or unparseable layout -> `502`
   - Network timeout -> `504`

### Trade-off: `axios` + `cheerio` vs. Headless Browser (Playwright/Puppeteer)
We chose `axios` + `cheerio` because it keeps memory usage low (~50 MB vs. ~400+ MB for Chromium), runs reliably on lightweight PaaS containers (Render/Railway free/starter tiers), and parses server-rendered Amazon HTML in ~1–2 seconds. The trade-off is that aggressive IP-level CAPTCHAs cannot be solved programmatically; in those cases the API fails cleanly with HTTP `429` and an actionable message.

---

## 6. Prompt Engineering & Validation Rationale (`llmOptimizer.js`)

### Exact Prompt Structure
The prompt grounds Gemini strictly in the scraped listing context:

```text
You are a senior Amazon SEO and conversion copywriting specialist.
Your task is to optimize the Amazon product listing below strictly using the grounded product information provided.

GROUNDING & COMPLIANCE RULES:
1. Stay strictly factual to the provided product context. Do NOT invent technical specs, dimensions, certifications, materials, compatibility, or warranties not supported by the original listing.
2. Follow Amazon Seller Central content policies: no promotional hype ("#1 Best Seller", "cheapest", "100% guaranteed", "free shipping", "limited time"), no prohibited medical/disease claims, no HTML tags, and no excessive ALL-CAPS words.
3. Return ONLY valid JSON with NO markdown formatting and NO surrounding commentary.

REQUIRED JSON SCHEMA:
{
  "optimizedTitle": "string — keyword-rich, natural, readable, Amazon-compliant title strictly under 200 characters (<= 195 chars recommended)",
  "optimizedBullets": ["string — exactly 5 clear, concise, benefit-driven bullet points starting with a capitalized benefit hook followed by a colon"],
  "optimizedDescription": "string — persuasive, well-structured multi-paragraph description aligned with Amazon policies",
  "suggestedKeywords": ["string — 3 to 5 high-intent search keyword phrases tailored to this specific product"]
}
```

### Design Rationale & Guardrails
- **Retrieval-Augmented Grounding:** Every generation is conditioned on the live `asin`, `marketplace`, `original.title`, `original.bullets`, and `original.description` rather than model memory, preventing hallucinated specs when an ASIN is unfamiliar.
- **Compliance by Instruction:** Explicit negative constraints prohibit common Amazon Seller Central policy violations (unverified superlatives, pricing/shipping claims, medical claims, HTML).
- **Defense-in-Depth JSON Validation:**
  1. Requests `responseMimeType: 'application/json'` at `temperature: 0.4` for consistent, factual copy.
  2. Strips markdown code fences (` ```json ... ``` `) and extracts the JSON object boundary before `JSON.parse`.
  3. Validates every field type and constraint: `optimizedTitle` non-empty and `< 200` chars, `optimizedBullets` length `=== 5`, `optimizedDescription` non-empty, `suggestedKeywords` deduplicated length between `3` and `5`.
  4. Performs **1 automatic corrective retry** feeding the exact validation error back to Gemini if the first response violates any constraint, before ever returning `502` or writing to MySQL.

---

## 7. API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Verifies Express server and MySQL connectivity (`SELECT 1`). |
| `POST` | `/api/optimize` | Accepts `{ "asin": "B08N5WRWNW", "domain": "com" }`, fetches live Amazon data, optimizes with Gemini, persists to MySQL, and returns the saved record (`201`). |
| `GET` | `/api/history/:asin` | Returns all saved optimization runs for `:asin` ordered newest-first (`created_at DESC, id DESC`). |

---

## 8. Deployment Guide

1. **Managed MySQL:** Provision a MySQL 8 database on Aiven, Railway, or AWS RDS. Note the host, port, username, password, database name, and set `DB_SSL=true`.
2. **Backend (Render / Railway):**
   - Root Directory: `backend`
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Configure `PORT`, `NODE_ENV=production`, `CORS_ORIGIN=https://your-frontend.vercel.app`, `GEMINI_API_KEY`, `GEMINI_MODEL`, and `DB_*` environment variables.
3. **Frontend (Vercel / Netlify):**
   - Root Directory: `frontend`
   - Build Command: `npm run build`
   - Output Directory: `dist`
   - Configure `VITE_API_BASE_URL=https://your-backend-api.onrender.com`
4. **Verify Production:** Open the deployed URL in an incognito browser, confirm the header badge shows `API & MySQL Connected`, optimize a live ASIN (e.g., `B08N5WRWNW`), refresh the page, and click `View History` to verify persistence.
