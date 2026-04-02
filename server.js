const express = require('express');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const CACHE_TTL_MS = 2 * 60 * 1000;

const OFF_WORLD_SEARCH = 'https://world.openfoodfacts.org/cgi/search.pl';
const OFF_US_SEARCH = 'https://us.openfoodfacts.org/cgi/search.pl';
const OFF_PRODUCT = 'https://world.openfoodfacts.org/api/v2/product';
const EWG_PRODUCT = 'https://api.ewg.org/food';
const NOMINATIM_SEARCH = 'https://nominatim.openstreetmap.org/search';

const cache = new Map();

app.use(express.static(path.resolve(__dirname)));

function toUrl(base, params) {
  const search = new URLSearchParams(params);
  return `${base}?${search.toString()}`;
}

function getCache(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    cache.delete(key);
    return null;
  }
  return hit.payload;
}

function setCache(key, payload) {
  cache.set(key, {
    payload,
    expiresAt: Date.now() + CACHE_TTL_MS
  });
}

async function fetchJsonWithRetries(url, attempts = 2) {
  let lastError = null;
  for (let i = 0; i < attempts; i += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'HealthyEcosystemsProxy/1.0'
        }
      });
      if (!response.ok) {
        lastError = new Error(`HTTP ${response.status}`);
        continue;
      }

      const type = String(response.headers.get('content-type') || '').toLowerCase();
      if (!type.includes('application/json')) {
        lastError = new Error('Non-JSON response');
        continue;
      }

      return await response.json();
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('Upstream request failed');
}

async function fetchFromMirrors(urls) {
  let lastError = null;
  for (const url of urls) {
    try {
      return await fetchJsonWithRetries(url, 2);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('All mirrors failed');
}

app.get('/api/off-search', async (req, res) => {
  const params = {
    search_terms: String(req.query.search_terms || ''),
    json: 'true',
    page: String(req.query.page || '1'),
    page_size: String(req.query.page_size || '25'),
    fields: String(req.query.fields || 'product_name,brands,code')
  };

  const cacheKey = `off-search:${JSON.stringify(params)}`;
  const cached = getCache(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const payload = await fetchFromMirrors([
      toUrl(OFF_WORLD_SEARCH, params),
      toUrl(OFF_US_SEARCH, params)
    ]);
    setCache(cacheKey, payload);
    res.json(payload);
  } catch (err) {
    res.status(502).json({
      error: 'OpenFoodFacts search failed',
      message: err.message
    });
  }
});

app.get('/api/off-product/:code', async (req, res) => {
  const code = encodeURIComponent(String(req.params.code || '').trim());
  const fields = encodeURIComponent(String(req.query.fields || 'product_name,brands,code'));
  if (!code) {
    res.status(400).json({ error: 'Missing product code' });
    return;
  }

  const cacheKey = `off-product:${code}:${fields}`;
  const cached = getCache(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const payload = await fetchJsonWithRetries(`${OFF_PRODUCT}/${code}.json?fields=${fields}`, 2);
    setCache(cacheKey, payload);
    res.json(payload);
  } catch (err) {
    res.status(502).json({
      error: 'OpenFoodFacts product failed',
      message: err.message
    });
  }
});

app.get('/api/ewg/:upc', async (req, res) => {
  const upc = String(req.params.upc || '').trim();
  if (!/^\d{8,14}$/.test(upc)) {
    res.status(400).json({ error: 'Invalid UPC format' });
    return;
  }

  const cacheKey = `ewg:${upc}`;
  const cached = getCache(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const payload = await fetchJsonWithRetries(`${EWG_PRODUCT}/${upc}?uuid=website`, 2);
    setCache(cacheKey, payload);
    res.json(payload);
  } catch (err) {
    res.status(502).json({
      error: 'EWG lookup failed',
      message: err.message
    });
  }
});

app.get('/api/store-signal', async (req, res) => {
  const store = String(req.query.store || '').trim();
  if (!store) {
    res.json([]);
    return;
  }

  const params = {
    format: 'jsonv2',
    limit: '5',
    q: `${store} grocery`
  };

  const cacheKey = `store-signal:${JSON.stringify(params)}`;
  const cached = getCache(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const payload = await fetchJsonWithRetries(toUrl(NOMINATIM_SEARCH, params), 2);
    const rows = Array.isArray(payload) ? payload : [];
    setCache(cacheKey, rows);
    res.json(rows);
  } catch (err) {
    res.status(502).json({
      error: 'Store signal lookup failed',
      message: err.message
    });
  }
});

app.listen(PORT, () => {
  console.log(`Healthy Ecosystems running at http://localhost:${PORT}`);
});
