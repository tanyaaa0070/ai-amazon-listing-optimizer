# AI-Powered Amazon Listing Optimizer

A production-ready full-stack web application that accepts an **Amazon Standard Identification Number (ASIN)**, fetches live product listing details directly from Amazon, uses **Google Gemini** to generate Amazon-compliant optimized copy and keyword suggestions, displays a side-by-side **Original vs. AI-Optimized** comparison in React, and persists every optimization run in **MySQL** for historical inspection over time.

---

## Live Links

| Resource | URL |
| :--- | :--- |
| **Live Web App (Vercel)** | https://ai-amazon-listing-optimizerr.vercel.app/ |
| **Backend API (Railway)** | https://ai-amazon-listing-optimizer-production.up.railway.app |
| **Backend Health Check** | https://ai-amazon-listing-optimizer-production.up.railway.app/api/health |
| **GitHub Repository** | https://github.com/tanyaaa0070/ai-amazon-listing-optimizer |

---

## Key Capabilities

- **Live ASIN Data Extraction:** Validates 10-character alphanumeric ASINs (`^[A-Z0-9]{10}$`), fetches live Amazon product pages across `.com`, `.in`, `.co.uk`, `.de`, and `.ca` using `axios` + `cheerio`, handles soft interstitials via session-cookie warm-up, filters boilerplate bullets, and gracefully handles missing fields (`"Not provided on listing"`).
- **Grounded AI Optimization:** Uses `@google/generative-ai` strictly grounded in retrieved product context (`asin`, `marketplace`, `original.title`, `original.bullets`, `original.description`) to produce an Amazon-compliant title (`< 200` chars), `5` benefit-driven bullet points, a persuasive description, and `3–5` high-intent keyword suggestions.
- **Strict JSON Validation & Fallback:** Strips markdown code fences, validates every field type and constraint with 1 automatic corrective retry, and supports automatic Gemini model fallback (`404`/`503`/timeout) with configurable timeouts.
- **MySQL Persistence & Version History:** Automatically initializes `listing_optimizations` on boot via `schema.sql`, stores every run with `JSON` columns and `created_at` timestamps, and lets users inspect any historical run side-by-side.
- **Executive React UI:** Clean Tailwind CSS interface with quick-fill ASIN examples, multi-step progress indicators, character counters, one-click keyword/copy buttons, and a live API/MySQL health badge.

---

## 1. System Architecture

```mermaid
flowchart LR
    U[React + Vite UI<br/>Vercel] -->|POST /api/optimize| E[Express API<br/>Railway]
    U -->|GET /api/history/:asin| E
    U -->|GET /api/health| E
    E --> F[amazonFetcher.js<br/>Axios + Cheerio]
    F -->|Live HTTPS GET /dp/ASIN| A[(Amazon Product Page)]
    E --> L[llmOptimizer.js<br/>Google Gemini SDK]
    L -->|Strict JSON Output| G[(Google Gemini API)]
    E --> D[(MySQL 9<br/>listing_optimizations)]
```

### Request Lifecycle (`POST /api/optimize`)
1. **Validate Input:** `validateAndNormalizeAsin` enforces `^[A-Z0-9]{10}$` (normalized to uppercase) and validates the marketplace against an explicit allowlist (`com`, `in`, `co.uk`, `de`, `ca`).
2. **Live Amazon Fetch:** `amazonFetcher.js` requests `/dp/{ASIN}` with realistic browser headers, performs a homepage session-cookie warm-up retry when Amazon returns `503`/`403` or a soft CAPTCHA/interstitial page, and extracts Title, Bullets, and Description via fallback CSS selectors.
3. **AI Optimization:** `llmOptimizer.js` prompts Gemini with strict grounding & Seller Central compliance rules and requests `application/json` output.
4. **Validation & Persistence:** The backend strips any markdown fences, validates types and bounds (`optimizedTitle < 200 chars`, `5` bullets, `3–5` deduplicated keywords), inserts the snapshot into MySQL `listing_optimizations`, and returns the saved row with its database `created_at` timestamp.
5. **Comparison & History:** React renders Original vs. AI-Optimized copy side-by-side and refreshes the per-ASIN run history from `GET /api/history/:asin`.

---

## 2. Project Structure

