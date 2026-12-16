const { GoogleGenerativeAI } = require('@google/generative-ai');

class LlmOptimizerError extends Error {
  constructor(message, statusCode = 502, code = 'LLM_OPTIMIZER_ERROR') {
    super(message);
    this.name = 'LlmOptimizerError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

/**
 * Strips markdown code fences (e.g., ```json ... ```) and extracts JSON object text.
 */
function stripCodeFences(rawText) {
  let cleaned = String(rawText || '').trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }
  return cleaned;
}

/**
 * Validates and normalizes the parsed JSON object against strict output requirements.
 */
function validateOptimizedPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Response must be a JSON object.');
  }

  const { optimizedTitle, optimizedBullets, optimizedDescription, suggestedKeywords } = payload;

  if (typeof optimizedTitle !== 'string' || !optimizedTitle.trim()) {
    throw new Error('"optimizedTitle" must be a non-empty string.');
  }
  const cleanTitle = optimizedTitle.replace(/\s+/g, ' ').trim();
  if (cleanTitle.length >= 200) {
    throw new Error(`"optimizedTitle" must be strictly under 200 characters (got ${cleanTitle.length}).`);
  }

  if (!Array.isArray(optimizedBullets)) {
    throw new Error('"optimizedBullets" must be an array of strings.');
  }
  const cleanBullets = optimizedBullets
    .map((item) => (typeof item === 'string' ? item.replace(/\s+/g, ' ').trim() : ''))
    .filter(Boolean);
  if (cleanBullets.length !== 5) {
    throw new Error(`"optimizedBullets" must contain exactly 5 non-empty bullet points (got ${cleanBullets.length}).`);
  }

  if (typeof optimizedDescription !== 'string' || !optimizedDescription.trim()) {
    throw new Error('"optimizedDescription" must be a non-empty string.');
  }
  const cleanDescription = optimizedDescription.trim();

  if (!Array.isArray(suggestedKeywords)) {
    throw new Error('"suggestedKeywords" must be an array of strings.');
  }
  const dedupedKeywords = [];
  const seen = new Set();
  for (const kw of suggestedKeywords) {
    if (typeof kw !== 'string') continue;
    const normalized = kw.replace(/\s+/g, ' ').trim();
    if (normalized && !seen.has(normalized.toLowerCase())) {
      seen.add(normalized.toLowerCase());
      dedupedKeywords.push(normalized);
    }
  }
  if (dedupedKeywords.length < 3 || dedupedKeywords.length > 5) {
    throw new Error(
      `"suggestedKeywords" must contain between 3 and 5 unique keywords (got ${dedupedKeywords.length}).`
    );
  }

  return {
    optimizedTitle: cleanTitle,
    optimizedBullets: cleanBullets,
    optimizedDescription: cleanDescription,
    suggestedKeywords: dedupedKeywords,
  };
}

/**
 * Builds the grounded Amazon optimization prompt.
 */
function buildOptimizationPrompt({ asin, marketplace, original }) {
  const bulletsContext =
    Array.isArray(original.bullets) && original.bullets.length > 0
      ? JSON.stringify(original.bullets, null, 2)
      : '["No bullet points provided on listing"]';

  return `You are a senior Amazon SEO and conversion copywriting specialist.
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

PRODUCT CONTEXT:
- ASIN: ${asin}
- Marketplace: amazon.${marketplace}
- Original Title: ${original.title}
- Original Bullet Points: ${bulletsContext}
- Original Description: ${original.description}`;
}

/**
 * Calls Google Gemini to optimize the extracted Amazon listing and validates the JSON response.
 */
async function optimizeListing({ asin, marketplace = 'com', original }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new LlmOptimizerError(
      'GEMINI_API_KEY is not configured. Please set it in backend/.env.',
      500,
      'MISSING_GEMINI_API_KEY'
    );
  }

  const primaryModelName = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const fallbackCandidates = [
    primaryModelName,
    process.env.GEMINI_FALLBACK_MODEL || 'gemini-flash-lite-latest',
    'gemini-3.5-flash-lite',
  ].filter((name, idx, arr) => Boolean(name) && arr.indexOf(name) === idx);

  const timeoutMs = Number(process.env.GEMINI_TIMEOUT_MS) || 20000;
  const genAI = new GoogleGenerativeAI(apiKey);
  const basePrompt = buildOptimizationPrompt({ asin, marketplace, original });
  let lastValidationError = null;
  let lastRawOutput = '';

  async function callWithFallback(prompt) {
    let lastErr;
    for (const candidateModel of fallbackCandidates) {
      try {
        const model = genAI.getGenerativeModel(
          {
            model: candidateModel,
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.4,
            },
          },
          { timeout: timeoutMs }
        );
        return await model.generateContent(prompt);
      } catch (err) {
        lastErr = err;
        const status = err?.status || err?.statusCode;
        const isAbort = /aborted|timeout/i.test(err?.message || '');
        // Fallback on deprecated/unavailable model (404), transient overload (503), or request timeout
        if (status === 404 || status === 503 || isAbort) {
          continue;
        }
        throw err;
      }
    }
    throw lastErr;
  }

  // Try up to 2 attempts (initial + 1 corrective retry if schema validation fails)
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const prompt =
      attempt === 1
        ? basePrompt
        : `${basePrompt}\n\nPREVIOUS OUTPUT FAILED VALIDATION WITH ERROR: ${lastValidationError.message}\nPrevious output was:\n${lastRawOutput}\n\nFix the issue and return ONLY valid JSON strictly satisfying every schema constraint (optimizedTitle < 200 chars, optimizedBullets length === 5, suggestedKeywords length 3 to 5).`;

    let result;
    try {
      result = await callWithFallback(prompt);
    } catch (err) {
      const status = err?.status || err?.statusCode;
      if (status === 429) {
        throw new LlmOptimizerError(
          'Gemini API rate limit exceeded. Please wait a moment and retry.',
          429,
          'LLM_RATE_LIMITED'
        );
      }
      if (status === 401 || status === 403) {
        throw new LlmOptimizerError(
          'Gemini API authentication failed. Please check GEMINI_API_KEY.',
          502,
          'LLM_AUTH_ERROR'
        );
      }
      throw new LlmOptimizerError(
        `Gemini API request failed: ${err.message}`,
        502,
        'LLM_REQUEST_FAILED'
      );
    }

    const rawText = result?.response?.text?.() || '';
    lastRawOutput = rawText;

    try {
      const jsonText = stripCodeFences(rawText);
      const parsed = JSON.parse(jsonText);
      return validateOptimizedPayload(parsed);
    } catch (err) {
      lastValidationError = err;
    }
  }

  throw new LlmOptimizerError(
    `LLM returned invalid or incomplete JSON after retry: ${lastValidationError?.message || 'Unknown parse error'}`,
    502,
    'LLM_INVALID_JSON'
  );
}

module.exports = {
  LlmOptimizerError,
  stripCodeFences,
  validateOptimizedPayload,
  buildOptimizationPrompt,
  optimizeListing,
};
