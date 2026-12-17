const axios = require('axios');
const cheerio = require('cheerio');

const ASIN_REGEX = /^[A-Z0-9]{10}$/;

const MARKETPLACES = {
  com: {
    baseUrl: 'https://www.amazon.com',
    acceptLanguage: 'en-US,en;q=0.9',
  },
  in: {
    baseUrl: 'https://www.amazon.in',
    acceptLanguage: 'en-IN,en-GB;q=0.9,en-US;q=0.8,en;q=0.7',
  },
  'co.uk': {
    baseUrl: 'https://www.amazon.co.uk',
    acceptLanguage: 'en-GB,en;q=0.9',
  },
  de: {
    baseUrl: 'https://www.amazon.de',
    acceptLanguage: 'de-DE,de;q=0.9,en;q=0.8',
  },
  ca: {
    baseUrl: 'https://www.amazon.ca',
    acceptLanguage: 'en-CA,en;q=0.9',
  },
};

const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
];

const BOILERPLATE_BULLET_PATTERNS = [
  'make sure this fits',
  'enter your model number',
  'see more product details',
  'report an issue with this product',
];

class AmazonFetchError extends Error {
  constructor(message, statusCode = 502, code = 'AMAZON_FETCH_ERROR') {
    super(message);
    this.name = 'AmazonFetchError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

/**
 * Validates and normalizes an ASIN to uppercase 10-character alphanumeric format.
 */
function validateAndNormalizeAsin(rawAsin) {
  if (typeof rawAsin !== 'string') {
    throw new AmazonFetchError(
      'ASIN is required and must be a 10-character alphanumeric string.',
      400,
      'INVALID_ASIN'
    );
  }

  const normalized = rawAsin.trim().toUpperCase();
  if (!ASIN_REGEX.test(normalized)) {
    throw new AmazonFetchError(
      `Invalid ASIN "${rawAsin.trim()}". Expected exactly 10 alphanumeric characters (e.g., B08N5WRWNW).`,
      400,
      'INVALID_ASIN'
    );
  }

  return normalized;
}

/**
 * Resolves and validates the target Amazon marketplace domain.
 */
function resolveMarketplace(domain = 'com') {
  const normalizedDomain = String(domain || 'com').trim().toLowerCase().replace(/^\./, '');
  const config = MARKETPLACES[normalizedDomain];
  if (!config) {
    throw new AmazonFetchError(
      `Unsupported Amazon marketplace "${domain}". Supported domains: ${Object.keys(MARKETPLACES).join(', ')}.`,
      400,
      'INVALID_MARKETPLACE'
    );
  }
  return { domain: normalizedDomain, ...config };
}

function cleanText(text) {
  return String(text || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildRequestHeaders(acceptLanguage, userAgent, cookieHeader = '', referer = '') {
  const headers = {
    'User-Agent': userAgent,
    Accept:
      'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
    'Accept-Language': acceptLanguage,
    'Accept-Encoding': 'gzip, deflate, br',
    'Cache-Control': 'no-cache',
    Pragma: 'no-cache',
    'Upgrade-Insecure-Requests': '1',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': referer ? 'same-origin' : 'none',
    'Sec-Fetch-User': '?1',
  };

  if (cookieHeader) {
    headers.Cookie = cookieHeader;
  }
  if (referer) {
    headers.Referer = referer;
  }

  return headers;
}

function extractCookies(setCookieHeaders, existingJar = new Map()) {
  if (!Array.isArray(setCookieHeaders)) {
    return existingJar;
  }
  for (const rawCookie of setCookieHeaders) {
    const [pair] = String(rawCookie).split(';');
    const eqIdx = pair.indexOf('=');
    if (eqIdx > 0) {
      const name = pair.slice(0, eqIdx).trim();
      const value = pair.slice(eqIdx + 1).trim();
      if (name) {
        existingJar.set(name, value);
      }
    }
  }
  return existingJar;
}

function serializeCookieJar(jar) {
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function isCaptchaHtml(html) {
  const lower = html.toLowerCase();
  return (
    lower.includes('/errors/validatecaptcha') ||
    lower.includes('id="captchacharacters"') ||
    lower.includes('type the characters you see in this image') ||
    lower.includes('enter the characters you see below') ||
    lower.includes('click the button below to continue shopping') ||
    lower.includes('sorry, we just need to make sure you\'re not a robot') ||
    lower.includes('<title>robot check</title>') ||
    (lower.includes('robot check') && lower.includes('captcha'))
  );
}

function isNotFoundHtml(html) {
  const lower = html.toLowerCase();
  return (
    lower.includes('looking for something?') &&
    lower.includes("the web address you entered is not a functioning page on our site")
  ) || lower.includes('<title>page not found</title>');
}

/**
 * Extracts title, bullet points, and product description from Amazon product HTML.
 */
function parseListingHtml(html) {
  const $ = cheerio.load(html);

  // 1. Title extraction with fallback selectors
  const titleSelectors = [
    '#productTitle',
    'h1#title',
    'span#ebooksProductTitle',
    '#btAsinTitle',
    'h1.a-size-large.product-title-word-break',
  ];

  let title = '';
  for (const selector of titleSelectors) {
    const candidate = cleanText($(selector).first().text());
    if (candidate) {
      title = candidate;
      break;
    }
  }

  // 2. Bullet points extraction with boilerplate filtering and fallbacks
  const bulletSelectors = [
    '#feature-bullets ul li span.a-list-item',
    '#featurebullets_feature_div ul li span.a-list-item',
    'ul.a-unordered-list.a-vertical.a-spacing-mini li span.a-list-item',
  ];

  const seenBullets = new Set();
  const bullets = [];

  for (const selector of bulletSelectors) {
    $(selector).each((_, el) => {
      const text = cleanText($(el).text());
      if (!text) return;

      const lower = text.toLowerCase();
      if (BOILERPLATE_BULLET_PATTERNS.some((pattern) => lower.includes(pattern))) {
        return;
      }

      if (!seenBullets.has(text)) {
        seenBullets.add(text);
        bullets.push(text);
      }
    });

    if (bullets.length > 0) {
      break;
    }
  }

  // Fallback to A+ feature bullets or detail lists if standard bullets were absent
  if (bullets.length === 0) {
    $('#aplus_feature_div ul li, #aplus h4, #detailBullets_feature_div li span.a-list-item').each(
      (_, el) => {
        if (bullets.length >= 8) return;
        const text = cleanText($(el).text());
        if (text && text.length > 10 && !seenBullets.has(text)) {
          seenBullets.add(text);
          bullets.push(text);
        }
      }
    );
  }

  // 3. Description extraction with fallbacks
  let description = '';
  const descriptionParagraphs = $('#productDescription p')
    .map((_, el) => cleanText($(el).text()))
    .get()
    .filter(Boolean);

  if (descriptionParagraphs.length > 0) {
    description = descriptionParagraphs.join('\n\n');
  } else {
    const fallbackDescSelectors = [
      '#productDescription',
      '#bookDescription_feature_div .a-expander-content',
      '#bookDescription_feature_div noscript',
      '#bookDescription_feature_div',
    ];

    for (const selector of fallbackDescSelectors) {
      const candidate = cleanText($(selector).first().text());
      if (candidate) {
        description = candidate;
        break;
      }
    }
  }

  // Final fallback to A+ content paragraphs when #productDescription is omitted
  if (!description) {
    const aplusParagraphs = $('#aplus .aplus-module-wrapper p, #aplus_feature_div p')
      .map((_, el) => cleanText($(el).text()))
      .get()
      .filter((text) => text.length > 20);

    if (aplusParagraphs.length > 0) {
      description = aplusParagraphs.slice(0, 5).join('\n\n');
    }
  }

  if (!description) {
    description = 'Not provided on listing';
  }

  return {
    title,
    bullets,
    description,
  };
}

async function performAmazonGet(url, headers, timeoutMs) {
  try {
    return await axios.get(url, {
      headers,
      timeout: timeoutMs,
      maxRedirects: 5,
      decompress: true,
      validateStatus: () => true,
    });
  } catch (err) {
    if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT') {
      throw new AmazonFetchError(
        `Timed out after ${timeoutMs}ms while connecting to Amazon.`,
        504,
        'AMAZON_TIMEOUT'
      );
    }
    throw new AmazonFetchError(
      `Network error while reaching Amazon: ${err.message}`,
      502,
      'AMAZON_NETWORK_ERROR'
    );
  }
}

/**
 * Fetches and parses a live Amazon product page by ASIN and marketplace domain.
 */
async function fetchAmazonListing(rawAsin, domain = 'com') {
  const asin = validateAndNormalizeAsin(rawAsin);
  const marketplace = resolveMarketplace(domain);
  const productUrl = `${marketplace.baseUrl}/dp/${asin}`;
  const timeoutMs = Number(process.env.AMAZON_FETCH_TIMEOUT_MS) || 15000;
  const userAgent = USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];

  const cookieJar = new Map();
  let response = await performAmazonGet(
    productUrl,
    buildRequestHeaders(marketplace.acceptLanguage, userAgent),
    timeoutMs
  );
  extractCookies(response.headers['set-cookie'], cookieJar);

  // If Amazon returns a soft block/503/CAPTCHA on a cold request, warm up session cookies once
  const initialHtml = typeof response.data === 'string' ? response.data : '';
  if (
    response.status === 503 ||
    response.status === 403 ||
    (initialHtml && isCaptchaHtml(initialHtml))
  ) {
    const warmupRes = await performAmazonGet(
      marketplace.baseUrl,
      buildRequestHeaders(marketplace.acceptLanguage, userAgent, serializeCookieJar(cookieJar)),
      timeoutMs
    );
    extractCookies(warmupRes.headers['set-cookie'], cookieJar);

    response = await performAmazonGet(
      productUrl,
      buildRequestHeaders(
        marketplace.acceptLanguage,
        userAgent,
        serializeCookieJar(cookieJar),
        marketplace.baseUrl
      ),
      timeoutMs
    );
  }

  const html = typeof response.data === 'string' ? response.data : '';

  if (response.status === 404 || (html && isNotFoundHtml(html))) {
    throw new AmazonFetchError(
      `ASIN "${asin}" was not found on amazon.${marketplace.domain}. Please verify the ASIN and selected marketplace.`,
      404,
      'ASIN_NOT_FOUND'
    );
  }

  if (html && isCaptchaHtml(html)) {
    throw new AmazonFetchError(
      `Amazon returned a Robot Check / CAPTCHA challenge for ASIN "${asin}" on amazon.${marketplace.domain}. Please wait a moment and retry.`,
      429,
      'AMAZON_CAPTCHA'
    );
  }

  if (response.status === 429) {
    throw new AmazonFetchError(
      `Amazon rate-limited the request (HTTP 429) for ASIN "${asin}". Please try again shortly.`,
      429,
      'AMAZON_RATE_LIMITED'
    );
  }

  if (response.status === 403 || response.status === 503 || response.status >= 500) {
    throw new AmazonFetchError(
      `Amazon blocked or returned HTTP ${response.status} for ASIN "${asin}" on amazon.${marketplace.domain}.`,
      502,
      'AMAZON_BLOCKED'
    );
  }

  if (!html || html.length < 500) {
    throw new AmazonFetchError(
      `Amazon returned an empty or incomplete HTML payload for ASIN "${asin}".`,
      502,
      'AMAZON_EMPTY_HTML'
    );
  }

  const parsed = parseListingHtml(html);

  if (!parsed.title) {
    const $ = cheerio.load(html);
    const pageTitle = cleanText($('title').first().text()) || 'unknown';
    const bodySnippet = cleanText($('body').text()).slice(0, 180);
    console.warn(
      `[amazonFetcher] Missing product title for ${asin} (amazon.${marketplace.domain}): status=${response.status}, htmlTitle="${pageTitle}", snippet="${bodySnippet}"`
    );
    throw new AmazonFetchError(
      `Could not locate product title in the Amazon page for ASIN "${asin}" on amazon.${marketplace.domain} (page title: "${pageTitle}"). Amazon may be serving an interstitial or unsupported layout from this server IP.`,
      502,
      'AMAZON_PARSE_ERROR'
    );
  }

  return {
    asin,
    marketplace: marketplace.domain,
    productUrl,
    ...parsed,
  };
}

module.exports = {
  AmazonFetchError,
  validateAndNormalizeAsin,
  resolveMarketplace,
  parseListingHtml,
  fetchAmazonListing,
};