```text
salesduo-listing-optimizer/
├── backend/
│   ├── src/
│   │   ├── db/
│   │   │   ├── pool.js             # mysql2/promise pool (local + SSL support) & schema runner
│   │   │   └── schema.sql          # listing_optimizations table + indexes
│   │   ├── routes/
│   │   │   └── listing.routes.js   # POST /api/optimize, GET /api/history/:asin, GET /api/health
│   │   ├── services/
│   │   │   ├── amazonFetcher.js    # ASIN validation, live page fetch, Cheerio parsing, error mapping
│   │   │   └── llmOptimizer.js     # Grounded Gemini prompt, JSON parsing, retry & model fallback
│   │   └── server.js               # Express app, CORS, Helmet, centralized error handler, auto-schema boot
│   ├── .env.example
│   ├── .node-version               # Pins Node 22 for Railpack/PaaS deployments (undici >= 20.18.1)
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

- **Backend:** Node.js (`>= 20.18.1`), Express.js, `axios`, `cheerio`, `@google/generative-ai`, `mysql2/promise`, `cors`, `helmet`, `dotenv`
- **Database:** MySQL (InnoDB, `JSON` columns, indexed on `asin`, `created_at`, and `(asin, created_at)`)
- **Frontend:** React 18, Vite 6, Tailwind CSS v4, Axios, `lucide-react`
- **AI Model:** Google Gemini via `@google/generative-ai` (`GEMINI_MODEL`, with automatic fallback across `gemini-flash-lite-latest` and `gemini-3.5-flash-lite`)
- **Hosting:** Vercel (Frontend) + Railway (Backend & Managed MySQL)

---

## 4. Local Setup & Environment Configuration

### Prerequisites
- Node.js `>= 20.18.1` (tested on Node 24 locally and Node 22 on Railway)
- MySQL `8.0+` / `9.x` (local instance or cloud MySQL such as Railway, Aiven, or AWS RDS)
- Google Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey)

### Step 1: Clone & MySQL Database Setup

```bash
git clone https://github.com/tanyaaa0070/ai-amazon-listing-optimizer.git
cd ai-amazon-listing-optimizer
```

Create the target database in MySQL (or use your cloud provider's default database):

```sql
CREATE DATABASE IF NOT EXISTS salesduo_optimizer
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

> **Automatic Schema Initialization:** On backend startup, `server.js` runs `backend/src/db/schema.sql` (`CREATE TABLE IF NOT EXISTS listing_optimizations ...`) automatically, creating the table and indexes if they do not exist.

#### Database Schema (`backend/src/db/schema.sql`)
- `id` (`INT AUTO_INCREMENT PRIMARY KEY`)
- `asin` (`VARCHAR(10) NOT NULL`, indexed via `idx_asin`)
- `original_title` (`TEXT NOT NULL`)
- `original_bullets` (`JSON NOT NULL`)
- `original_description` (`TEXT NOT NULL`)
- `optimized_title` (`TEXT NOT NULL`)
- `optimized_bullets` (`JSON NOT NULL`)
- `optimized_description` (`TEXT NOT NULL`)
- `suggested_keywords` (`JSON NOT NULL`)
- `created_at` (`TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP`, indexed via `idx_created_at` and `idx_asin_created_at`)

### Step 2: Configure Environment Variables

**Backend (`backend/.env`):**
Copy `backend/.env.example` to `backend/.env` and fill in your credentials:

```env
PORT=5000
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173

GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
GEMINI_FALLBACK_MODEL=gemini-flash-lite-latest
GEMINI_TIMEOUT_MS=20000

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

### Step 3: Install Dependencies & Run Locally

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

Amazon product pages vary across categories and enforce anti-bot controls, especially against cloud datacenter IPs. The fetcher handles this deterministically without crashing:

1. **Pre-Request Validation & SSRF Guards:**
   - Rejects malformed ASINs (`^[A-Z0-9]{10}$`) with HTTP `400` before making any external network request.
   - Restricts marketplaces to an explicit allowlist (`com`, `in`, `co.uk`, `de`, `ca`).
2. **Realistic Headers & Session-Cookie Warm-Up:**
   - Sends desktop browser `User-Agent`, locale-matched `Accept-Language`, `Accept-Encoding`, and `Sec-Fetch-*` headers.
   - Captures `Set-Cookie` headers into a per-request cookie jar. If an initial cold `GET /dp/{ASIN}` receives HTTP `503`/`403`, a CAPTCHA challenge, or Amazon's `"Click the button below to continue shopping"` soft interstitial, it performs a warm-up request to `amazon.{domain}` to collect session cookies and retries `/dp/{ASIN}` with a `Referer` header.
3. **Fallback DOM Selectors (`cheerio`):**
   - **Title:** `#productTitle` -> `h1#title` -> `span#ebooksProductTitle` -> `#btAsinTitle` -> `h1.a-size-large.product-title-word-break`
   - **Bullet Points:** `#feature-bullets ul li span.a-list-item` -> `#featurebullets_feature_div ul li span.a-list-item` -> `.a-unordered-list.a-vertical.a-spacing-mini li span.a-list-item` -> `#aplus` / `#detailBullets_feature_div`. Filters out empty strings and Amazon boilerplate (`"Make sure this fits"`, `"Enter your model number"`, `"See more product details"`, `"Report an issue with this product"`).
   - **Description:** `#productDescription p` -> `#productDescription` -> `#bookDescription_feature_div` -> `#aplus` paragraphs. Defaults missing descriptions (common on A+-only pages) to `"Not provided on listing"` cleanly.
4. **Actionable Error Mapping:**
   - Invalid ASIN / unsupported marketplace -> `400`
   - Amazon 404 / "Page Not Found" -> `404`
   - CAPTCHA / Robot Check (`/errors/validateCaptcha`, `#captchacharacters`) or HTTP 429 -> `429`
   - Blocked (`403`/`503`) or unparseable layout -> `502`
   - Network timeout -> `504`

### Trade-off: `axios` + `cheerio` vs. Headless Browser (Playwright/Puppeteer)
`axios` + `cheerio` keeps memory usage low (~50 MB vs. ~400+ MB for Chromium), starts fast on lightweight PaaS containers (Railway/Render), and parses server-rendered Amazon HTML in ~1–2 seconds. The trade-off is that strict IP-level CAPTCHAs cannot be bypassed programmatically; in those cases the API returns HTTP `429` with an actionable error message.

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
- **Retrieval-Augmented Grounding:** Every output is conditioned on live `asin`, `marketplace`, `original.title`, `original.bullets`, and `original.description` rather than model memory, preventing fabricated specs.
- **Policy Compliance by Design:** Explicit negative constraints prevent Amazon Seller Central policy violations (unverified superlatives, pricing/shipping claims, medical claims, HTML tags).
- **Defense-in-Depth Parsing & Validation:**
  1. Requests `responseMimeType: 'application/json'` at `temperature: 0.4`.
  2. Strips markdown code fences (` ```json ... ``` `) and extracts the JSON object boundary before `JSON.parse`.
  3. Validates every field: `optimizedTitle` non-empty and `< 200` chars, `optimizedBullets` length `=== 5`, `optimizedDescription` non-empty, `suggestedKeywords` deduplicated length between `3` and `5`.
  4. Performs **1 automatic corrective retry** if validation fails and supports **automatic model fallback** (`GEMINI_MODEL` -> `GEMINI_FALLBACK_MODEL` -> `gemini-3.5-flash-lite`) on `404`, `503`, or request timeout before returning `502` or writing to MySQL.

---

## 7. API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Verifies Express server and MySQL pool connectivity (`SELECT 1`). |
| `POST` | `/api/optimize` | Accepts `{ "asin": "B09B8V1LZ3", "domain": "com" }`, fetches live Amazon data, optimizes with Gemini, saves to MySQL, and returns the record (`201`). |
| `GET` | `/api/history/:asin` | Returns all saved optimization runs for `:asin` ordered newest-first (`created_at DESC, id DESC`). |

### Example `curl` Verification (Production)

```bash
# Health check
curl https://ai-amazon-listing-optimizer-production.up.railway.app/api/health

# Optimize an Amazon.com ASIN
curl -X POST https://ai-amazon-listing-optimizer-production.up.railway.app/api/optimize \
  -H "Content-Type: application/json" \
  -d '{"asin":"B09B8V1LZ3","domain":"com"}'

# Optimize an Amazon.in ASIN
curl -X POST https://ai-amazon-listing-optimizer-production.up.railway.app/api/optimize \
  -H "Content-Type: application/json" \
  -d '{"asin":"B0CHX1W1XY","domain":"in"}'

# Fetch historical runs
curl https://ai-amazon-listing-optimizer-production.up.railway.app/api/history/B09B8V1LZ3
```

---

## 8. Deployment Summary

1. **Database (Railway MySQL):** Managed MySQL instance with TLS (`DB_SSL=true`, `DB_SSL_REJECT_UNAUTHORIZED=false`). Schema auto-initializes on backend boot.
2. **Backend (Railway):**
   - Root Directory: `backend`, Start Command: `npm start`, Node `>= 20.18.1` (`.node-version` set to `22`).
   - Environment Variables: `PORT`, `NODE_ENV=production`, `CORS_ORIGIN=https://ai-amazon-listing-optimizerr.vercel.app`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL`, `DB_SSL_REJECT_UNAUTHORIZED`.
3. **Frontend (Vercel):**
   - Root Directory: `frontend`, Framework: `Vite`, Build Command: `npm run build`, Output Directory: `dist`.
   - Environment Variable: `VITE_API_BASE_URL=https://ai-amazon-listing-optimizer-production.up.railway.app`.
4. **Secret Hygiene:** Real `.env` files are excluded via `.gitignore`; only `.env.example` templates are committed.
