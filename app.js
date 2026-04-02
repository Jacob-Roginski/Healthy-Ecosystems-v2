// ─── Configuration ──────────────────────────────────────────
const API_SEARCH  = 'https://world.openfoodfacts.org/cgi/search.pl';
const API_PRODUCT = 'https://world.openfoodfacts.org/api/v2/product';
const SEARCH_FIELDS = 'product_name,brands,code,image_front_small_url,image_front_url,nutriscore_grade,ecoscore_grade,nova_group';
const DETAIL_FIELDS = 'product_name,brands,code,quantity,categories,allergens,ingredients_text,image_url,image_front_url,image_front_small_url,image_nutrition_url,image_ingredients_url,image_packaging_url,nutriscore_grade,nutriscore_score,ecoscore_grade,ecoscore_score,nova_group,nutriments,nutrient_levels,selected_images';

const content   = document.getElementById('content');
const searchInp = document.getElementById('searchInput');
const searchInpDesktop = document.getElementById('searchInputDesktop');
const searchSuggestionList = document.getElementById('searchSuggestionList');
const searchSuggestionListDesktop = document.getElementById('searchSuggestionListDesktop');
const dashboard = document.getElementById('dashboard');
const homeContentMarkup = content ? content.innerHTML : '';
const PAGE_SIZE = 20;
const STORAGE_KEYS = {
  bought: 'healthy-ecosystems-bought',
  want: 'healthy-ecosystems-want',
  prefs: 'healthy-ecosystems-metric-prefs',
  recentSearches: 'healthy-ecosystems-recent-searches',
  productNameIndex: 'healthy-ecosystems-product-name-index',
  productNameIndexUpdatedAt: 'healthy-ecosystems-product-name-index-updated-at'
};
const DEFAULT_METRIC_PREFS = {
  budgetAmount: 250,
  budgetPeriod: 'week',
  city: '',
  state: ''
};
const CITY_OPTIONS_BY_STATE = {
  AL: ['Birmingham', 'Montgomery', 'Huntsville', 'Mobile', 'Tuscaloosa'],
  AZ: ['Phoenix', 'Tucson', 'Mesa', 'Scottsdale', 'Tempe'],
  CA: ['Los Angeles', 'San Diego', 'San Jose', 'San Francisco', 'Sacramento'],
  CO: ['Denver', 'Colorado Springs', 'Aurora', 'Fort Collins', 'Boulder'],
  FL: ['Miami', 'Orlando', 'Tampa', 'Jacksonville', 'St. Petersburg'],
  GA: ['Atlanta', 'Savannah', 'Athens', 'Augusta', 'Macon'],
  IL: ['Chicago', 'Aurora', 'Naperville', 'Rockford', 'Peoria'],
  MA: ['Boston', 'Worcester', 'Springfield', 'Lowell', 'Cambridge'],
  MI: ['Detroit', 'Grand Rapids', 'Warren', 'Ann Arbor', 'Lansing'],
  NC: ['Charlotte', 'Raleigh', 'Durham', 'Greensboro', 'Winston-Salem'],
  NJ: ['Newark', 'Jersey City', 'Paterson', 'Elizabeth', 'Trenton'],
  NY: ['New York', 'Buffalo', 'Rochester', 'Syracuse', 'Albany'],
  OH: ['Columbus', 'Cleveland', 'Cincinnati', 'Toledo', 'Akron'],
  OR: ['Portland', 'Eugene', 'Salem', 'Gresham', 'Bend'],
  PA: ['Philadelphia', 'Pittsburgh', 'Allentown', 'Erie', 'Harrisburg'],
  TN: ['Nashville', 'Memphis', 'Knoxville', 'Chattanooga', 'Clarksville'],
  TX: ['Houston', 'Dallas', 'Austin', 'San Antonio', 'Fort Worth'],
  VA: ['Virginia Beach', 'Richmond', 'Norfolk', 'Arlington', 'Alexandria'],
  WA: ['Seattle', 'Spokane', 'Tacoma', 'Vancouver', 'Bellevue'],
  WI: ['Milwaukee', 'Madison', 'Green Bay', 'Kenosha', 'Racine']
};
const HEALTHY_SEARCH_SUGGESTIONS = [
  {
    title: 'Leafy Greens',
    description: 'Fiber-rich, low-calorie staples for better heart and gut health.',
    query: 'spinach kale lettuce',
    image: 'https://images.unsplash.com/photo-1515543904379-3d757afe72e4?auto=format&fit=crop&w=320&q=70'
  },
  {
    title: 'High-Protein Picks',
    description: 'Lean proteins and plant proteins that support recovery and energy.',
    query: 'salmon tofu lentils',
    image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=320&q=70'
  },
  {
    title: 'Whole Grain Boost',
    description: 'Steady-energy options with more nutrients than refined grains.',
    query: 'oats quinoa brown rice',
    image: 'https://images.unsplash.com/photo-1586444248902-2f64eddc13df?auto=format&fit=crop&w=320&q=70'
  },
  {
    title: 'Better Snacks',
    description: 'Smarter snack swaps with less sugar and improved nutrition.',
    query: 'nuts yogurt fruit snack',
    image: 'https://images.unsplash.com/photo-1606787366850-de6330128bfc?auto=format&fit=crop&w=320&q=70'
  }
];
let debounceTimer;
let suggestDebounceTimer;
let localProductNameIndex = [];
let currentSearchSuggestions = [];
let activeSuggestionIndex = -1;
let currentProduct = null;
let searchState = {
  query: '',
  page: 1,
  totalPages: 1
};

// Sync both inputs
function syncInputs(source) {
  if (source === searchInp && searchInpDesktop) searchInpDesktop.value = searchInp.value;
  if (source === searchInpDesktop && searchInp) searchInp.value = searchInpDesktop.value;
}

// ─── Event listeners ────────────────────────────────────────
[searchInp, searchInpDesktop].forEach(inp => {
  if (!inp) return;
  inp.addEventListener('input', (e) => {
    syncInputs(inp);
    updateSearchSuggestions(inp.value.trim());
    activeSuggestionIndex = -1;
    renderSearchSuggestionPanels(currentSearchSuggestions, e.currentTarget);
  });
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      if (!currentSearchSuggestions.length) return;
      e.preventDefault();
      activeSuggestionIndex = Math.min(currentSearchSuggestions.length - 1, activeSuggestionIndex + 1);
      renderSearchSuggestionPanels(currentSearchSuggestions, inp);
      return;
    }
    if (e.key === 'ArrowUp') {
      if (!currentSearchSuggestions.length) return;
      e.preventDefault();
      activeSuggestionIndex = Math.max(0, activeSuggestionIndex - 1);
      renderSearchSuggestionPanels(currentSearchSuggestions, inp);
      return;
    }
    if (e.key === 'Enter') {
      syncInputs(inp);
      clearTimeout(debounceTimer);
      const chosenSuggestion = activeSuggestionIndex >= 0 ? currentSearchSuggestions[activeSuggestionIndex] : '';
      const q = (chosenSuggestion || inp.value || '').trim();
      if (q) doSearch(q, 1);
      hideSearchSuggestionPanels();
      activeSuggestionIndex = -1;
    }
    if (e.key === 'Escape') {
      hideSearchSuggestionPanels();
      activeSuggestionIndex = -1;
    }
  });
  inp.addEventListener('focus', () => {
    updateSearchSuggestions(inp.value.trim());
  });
  inp.addEventListener('blur', () => {
    setTimeout(() => {
      hideSearchSuggestionPanels();
      activeSuggestionIndex = -1;
    }, 130);
  });
});

document.addEventListener('click', (e) => {
  if (!(e.target instanceof Element)) return;
  if (e.target.closest('.search-wrap')) return;
  hideSearchSuggestionPanels();
  activeSuggestionIndex = -1;
});

const quickBar = document.getElementById('quickBar');
const DEFAULT_QUICK_CHIPS = quickBar
  ? Array.from(quickBar.querySelectorAll('.quick-chip')).map((chip) => ({
      q: chip.dataset.q || '',
      label: chip.textContent || ''
    }))
  : [];

if (quickBar) {
  renderQuickSearchChips();
}

if (quickBar) {
  quickBar.addEventListener('click', (e) => {
    const chip = e.target.closest('.quick-chip');
    if (!chip) return;
    const q = chip.dataset.q;
    if (searchInp) searchInp.value = q;
    if (searchInpDesktop) searchInpDesktop.value = q;
    doSearch(q, 1);
  });
}

// Keep bottom nav active state visual
const navItems = Array.from(document.querySelectorAll('.tab-item, .desktop-nav-item'));

function setActiveTab(name) {
  navItems.forEach((button) => {
    button.classList.toggle('active', button.dataset.nav === name);
  });
}

// ─── Search ─────────────────────────────────────────────────
async function doSearch(query, page = 1) {
  if (!content) return;
  if (page === 1) {
    rememberRecentSearch(query);
    renderQuickSearchChips();
  }
  if (dashboard) {
    dashboard.classList.add('search-page');
    dashboard.classList.remove('detail-page', 'profile-page', 'list-page');
  }
  setActiveTab('search');

  searchState = {
    ...searchState,
    query,
    page: Math.max(1, page)
  };

  content.innerHTML = '<div class="spinner"></div><p class="loading-text">Searching…</p>';
  try {
    const url = `${API_SEARCH}?search_terms=${encodeURIComponent(query)}&json=true&page=${searchState.page}&page_size=${PAGE_SIZE}&fields=${SEARCH_FIELDS}`;
    const res = await fetch(url);
    const data = await res.json();
    renderSearchResults(data, query, searchState.page);
  } catch (err) {
    content.innerHTML = `<div class="empty-state"><h3>Network Error</h3><p>${err.message}</p></div>`;
  }
}

function renderSearchResults(data, query, page) {
  if (!content) return;
  if (dashboard) {
    dashboard.classList.add('search-page');
    dashboard.classList.remove('detail-page', 'profile-page', 'list-page');
  }

  const totalCount = Number(data.count) || 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  searchState.totalPages = totalPages;

  const products = (data.products || []).filter(p => p.product_name);
  if (!products.length) {
    content.innerHTML = `<div class="results-head fade-in">
      <button class="back-home-btn" onclick="showHome()">Home</button>
      <p>0 results for "${esc(query)}"</p>
      <button class="filter-pill" type="button">Filter</button>
    </div>
    <div class="empty-state fade-in">
      <h3>No results</h3><p>Try a different search term.</p></div>`;
    return;
  }
  let html = `<div class="results-head fade-in">
    <button class="back-home-btn" onclick="showHome()">Home</button>
    <p>${totalCount.toLocaleString()} results for "${esc(query)}"</p>
    <button class="filter-pill" type="button">Filter</button>
  </div>`;
  html += '<div class="product-grid fade-in">';
  for (const p of products) {
    const img = p.image_front_small_url || p.image_front_url || '';
    const ns  = p.nutriscore_grade || '';
    const eco = p.ecoscore_grade || '';
    html += `<div class="product-tile" onclick="loadProduct('${p.code}')">
      <img src="${img || 'data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2280%22 height=%2280%22><rect fill=%22%23222%22 width=%2280%22 height=%2280%22/><text x=%2240%22 y=%2244%22 text-anchor=%22middle%22 fill=%22%23555%22 font-size=%2212%22>No image</text></svg>'}" alt="${esc(p.product_name)}" loading="lazy" />
      <div class="tile-name">${esc(p.product_name)}</div>
      <div class="tile-brand">${esc(p.brands || '')}</div>
      <div class="tile-scores">
        ${ns ? `<span class="mini-badge ns-${ns}">${ns.toUpperCase()}</span>` : ''}
        ${eco && eco !== 'unknown' ? `<span class="mini-badge" style="background:var(--hero-edge);color:var(--green)">Eco ${eco.toUpperCase()}</span>` : ''}
        ${p.nova_group ? `<span class="mini-badge" style="background:var(--surface);color:var(--muted);border:1px solid rgba(255,255,255,.1)">Nova ${p.nova_group}</span>` : ''}
      </div>
    </div>`;
  }
  html += '</div>';
  html += renderPagination(totalPages, page);
  content.innerHTML = html;
}

function renderPagination(totalPages, currentPage) {
  if (totalPages <= 1) return '';

  const pages = getVisiblePages(totalPages, currentPage);
  return `<div class="pagination-wrap fade-in">
    <button class="pager-btn" onclick="goToPage(${Math.max(1, currentPage - 1)})" ${currentPage === 1 ? 'disabled' : ''}>‹</button>
    ${pages.map((value) => value === '…'
      ? '<span class="pager-ellipsis">…</span>'
      : `<button class="pager-btn ${value === currentPage ? 'active' : ''}" onclick="goToPage(${value})">${value}</button>`
    ).join('')}
    <button class="pager-btn" onclick="goToPage(${Math.min(totalPages, currentPage + 1)})" ${currentPage === totalPages ? 'disabled' : ''}>›</button>
  </div>`;
}

function getVisiblePages(totalPages, currentPage) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const pages = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) pages.push('…');
  for (let page = start; page <= end; page += 1) pages.push(page);
  if (end < totalPages - 1) pages.push('…');
  pages.push(totalPages);

  return pages;
}

function goToPage(page) {
  if (!searchState.query) return;
  if (page < 1 || page > searchState.totalPages) return;
  doSearch(searchState.query, page);
}

// ─── Product Detail ─────────────────────────────────────────
async function loadProduct(code) {
  if (!content) return;
  if (dashboard) {
    dashboard.classList.remove('search-page', 'profile-page', 'list-page');
    dashboard.classList.add('detail-page');
  }
  content.innerHTML = '<div class="spinner"></div><p class="loading-text">Loading product…</p>';
  try {
    const url = `${API_PRODUCT}/${code}.json?fields=${DETAIL_FIELDS}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.status === 0) throw new Error('Product not found');
    renderProduct(data.product);
  } catch (err) {
    content.innerHTML = `<div class="empty-state"><h3>Error</h3><p>${err.message}</p></div>`;
  }
}

function renderProduct(p) {
  if (!content) return;
  if (dashboard) {
    dashboard.classList.remove('search-page', 'profile-page', 'list-page');
    dashboard.classList.add('detail-page');
  }
  const estimate = estimateCurrentProductMeta(p);
  currentProduct = {
    code: p.code,
    name: p.product_name || 'Unknown item',
    brand: p.brands || '',
    image: p.image_front_small_url || p.image_front_url || '',
    score: (p.nutriscore_grade || '').toUpperCase(),
    co2Kg: estimate.co2Kg,
    price: estimate.price,
    localAffinity: estimate.localAffinity
  };
  const nm = p.nutriments || {};
  const nl = p.nutrient_levels || {};
  const ns = (p.nutriscore_grade || '').toLowerCase();
  const eco = (p.ecoscore_grade || '').toLowerCase();

  const nsMap = { a: 90, b: 72, c: 54, d: 36, e: 18 };
  const novaMap = { 1: 100, 2: 70, 3: 45, 4: 20 };
  const nsVal  = nsMap[ns]  ?? 0;
  const ecoVal = nsMap[eco] ?? 0;
  const novaVal = novaMap[p.nova_group] ?? 0;
  const ecoScore = Math.round((nsVal * 0.4 + ecoVal * 0.35 + novaVal * 0.25) || 0);

  const ratingColor = ecoScore >= 70 ? 'var(--green)' : ecoScore >= 45 ? 'var(--amber)' : 'var(--red)';

  const images = [p.image_front_url, p.image_nutrition_url, p.image_ingredients_url, p.image_packaging_url].filter(Boolean);

  let html = `
  <button class="back-btn" onclick="goHome()">
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
    Back to results
  </button>

  <div class="detail-layout">
  <div class="detail-left">
    ${p.image_front_url ? `<div class="product-img-wrap fade-in"><img src="${p.image_front_url}" alt="${esc(p.product_name)}" /></div>` : ''}

    <div class="card hero-card fade-in">
      <div class="hero-label">
        <div class="circle-icon">◎</div>
        Ecosystems Score
      </div>
      <div class="hero-score">${ecoScore}<sup>/100</sup></div>
      <p class="hero-sub">${esc(p.product_name)} ${p.quantity ? '· ' + esc(p.quantity) : ''}</p>
      <div class="product-actions">
        <button class="save-btn" onclick="saveCurrentProduct('bought')">+ Bought</button>
        <button class="save-btn alt" onclick="saveCurrentProduct('want')">+ Want</button>
      </div>
      <div class="rating-row">
        <span class="rating-text">Rating</span>
        <div class="rating-bar"><div class="rating-fill" style="width:${ecoScore}%;background:${ratingColor}"></div></div>
        <span class="badge-btn">${ecoScore >= 70 ? 'Good' : ecoScore >= 45 ? 'Fair' : 'Poor'}</span>
      </div>
    </div>`;

  const nutriscoreNum = p.nutriscore_score || '—';
  const ecoscoreNum = p.ecoscore_score || '—';
  html += `
    <div class="gauge-section fade-in">
      <div class="card gauge-card">
        <div class="card-title">Nutri-Score${nutriscoreNum !== '—' ? ` <span>(${nutriscoreNum})</span>` : ''}</div>
        <div class="nutriscore-row">
          ${['a','b','c','d','e'].map(l => `<div class="ns-letter ns-${l} ${ns===l?'active':''}">${l.toUpperCase()}</div>`).join('')}
        </div>
      </div>
      <div class="card gauge-card">
        <div class="card-title">Eco-Score${ecoscoreNum !== '—' ? ` <span>(${ecoscoreNum})</span>` : ''}</div>
        <div class="ecoscore-badge-wrap">
          <div class="ecoscore-badge grade-${eco || 'unknown'}">
            ${eco === 'na' ? 'NA' : (eco && eco !== 'unknown' ? eco.toUpperCase() : '?')}
          </div>
        </div>
      </div>
    </div>
  </div>

  <div class="detail-right">`;

  const levelLabels = { low: 'Low', moderate: 'Moderate', high: 'High' };
  if (Object.keys(nl).length) {
    html += `<p class="section-title">Nutrient Levels</p><div class="card fade-in" style="display:flex;flex-wrap:wrap;gap:6px">`;
    for (const [key, level] of Object.entries(nl)) {
      html += `<span class="level-pill ${level}"><span class="level-dot"></span>${esc(key.replace(/-/g,' '))} — ${levelLabels[level] || level}</span>`;
    }
    html += '</div>';
  }

  const nutrItems = [
    { key: 'energy-kcal_100g', label: 'Energy', unit: 'kcal', max: 900, color: 'var(--green)' },
    { key: 'fat_100g', label: 'Fat', unit: 'g', max: 100, color: 'var(--amber)' },
    { key: 'saturated-fat_100g', label: 'Sat. Fat', unit: 'g', max: 40, color: 'var(--red)' },
    { key: 'carbohydrates_100g', label: 'Carbs', unit: 'g', max: 100, color: '#78a5ff' },
    { key: 'sugars_100g', label: 'Sugars', unit: 'g', max: 100, color: '#ffd367' },
    { key: 'fiber_100g', label: 'Fiber', unit: 'g', max: 30, color: '#9ce56f' },
    { key: 'proteins_100g', label: 'Proteins', unit: 'g', max: 50, color: '#c39bff' },
    { key: 'salt_100g', label: 'Salt', unit: 'g', max: 6, color: '#ffb0a6' },
  ];
  html += `<p class="section-title">Nutrition per 100g</p><div class="card fade-in"><div class="nutrition-bars">`;
  for (const n of nutrItems) {
    const val = nm[n.key];
    if (val == null) continue;
    const pct = Math.min((val / n.max) * 100, 100);
    html += `<div class="nutr-bar-row">
      <span class="nutr-bar-label">${n.label}</span>
      <div class="nutr-bar-track"><div class="nutr-bar-fill" style="width:${pct}%;background:${n.color}"></div></div>
      <span class="nutr-bar-val">${Number(val).toFixed(1)} ${n.unit}</span>
    </div>`;
  }
  html += '</div></div>';

  if (p.nova_group) {
    const novaColors = { 1: '#038141', 2: '#85bb2f', 3: '#ee8100', 4: '#e63e11' };
    const novaDescs  = {
      1: 'Unprocessed or minimally processed',
      2: 'Processed culinary ingredients',
      3: 'Processed foods',
      4: 'Ultra-processed products'
    };
    html += `<p class="section-title">NOVA Group</p>
    <div class="card fade-in">
      <div class="nova-badge">
        <span class="nova-dot" style="background:${novaColors[p.nova_group] || 'var(--muted)'}"></span>
        Group ${p.nova_group}
      </div>
      <p class="nova-desc">${novaDescs[p.nova_group] || ''}</p>
    </div>`;
  }

  if (p.ingredients_text) {
    html += `<p class="section-title">Ingredients</p><div class="card fade-in">
      <div class="ingredients-text">${esc(p.ingredients_text)}</div>`;
    if (p.allergens) {
      const allergens = p.allergens.split(',').map(a => a.replace(/^en:/, '').trim()).filter(Boolean);
      if (allergens.length) {
        html += `<div class="allergen-tags">${allergens.map(a => `<span class="allergen-tag">⚠ ${esc(a)}</span>`).join('')}</div>`;
      }
    }
    html += '</div>';
  }

  if (images.length > 1) {
    html += `<p class="section-title">Product Images</p><div class="card fade-in">
      <div class="img-gallery">${images.map(u => `<img src="${u}" alt="Product photo" loading="lazy" onclick="window.open('${u}','_blank')" />`).join('')}</div>
    </div>`;
  }

  html += `<p class="section-title">Nutrition Summary</p>
  <div class="gauge-section fade-in">
    <div class="card gauge-card">
      <div class="card-title">Health Score<span>(composite)</span></div>
      <div class="gauge-value" style="color:${ratingColor}">${ecoScore}</div>
    </div>
    <div class="card list-card">
      <div class="card-title">Key Nutrients</div>
      ${nutrientList(nm)}
    </div>
  </div>
  </div>
  </div>`;

  content.innerHTML = html;
  content.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function nutrientList(nm) {
  const items = [
    { k: 'proteins_100g', name: 'Protein', color: '#c39bff' },
    { k: 'fat_100g',      name: 'Fat',     color: '#f5b757' },
    { k: 'carbohydrates_100g', name: 'Carbs', color: '#78a5ff' },
    { k: 'sugars_100g',   name: 'Sugars',  color: '#ffd367' },
    { k: 'fiber_100g',    name: 'Fiber',   color: '#9ce56f' },
    { k: 'salt_100g',     name: 'Salt',    color: '#ffb0a6' },
  ];
  return items
    .filter(i => nm[i.k] != null)
    .map(i => `<div class="list-item">
      <span class="list-dot" style="background:${i.color}"></span>
      ${i.name}
      <span class="list-item-val">${Number(nm[i.k]).toFixed(1)}g</span>
    </div>`)
    .join('');
}

// ─── Barcode lookup ─────────────────────────────────────────
function promptBarcode() {
  setActiveTab('scan');
  const code = prompt('Enter a product barcode:');
  if (code && /^\d+$/.test(code.trim())) {
    loadProduct(code.trim());
  }
}

// ─── Go Home ────────────────────────────────────────────────
function goHome() {
  const lastQ = searchState.query || (searchInp ? searchInp.value.trim() : '');
  if (lastQ) {
    doSearch(lastQ, searchState.page || 1);
  } else {
    showHome();
  }
}

function showHome() {
  if (dashboard) {
    dashboard.classList.remove('search-page', 'detail-page', 'profile-page', 'list-page');
  }
  if (content) {
    content.innerHTML = homeContentMarkup;
  }
  setActiveTab('home');
  updateDashboardMetrics();
  renderHomeEcosystemSummary();
}

function showSearchPage() {
  if (!dashboard || !content) return;
  dashboard.classList.remove('detail-page', 'profile-page', 'list-page');
  dashboard.classList.add('search-page');
  setActiveTab('search');

  if (searchState.query) {
    doSearch(searchState.query, searchState.page || 1);
  } else {
    content.innerHTML = `${renderPreSearchSuggestions()}`;
  }

  const targetInput = window.innerWidth >= 900 ? searchInpDesktop : searchInp;
  if (targetInput) targetInput.focus();
}

function renderPreSearchSuggestions() {
  return `<div class="results-head fade-in">
      <button class="back-home-btn" onclick="showHome()">Home</button>
      <p>Search products to view results</p>
      <button class="filter-pill" type="button">Filter</button>
    </div>
    <section class="healthy-suggestions fade-in">
      <div class="healthy-suggestions-head">
        <h3>Healthy Suggestions</h3>
        <p>Quick ideas before you search</p>
      </div>
      <div class="healthy-suggestion-grid">
        ${HEALTHY_SEARCH_SUGGESTIONS.map((item) => `<button type="button" class="healthy-suggestion-card" onclick="runSuggestedSearch('${esc(item.query)}')">
          <img src="${item.image}" alt="${esc(item.title)}" loading="lazy" />
          <div>
            <h4>${esc(item.title)}</h4>
            <p>${esc(item.description)}</p>
          </div>
        </button>`).join('')}
      </div>
    </section>`;
}

function runSuggestedSearch(query) {
  if (!query) return;
  if (searchInp) searchInp.value = query;
  if (searchInpDesktop) searchInpDesktop.value = query;
  doSearch(query, 1);
}

function showProfile() {
  if (!dashboard) return;
  dashboard.classList.remove('search-page', 'detail-page', 'list-page');
  dashboard.classList.add('profile-page');
  renderProfilePage();
  setActiveTab('profile');
}

function showListPage() {
  if (!dashboard) return;
  dashboard.classList.remove('search-page', 'detail-page', 'profile-page');
  dashboard.classList.add('list-page');
  renderShoppingLists();
  setActiveTab('list');
}

function saveCurrentProduct(type) {
  if (!currentProduct) return;
  const key = type === 'bought' ? STORAGE_KEYS.bought : STORAGE_KEYS.want;
  const list = getStoredList(key);
  const listLabel = type === 'bought' ? 'Bought' : 'Want';

  if (list.some(item => item.code === currentProduct.code)) {
    showToast(`${currentProduct.name} is already in ${listLabel}.`, 'warning');
    return;
  }

  list.unshift({
    ...currentProduct,
    savedAt: Date.now()
  });
  localStorage.setItem(key, JSON.stringify(list.slice(0, 100)));
  updateDashboardMetrics();
  renderProfilePage();
  showToast(`Added ${currentProduct.name} to ${listLabel}.`, 'success');

  if (dashboard && dashboard.classList.contains('list-page')) {
    renderShoppingLists();
  }
}

function renderShoppingLists() {
  const boughtListEl = document.getElementById('boughtList');
  const wantListEl = document.getElementById('wantList');
  const boughtCountEl = document.getElementById('boughtCount');
  const wantCountEl = document.getElementById('wantCount');
  if (!boughtListEl || !wantListEl || !boughtCountEl || !wantCountEl) return;

  const bought = getStoredList(STORAGE_KEYS.bought);
  const want = getStoredList(STORAGE_KEYS.want);

  boughtCountEl.textContent = String(bought.length);
  wantCountEl.textContent = String(want.length);

  boughtListEl.innerHTML = renderShoppingRows(bought, 'bought');
  wantListEl.innerHTML = renderShoppingRows(want, 'want');
}

function renderShoppingRows(items, type) {
  if (!items.length) {
    return `<p class="shopping-empty">No items yet. Open a product and tap "+ ${type === 'bought' ? 'Bought' : 'Want'}".</p>`;
  }

  return items.map((item) => `<div class="shopping-row" role="button" tabindex="0" onclick="openSavedItem('${esc(item.code)}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openSavedItem('${esc(item.code)}')}">
    <div class="shopping-thumb">${item.image ? `<img src="${item.image}" alt="${esc(item.name)}" />` : '•'}</div>
    <div class="shopping-meta">
      <p>${esc(item.name)}</p>
      <span>${esc(item.brand || 'Unknown brand')}</span>
    </div>
    <button class="shopping-remove" onclick="removeFromList(event, '${type}', '${esc(item.code)}')">×</button>
  </div>`).join('');
}

function openSavedItem(code) {
  if (!code) return;
  loadProduct(code);
}

function removeFromList(event, type, code) {
  if (event) event.stopPropagation();
  const key = type === 'bought' ? STORAGE_KEYS.bought : STORAGE_KEYS.want;
  const list = getStoredList(key).filter(item => item.code !== code);
  localStorage.setItem(key, JSON.stringify(list));
  renderShoppingLists();
  updateDashboardMetrics();
  renderProfilePage();
}

function getStoredList(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || '[]');
  } catch {
    return [];
  }
}

function getRecentSearches() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.recentSearches) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter((item) => typeof item === 'string' && item.trim()).slice(0, 6);
  } catch {
    return [];
  }
}

function rememberRecentSearch(query) {
  const normalized = (query || '').trim();
  if (normalized.length < 2) return;

  const existing = getRecentSearches();
  const next = [
    normalized,
    ...existing.filter((item) => item.toLowerCase() !== normalized.toLowerCase())
  ].slice(0, 6);

  localStorage.setItem(STORAGE_KEYS.recentSearches, JSON.stringify(next));
}

function renderQuickSearchChips() {
  if (!quickBar) return;

  const recent = getRecentSearches();
  const defaults = DEFAULT_QUICK_CHIPS.map((chip) =>
    `<button class="quick-chip" data-q="${esc(chip.q)}">${esc(chip.label)}</button>`
  );

  const recentMarkup = recent.length
    ? [
        '<span class="quick-label">Recent</span>',
        ...recent.map((term) => `<button class="quick-chip quick-chip-recent" data-q="${esc(term)}">${esc(term)}</button>`)
      ]
    : [];

  quickBar.innerHTML = [...defaults, ...recentMarkup].join('');
}

function updateSearchSuggestions(query) {
  const datalist = document.getElementById('searchSuggestions');

  clearTimeout(suggestDebounceTimer);
  suggestDebounceTimer = setTimeout(() => {
    const q = (query || '').trim();
    if (!q) {
      currentSearchSuggestions = [];
      if (datalist) datalist.innerHTML = '';
      renderSearchSuggestionPanels([], null);
      return;
    }

    const merged = getLocalNameSuggestions(q, 10);
    currentSearchSuggestions = merged;
    if (datalist) {
      datalist.innerHTML = merged.map((term) => `<option value="${esc(term)}"></option>`).join('');
    }
    const activeInput = document.activeElement === searchInpDesktop ? searchInpDesktop : searchInp;
    renderSearchSuggestionPanels(merged, activeInput);
  }, 20);
}

function renderSearchSuggestionPanels(suggestions, sourceInput) {
  renderSearchSuggestionPanel(searchSuggestionList, suggestions, sourceInput, searchInp);
  renderSearchSuggestionPanel(searchSuggestionListDesktop, suggestions, sourceInput, searchInpDesktop);
}

function renderSearchSuggestionPanel(panel, suggestions, sourceInput, inputRef) {
  if (!panel) return;
  if (!sourceInput || sourceInput !== inputRef || !suggestions.length) {
    panel.innerHTML = '';
    panel.classList.remove('show');
    return;
  }

  panel.innerHTML = suggestions.map((term, index) => `
    <button type="button" class="search-suggestion-item ${index === activeSuggestionIndex ? 'active' : ''}" data-term="${esc(term)}" onclick="applySearchSuggestionFromElement(this)">${esc(term)}</button>
  `).join('');
  panel.classList.add('show');
}

function hideSearchSuggestionPanels() {
  if (searchSuggestionList) {
    searchSuggestionList.innerHTML = '';
    searchSuggestionList.classList.remove('show');
  }
  if (searchSuggestionListDesktop) {
    searchSuggestionListDesktop.innerHTML = '';
    searchSuggestionListDesktop.classList.remove('show');
  }
}

function applySearchSuggestion(term) {
  const value = (term || '').trim();
  if (!value) return;

  if (searchInp) searchInp.value = value;
  if (searchInpDesktop) searchInpDesktop.value = value;
  hideSearchSuggestionPanels();
  activeSuggestionIndex = -1;
  doSearch(value, 1);
}

function applySearchSuggestionFromElement(el) {
  if (!el) return;
  const term = el.getAttribute('data-term') || '';
  applySearchSuggestion(term);
}

function getLocalNameSuggestions(query, limit = 10) {
  const q = String(query || '').trim().toLowerCase();
  if (!q || !localProductNameIndex.length) return [];

  const startsWith = [];
  const contains = [];
  for (const name of localProductNameIndex) {
    const lc = name.toLowerCase();
    if (lc.startsWith(q)) {
      startsWith.push(name);
    } else if (lc.includes(q)) {
      contains.push(name);
    }
    if (startsWith.length >= limit) break;
  }

  const merged = dedupeTerms([...startsWith, ...contains]);
  return merged.slice(0, limit);
}

function loadLocalProductNameIndex() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.productNameIndex) || '[]');
    if (!Array.isArray(raw)) {
      localProductNameIndex = [];
      return;
    }
    localProductNameIndex = raw
      .filter((name) => typeof name === 'string' && name.trim().length >= 2)
      .slice(0, 8000);
  } catch {
    localProductNameIndex = [];
  }
}

function getProductIndexAgeMs() {
  const ts = Number(localStorage.getItem(STORAGE_KEYS.productNameIndexUpdatedAt) || 0);
  if (!ts) return Number.POSITIVE_INFINITY;
  return Date.now() - ts;
}

async function ensureLocalProductNameIndex() {
  loadLocalProductNameIndex();
  const isStale = getProductIndexAgeMs() > 3 * 24 * 60 * 60 * 1000;
  const tooSmall = localProductNameIndex.length < 500;
  if (!isStale && !tooSmall) return;

  try {
    const refreshed = await buildProductNameIndexFromApi();
    if (!refreshed.length) return;

    localProductNameIndex = refreshed;
    localStorage.setItem(STORAGE_KEYS.productNameIndex, JSON.stringify(refreshed));
    localStorage.setItem(STORAGE_KEYS.productNameIndexUpdatedAt, String(Date.now()));
  } catch {
    // Keep existing local index when refresh fails.
  }
}

async function buildProductNameIndexFromApi() {
  const seedQueries = ['a', 'e', 'o', 'milk', 'bread', 'organic'];
  const requests = seedQueries.map((seed) => {
    const url = `${API_SEARCH}?search_terms=${encodeURIComponent(seed)}&json=true&page=1&page_size=250&fields=product_name`;
    return fetch(url)
      .then((res) => res.json())
      .then((data) => (data.products || []).map((p) => String(p.product_name || '').trim()).filter(Boolean))
      .catch(() => []);
  });

  const results = await Promise.all(requests);
  const merged = dedupeTerms(results.flat())
    .filter((name) => name.length >= 2)
    .slice(0, 8000);

  return merged;
}

function dedupeTerms(items) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    const key = String(item || '').trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(String(item).trim());
  }
  return out;
}

function renderProfilePage() {
  const topBoughtList = document.getElementById('topBoughtList');
  const recentBoughtList = document.getElementById('recentBoughtList');
  const allTimeLeaderboard = document.getElementById('allTimeLeaderboard');
  const weeklyLeaderboard = document.getElementById('weeklyLeaderboard');
  const profilePoints = document.getElementById('profilePoints');
  const profileHealth = document.getElementById('profileHealth');
  const profileMonthlyGain = document.getElementById('profileMonthlyGain');
  const profileRank = document.getElementById('profileRank');
  const profileWeeklyRank = document.getElementById('profileWeeklyRank');
  const headerLeaderboardRank = document.getElementById('headerLeaderboardRank');
  const profileLeaderboardLabel = document.getElementById('profileLeaderboardLabel');
  if (!topBoughtList || !recentBoughtList || !allTimeLeaderboard || !weeklyLeaderboard || !profilePoints || !profileHealth || !profileRank || !profileWeeklyRank || !profileMonthlyGain) return;

  const scored = getScoredBoughtItems();

  const totalPoints = scored.reduce((sum, item) => sum + item.points, 0);
  const averageHealth = scored.length ? Math.round(scored.reduce((sum, item) => sum + item.healthScore, 0) / scored.length) : 0;
  const monthlyGain = getMonthlyScoreGain(scored);
  const weeklyGain = getWeeklyScoreGain(scored);

  profilePoints.textContent = String(totalPoints);
  profileHealth.textContent = String(averageHealth);
  profileMonthlyGain.textContent = `+${monthlyGain}`;

  topBoughtList.innerHTML = renderTopBoughtRows(scored);
  recentBoughtList.innerHTML = renderRecentBoughtRows(scored);

  const board = buildAllTimeLeaderboard(totalPoints);
  const userRank = board.findIndex((entry) => entry.user === 'Liam Nelson') + 1;
  const rankText = `#${userRank || board.length}`;
  profileRank.textContent = rankText;
  if (headerLeaderboardRank) headerLeaderboardRank.textContent = rankText;
  if (profileLeaderboardLabel) profileLeaderboardLabel.textContent = `Leaderboard ${rankText}`;
  allTimeLeaderboard.innerHTML = renderLeaderboardRows(board);

  const weeklyBoard = buildWeeklyLeaderboard(weeklyGain);
  const userWeeklyRank = weeklyBoard.findIndex((entry) => entry.user === 'Liam Nelson') + 1;
  profileWeeklyRank.textContent = `#${userWeeklyRank || weeklyBoard.length}`;
  weeklyLeaderboard.innerHTML = renderLeaderboardRows(weeklyBoard);
}

function getScoredBoughtItems() {
  const bought = getStoredList(STORAGE_KEYS.bought);
  return bought.map((item) => {
    const healthScore = getHealthScore(item);
    return {
      ...item,
      healthScore,
      points: healthScore
    };
  });
}

function getHealthScore(item) {
  const grade = String(item.score || '').trim().toUpperCase();
  const byNutri = { A: 95, B: 82, C: 64, D: 43, E: 22 };
  if (byNutri[grade] != null) return byNutri[grade];

  const fallbackCo2 = getItemCo2(item);
  if (fallbackCo2 <= 0.8) return 88;
  if (fallbackCo2 <= 1.6) return 72;
  if (fallbackCo2 <= 2.8) return 55;
  if (fallbackCo2 <= 4.2) return 40;
  return 28;
}

function renderTopBoughtRows(scoredItems) {
  if (!scoredItems.length) {
    return '<p class="shopping-empty">No bought items yet. Add products to start earning points.</p>';
  }

  const grouped = new Map();
  for (const item of scoredItems) {
    const key = item.code || item.name;
    const existing = grouped.get(key) || {
      name: item.name,
      brand: item.brand || 'Unknown brand',
      count: 0,
      totalPoints: 0,
      totalHealth: 0
    };
    existing.count += 1;
    existing.totalPoints += item.points;
    existing.totalHealth += item.healthScore;
    grouped.set(key, existing);
  }

  const top = Array.from(grouped.values())
    .sort((a, b) => b.totalPoints - a.totalPoints)
    .slice(0, 5);

  return top.map((entry) => {
    const avgHealth = Math.round(entry.totalHealth / Math.max(1, entry.count));
    return `<div class="profile-row">
      <span class="pill plus">+${entry.totalPoints}</span>
      <p>${esc(entry.name)} (${entry.count}x)</p>
      <b>${avgHealth}/100</b>
    </div>`;
  }).join('');
}

function renderRecentBoughtRows(scoredItems) {
  if (!scoredItems.length) {
    return '<p class="shopping-empty">No recent purchases yet.</p>';
  }

  const recent = [...scoredItems]
    .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))
    .slice(0, 6);

  return recent.map((item) => `<div class="profile-row">
    <span class="pill plus">+${item.points}</span>
    <p>${esc(item.name)}</p>
    <b>${item.healthScore}/100</b>
  </div>`).join('');
}

function buildAllTimeLeaderboard(userPoints) {
  const mock = [
    { user: 'Avery Green', points: 2380 },
    { user: 'Riley Hart', points: 2210 },
    { user: 'Jordan Kim', points: 1985 },
    { user: 'Casey Lopez', points: 1740 },
    { user: 'Morgan Shaw', points: 1560 }
  ];

  const withUser = [...mock, { user: 'Liam Nelson', points: userPoints }];
  return withUser.sort((a, b) => b.points - a.points).slice(0, 6);
}

function buildWeeklyLeaderboard(userPoints) {
  const mock = [
    { user: 'Avery Green', points: 360 },
    { user: 'Riley Hart', points: 332 },
    { user: 'Jordan Kim', points: 291 },
    { user: 'Casey Lopez', points: 254 },
    { user: 'Morgan Shaw', points: 230 }
  ];
  const withUser = [...mock, { user: 'Liam Nelson', points: userPoints }];
  return withUser.sort((a, b) => b.points - a.points).slice(0, 6);
}

function renderLeaderboardRows(board) {
  return board.map((entry, idx) => `<div class="leader-row ${entry.user === 'Liam Nelson' ? 'active' : ''}">
    <span>${idx + 1}</span>
    <p>${esc(entry.user)}</p>
    <b>${entry.points}</b>
  </div>`).join('');
}

function getMonthlyScoreGain(scoredItems) {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  return scoredItems
    .filter((item) => !item.savedAt || item.savedAt >= monthStart)
    .reduce((sum, item) => sum + item.points, 0);
}

function getWeeklyScoreGain(scoredItems) {
  const weekCutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
  return scoredItems
    .filter((item) => !item.savedAt || item.savedAt >= weekCutoff)
    .reduce((sum, item) => sum + item.points, 0);
}

function calculateEcosystemScore(scoredItems) {
  const totalPoints = scoredItems.reduce((sum, item) => sum + item.points, 0);
  const weeklyPoints = getWeeklyScoreGain(scoredItems);
  const healthyCount = scoredItems.filter((item) => item.healthScore >= 75).length;
  const veryHealthyCount = scoredItems.filter((item) => item.healthScore >= 88).length;
  const lowHealthCount = scoredItems.filter((item) => item.healthScore < 55).length;
  const avgHealth = scoredItems.length
    ? scoredItems.reduce((sum, item) => sum + item.healthScore, 0) / scoredItems.length
    : 50;
  const perf = getPerformanceFactors();
  const rawScore = 900
    + totalPoints * 3.4
    + weeklyPoints * 2.5
    + healthyCount * 26
    + veryHealthyCount * 20
    + (avgHealth - 50) * 7
    - lowHealthCount * 18
    + perf.budgetImpact
    + perf.emissionsImpact;
  return clamp(Math.round(rawScore), 500, 9999);
}

function getPerformanceFactors() {
  const prefs = getMetricPrefs();
  const items = getTrackedItemsByPeriod(prefs.budgetPeriod);
  const totalSpend = items.reduce((sum, item) => sum + getItemPrice(item), 0);
  const totalCo2 = items.reduce((sum, item) => sum + getItemCo2(item), 0);
  const budgetRatio = prefs.budgetAmount > 0 ? totalSpend / prefs.budgetAmount : 0;
  const emissionsPerItem = items.length ? totalCo2 / items.length : 0;

  let budgetImpact = 0;
  if (budgetRatio <= 0.85) {
    budgetImpact = Math.round(130 - (budgetRatio / 0.85) * 35);
  } else if (budgetRatio <= 1) {
    budgetImpact = Math.round(95 - ((budgetRatio - 0.85) / 0.15) * 105);
  } else {
    budgetImpact = Math.round(-10 - Math.min(140, ((budgetRatio - 1) / 0.8) * 140));
  }

  let emissionsImpact = 0;
  if (emissionsPerItem <= 0.9) {
    emissionsImpact = Math.round(125 - (emissionsPerItem / 0.9) * 30);
  } else if (emissionsPerItem <= 1.8) {
    emissionsImpact = Math.round(95 - ((emissionsPerItem - 0.9) / 0.9) * 115);
  } else {
    emissionsImpact = Math.round(-20 - Math.min(130, ((emissionsPerItem - 1.8) / 2.2) * 130));
  }

  return {
    budgetImpact,
    emissionsImpact,
    budgetRatio,
    emissionsPerItem,
    period: prefs.budgetPeriod
  };
}

function renderHomeEcosystemSummary() {
  const heroScoreEl = document.getElementById('homeEcosystemScore');
  const heroWeeklyRankEl = document.getElementById('heroWeeklyRank');
  const homeHealthyPurchasesEl = document.getElementById('homeHealthyPurchases');
  const homeRatingLabelEl = document.getElementById('homeRatingLabel');
  const homeStatusLowEl = document.getElementById('homeStatusLow');
  const homeStatusMidEl = document.getElementById('homeStatusMid');
  const homeStatusHighEl = document.getElementById('homeStatusHigh');
  const homeHealthScoreEl = document.getElementById('homeHealthScore');
  const homeHealthGaugeArcEl = document.getElementById('homeHealthGaugeArc');
  const homeHealthGaugeTickEl = document.getElementById('homeHealthGaugeTick');
  const homeListStatsEl = document.getElementById('homeListStats');
  const homeListSummaryEl = document.getElementById('homeListSummary');
  if (!heroScoreEl || !heroWeeklyRankEl || !homeHealthyPurchasesEl) return;

  const scored = getScoredBoughtItems();
  const ecosystemScore = calculateEcosystemScore(scored);
  const healthyCount = scored.filter((item) => item.healthScore >= 75).length;
  const veryHealthyCount = scored.filter((item) => item.healthScore >= 88).length;
  const weeklyPoints = getWeeklyScoreGain(scored);
  const totalPoints = scored.reduce((sum, item) => sum + item.points, 0);
  const avgHealth = scored.length
    ? Math.round(scored.reduce((sum, item) => sum + item.healthScore, 0) / scored.length)
    : 0;
  const weeklyBoard = buildWeeklyLeaderboard(weeklyPoints);
  const weeklyRank = weeklyBoard.findIndex((entry) => entry.user === 'Liam Nelson') + 1;
  const composition = getListCompositionStats(scored);

  heroScoreEl.textContent = String(ecosystemScore);
  heroWeeklyRankEl.textContent = `#${weeklyRank || weeklyBoard.length}`;
  homeHealthyPurchasesEl.textContent = `${healthyCount} healthy buys`;

  if (homeHealthScoreEl) homeHealthScoreEl.textContent = String(avgHealth);
  if (homeHealthGaugeArcEl && homeHealthGaugeTickEl) {
    const pct = clamp(avgHealth, 0, 100) / 100;
    const deg = Math.round(pct * 180);
    const gaugeFill = avgHealth >= 75 ? '#73f25d' : avgHealth >= 55 ? '#f5b757' : '#ff615c';
    const gaugeBase = avgHealth >= 75 ? '#24563a' : avgHealth >= 55 ? '#6b5226' : '#5c2b2a';
    homeHealthGaugeArcEl.style.background = `conic-gradient(from 180deg, ${gaugeFill} 0deg ${deg}deg, ${gaugeBase} ${deg}deg 180deg, transparent 180deg 360deg)`;
    homeHealthGaugeTickEl.style.left = `${10 + pct * 80}%`;
    homeHealthGaugeTickEl.style.top = '2px';
    homeHealthGaugeTickEl.style.background = '#f0f2f4';
  }

  if (homeStatusLowEl && homeStatusMidEl && homeStatusHighEl && homeRatingLabelEl) {
    const progressTarget = 2500;
    const progressPct = clamp((totalPoints / progressTarget) * 100, 0, 100);
    const low = Math.min(progressPct, 34);
    const mid = Math.min(Math.max(progressPct - 34, 0), 33);
    const high = Math.min(Math.max(progressPct - 67, 0), 33);

    homeStatusLowEl.style.width = `${low}%`;
    homeStatusMidEl.style.width = `${mid}%`;
    homeStatusHighEl.style.width = `${high}%`;
    homeStatusLowEl.style.background = 'var(--red)';
    homeStatusMidEl.style.background = 'var(--amber)';
    homeStatusHighEl.style.background = 'var(--green)';
    homeRatingLabelEl.textContent = `Rating Status: ${Math.round(progressPct)}% all-time progress`;
  }

  if (homeListSummaryEl) {
    homeListSummaryEl.textContent = scored.length
      ? `(${scored.length} bought items, ${veryHealthyCount} very healthy)`
      : '(add bought items to build list stats)';
  }
  if (homeListStatsEl) {
    homeListStatsEl.innerHTML = renderListCompositionRows(composition);
  }
}

function getListCompositionStats(scoredItems) {
  const buckets = {
    Produce: { count: 0, color: 'var(--green)' },
    Protein: { count: 0, color: '#78a5ff' },
    Dairy: { count: 0, color: '#ffd367' },
    Pantry: { count: 0, color: 'var(--amber)' },
    Snacks: { count: 0, color: 'var(--red)' }
  };

  for (const item of scoredItems) {
    const text = `${(item.name || '').toLowerCase()} ${(item.brand || '').toLowerCase()}`;
    if (/apple|banana|berry|lettuce|spinach|broccoli|carrot|fruit|vegetable|tomato|cucumber/.test(text)) {
      buckets.Produce.count += 1;
    } else if (/chicken|beef|turkey|fish|tuna|salmon|egg|tofu|lentil|bean|protein/.test(text)) {
      buckets.Protein.count += 1;
    } else if (/milk|cheese|yogurt|butter|cream/.test(text)) {
      buckets.Dairy.count += 1;
    } else if (/chip|cookie|candy|soda|cola|snack|chocolate|ice cream/.test(text)) {
      buckets.Snacks.count += 1;
    } else {
      buckets.Pantry.count += 1;
    }
  }

  const total = Math.max(1, scoredItems.length);
  return Object.entries(buckets).map(([name, cfg]) => ({
    name,
    pct: Math.round((cfg.count / total) * 100),
    color: cfg.color,
    count: cfg.count
  }));
}

function renderListCompositionRows(compositionRows) {
  if (!compositionRows.some((row) => row.count > 0)) {
    return '<p class="shopping-empty">No list data yet. Add bought items to see composition.</p>';
  }

  return compositionRows
    .sort((a, b) => b.count - a.count)
    .map((row) => `<div class="list-row">
      <span>${row.name}</span>
      <div class="bar"><span style="width:${row.pct}%;background:${row.color}"></span></div>
    </div>`)
    .join('');
}

function renderScoreInfoContent() {
  const container = document.getElementById('scoreInfoContent');
  if (!container) return;

  const scored = getScoredBoughtItems();
  const totalPoints = scored.reduce((sum, item) => sum + item.points, 0);
  const weeklyPoints = getWeeklyScoreGain(scored);
  const healthyCount = scored.filter((item) => item.healthScore >= 75).length;
  const veryHealthyCount = scored.filter((item) => item.healthScore >= 88).length;
  const lowHealthCount = scored.filter((item) => item.healthScore < 55).length;
  const avgHealth = scored.length
    ? Math.round(scored.reduce((sum, item) => sum + item.healthScore, 0) / scored.length)
    : 0;
  const perf = getPerformanceFactors();
  const finalScore = calculateEcosystemScore(scored);

  container.innerHTML = `
    <p class="settings-note">Your score updates automatically based on purchases and health quality.</p>
    <div class="score-formula">Base 900 + (Total Points × 3.4) + (Weekly Points × 2.5) + (Healthy Buys × 26) + (Very Healthy Buys × 20) + ((Avg Health - 50) × 7) - (Low-Health Buys × 18) + Budget Impact + Emissions Impact</div>
    <div class="score-breakdown-row"><span>Total Points</span><b>${totalPoints}</b></div>
    <div class="score-breakdown-row"><span>Weekly Points</span><b>${weeklyPoints}</b></div>
    <div class="score-breakdown-row"><span>Healthy Buys</span><b>${healthyCount}</b></div>
    <div class="score-breakdown-row"><span>Very Healthy Buys</span><b>${veryHealthyCount}</b></div>
    <div class="score-breakdown-row"><span>Average Health</span><b>${avgHealth}</b></div>
    <div class="score-breakdown-row"><span>Low-Health Buys</span><b>${lowHealthCount}</b></div>
    <div class="score-breakdown-row"><span>Budget Impact (${perf.period})</span><b>${perf.budgetImpact > 0 ? '+' : ''}${perf.budgetImpact}</b></div>
    <div class="score-breakdown-row"><span>Emissions Impact (${perf.emissionsPerItem.toFixed(2)}kg/item)</span><b>${perf.emissionsImpact > 0 ? '+' : ''}${perf.emissionsImpact}</b></div>
    <div class="score-breakdown-row total"><span>Current Ecosystems Score</span><b>${finalScore}</b></div>
  `;
}

function renderRecentContributionModal() {
  const container = document.getElementById('recentContributionList');
  if (!container) return;

  const recent = [...getScoredBoughtItems()]
    .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))
    .slice(0, 8);

  if (!recent.length) {
    container.innerHTML = '<p class="shopping-empty">No purchased items yet. Add bought items to start building your score.</p>';
    return;
  }

  container.innerHTML = recent.map((item) => `<div class="score-breakdown-row">
    <span>${esc(item.name)} <small>${formatSavedDate(item.savedAt)}</small></span>
    <b>+${item.points}</b>
  </div>`).join('');
}

function formatSavedDate(savedAt) {
  if (!savedAt) return '';
  const date = new Date(savedAt);
  if (Number.isNaN(date.getTime())) return '';
  return `(${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })})`;
}

function openScoreInfoModal() {
  const modal = document.getElementById('scoreInfoModal');
  if (!modal) return;
  closeAllModals();
  renderScoreInfoContent();
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}

function closeScoreInfoModal() {
  const modal = document.getElementById('scoreInfoModal');
  if (!modal) return;
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
  if (!isAnyModalOpen()) document.body.style.overflow = '';
}

function openRecentContributionModal() {
  const modal = document.getElementById('recentContributionModal');
  if (!modal) return;
  closeAllModals();
  renderRecentContributionModal();
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}

function closeRecentContributionModal() {
  const modal = document.getElementById('recentContributionModal');
  if (!modal) return;
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
  if (!isAnyModalOpen()) document.body.style.overflow = '';
}

function closeAllModals() {
  closeBudgetSettingsModal();
  closeLocationSettingsModal();
  closeScoreInfoModal();
  closeRecentContributionModal();
}

function getMetricPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.prefs) || '{}');
    return {
      ...DEFAULT_METRIC_PREFS,
      ...raw,
      budgetAmount: Number(raw.budgetAmount) > 0 ? Number(raw.budgetAmount) : DEFAULT_METRIC_PREFS.budgetAmount,
      budgetPeriod: raw.budgetPeriod === 'month' ? 'month' : 'week'
    };
  } catch {
    return { ...DEFAULT_METRIC_PREFS };
  }
}

function saveMetricPrefs(nextPrefs) {
  localStorage.setItem(STORAGE_KEYS.prefs, JSON.stringify(nextPrefs));
}

function initMetricControls() {
  const prefs = getMetricPrefs();
  const budgetModal = document.getElementById('budgetSettingsModal');
  const locationModal = document.getElementById('locationSettingsModal');
  const budgetAmountInput = document.getElementById('budgetAmountInput');
  const budgetPeriodSelect = document.getElementById('budgetPeriodSelect');
  const cityInput = document.getElementById('cityInput');
  const stateInput = document.getElementById('stateInput');
  const citySuggestions = document.getElementById('citySuggestions');

  if (budgetAmountInput) {
    budgetAmountInput.value = String(Math.round(prefs.budgetAmount));
    budgetAmountInput.addEventListener('input', () => {
      const freshPrefs = getMetricPrefs();
      const parsed = Number(budgetAmountInput.value);
      const next = {
        ...freshPrefs,
        budgetAmount: parsed > 0 ? parsed : DEFAULT_METRIC_PREFS.budgetAmount
      };
      saveMetricPrefs(next);
      updateDashboardMetrics();
    });
    budgetAmountInput.addEventListener('blur', () => {
      const freshPrefs = getMetricPrefs();
      budgetAmountInput.value = String(Math.round(freshPrefs.budgetAmount));
    });
  }

  if (budgetPeriodSelect) {
    budgetPeriodSelect.value = prefs.budgetPeriod;
    budgetPeriodSelect.addEventListener('change', () => {
      const freshPrefs = getMetricPrefs();
      const next = {
        ...freshPrefs,
        budgetPeriod: budgetPeriodSelect.value === 'month' ? 'month' : 'week'
      };
      saveMetricPrefs(next);
      updateDashboardMetrics();
    });
  }

  if (cityInput) {
    cityInput.value = prefs.city || '';
    const inferredState = inferStateFromCity(prefs.city) || prefs.state || '';
    if (stateInput) stateInput.value = inferredState;
    populateCitySuggestions(citySuggestions, prefs.city);
    cityInput.addEventListener('input', () => {
      const freshPrefs = getMetricPrefs();
      const city = cityInput.value.trim();
      const inferred = inferStateFromCity(city);
      const next = {
        ...freshPrefs,
        city,
        state: inferred || ''
      };
      saveMetricPrefs(next);
      if (stateInput) stateInput.value = next.state;
      populateCitySuggestions(citySuggestions, city);
      updateDashboardMetrics();
    });
  }

  if (stateInput && !stateInput.value) stateInput.value = prefs.state || '';

  if (budgetModal || locationModal) {
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      closeAllModals();
    });
  }
}

function populateCitySuggestions(target, query = '') {
  if (!target) return;
  const pool = Object.values(CITY_OPTIONS_BY_STATE).flat();
  const q = query.trim().toLowerCase();
  const matches = pool.filter((city) => !q || city.toLowerCase().includes(q)).slice(0, 20);
  target.innerHTML = matches.map((city) => `<option value="${city}"></option>`).join('');
}

function inferStateFromCity(city) {
  const normalized = (city || '').trim().toLowerCase();
  if (!normalized) return '';

  let startsWithMatch = '';
  for (const [state, cities] of Object.entries(CITY_OPTIONS_BY_STATE)) {
    for (const knownCity of cities) {
      const lc = knownCity.toLowerCase();
      if (lc === normalized) return state;
      if (!startsWithMatch && lc.startsWith(normalized)) startsWithMatch = state;
    }
  }
  return startsWithMatch;
}

function openBudgetSettingsModal() {
  const modal = document.getElementById('budgetSettingsModal');
  if (!modal) return;
  closeLocationSettingsModal();
  closeScoreInfoModal();
  closeRecentContributionModal();
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';

  const prefs = getMetricPrefs();
  const budgetAmountInput = document.getElementById('budgetAmountInput');
  const budgetPeriodSelect = document.getElementById('budgetPeriodSelect');

  if (budgetAmountInput) budgetAmountInput.value = String(Math.round(prefs.budgetAmount));
  if (budgetPeriodSelect) budgetPeriodSelect.value = prefs.budgetPeriod;

  if (budgetAmountInput) budgetAmountInput.focus();
}

function closeBudgetSettingsModal() {
  const modal = document.getElementById('budgetSettingsModal');
  if (!modal) return;
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
  if (!isAnyModalOpen()) document.body.style.overflow = '';
}

function openLocationSettingsModal() {
  const modal = document.getElementById('locationSettingsModal');
  if (!modal) return;
  closeBudgetSettingsModal();
  closeScoreInfoModal();
  closeRecentContributionModal();
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';

  const prefs = getMetricPrefs();
  const cityInput = document.getElementById('cityInput');
  const stateInput = document.getElementById('stateInput');
  const citySuggestions = document.getElementById('citySuggestions');

  if (cityInput) cityInput.value = prefs.city || '';
  if (stateInput) stateInput.value = inferStateFromCity(prefs.city) || prefs.state || '';
  populateCitySuggestions(citySuggestions, prefs.city);

  if (cityInput) cityInput.focus();
}

function closeLocationSettingsModal() {
  const modal = document.getElementById('locationSettingsModal');
  if (!modal) return;
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
  if (!isAnyModalOpen()) document.body.style.overflow = '';
}

function isAnyModalOpen() {
  const budgetModal = document.getElementById('budgetSettingsModal');
  const locationModal = document.getElementById('locationSettingsModal');
  const scoreInfoModal = document.getElementById('scoreInfoModal');
  const recentContributionModal = document.getElementById('recentContributionModal');
  return Boolean(
    (budgetModal && budgetModal.classList.contains('open')) ||
    (locationModal && locationModal.classList.contains('open')) ||
    (scoreInfoModal && scoreInfoModal.classList.contains('open')) ||
    (recentContributionModal && recentContributionModal.classList.contains('open'))
  );
}

function updateDashboardMetrics() {
  const emissionsEl = document.getElementById('emissionsValue');
  const emissionsSubEl = document.getElementById('emissionsSub');
  const budgetEl = document.getElementById('budgetValue');
  const budgetSubEl = document.getElementById('budgetSub');
  const dollarEl = document.getElementById('dollarValue');
  const dollarSubEl = document.getElementById('dollarSub');
  if (!emissionsEl || !budgetEl || !dollarEl || !emissionsSubEl || !budgetSubEl || !dollarSubEl) return;

  const prefs = getMetricPrefs();
  const items = getTrackedItemsByPeriod(prefs.budgetPeriod);
  const periodLabel = prefs.budgetPeriod === 'month' ? 'month' : 'week';
  const totalCo2 = items.reduce((sum, item) => sum + getItemCo2(item), 0);
  const totalSpend = items.reduce((sum, item) => sum + getItemPrice(item), 0);
  const localShare = calcLocalShare(prefs, items);
  const localDollars = totalSpend * localShare;

  const emissionsPerItem = items.length ? totalCo2 / items.length : 0;
  const budgetRatio = prefs.budgetAmount > 0 ? totalSpend / prefs.budgetAmount : 0;

  emissionsSubEl.textContent = `(estimated this ${periodLabel})`;
  budgetSubEl.textContent = `(this ${periodLabel})`;
  dollarSubEl.textContent = `(stays local this ${periodLabel})`;

  emissionsEl.textContent = `${totalCo2.toFixed(2)}kg`;
  budgetEl.textContent = `$${totalSpend.toFixed(2)} / $${prefs.budgetAmount.toFixed(2)}`;
  dollarEl.textContent = `$${localDollars.toFixed(2)}`;

  const emissionsStatus = emissionsPerItem <= 0.8 ? 'good' : emissionsPerItem <= 1.8 ? 'moderate' : 'bad';
  const emissionsDepth = clamp01(emissionsPerItem <= 0.8 ? emissionsPerItem / 0.8 : emissionsPerItem <= 1.8 ? (emissionsPerItem - 0.8) / 1 : (emissionsPerItem - 1.8) / 2);
  applyMetricTone(emissionsEl, emissionsStatus, emissionsDepth);

  const budgetStatus = budgetRatio <= 0.85 ? 'good' : budgetRatio <= 1 ? 'moderate' : 'bad';
  const budgetDepth = clamp01(budgetRatio <= 0.85 ? budgetRatio / 0.85 : budgetRatio <= 1 ? (budgetRatio - 0.85) / 0.15 : (budgetRatio - 1) / 0.8);
  applyMetricTone(budgetEl, budgetStatus, budgetDepth);

  const dollarStatus = localShare >= 0.55 ? 'good' : localShare >= 0.35 ? 'moderate' : 'bad';
  const dollarDepth = clamp01(localShare >= 0.55 ? (1 - localShare) / 0.45 : localShare >= 0.35 ? (0.55 - localShare) / 0.2 : (0.35 - localShare) / 0.35);
  applyMetricTone(dollarEl, dollarStatus, dollarDepth);

  renderHomeEcosystemSummary();
}

function getTrackedItemsByPeriod(period) {
  const days = period === 'month' ? 30 : 7;
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const bought = getStoredList(STORAGE_KEYS.bought);
  const want = getStoredList(STORAGE_KEYS.want);
  const merged = [...bought, ...want];

  return merged.filter((item) => !item.savedAt || item.savedAt >= cutoff);
}

function estimateCurrentProductMeta(product) {
  const name = `${(product.product_name || '').toLowerCase()} ${(product.categories || '').toLowerCase()}`;
  const quantityKg = parseQuantityToKg(product.quantity);
  let co2PerKg = 2.4;
  let pricePerKg = 8;
  let localAffinity = 0.28;

  if (/beef|lamb|mutton/.test(name)) {
    co2PerKg = 27;
    pricePerKg = 22;
  } else if (/pork|ham|bacon/.test(name)) {
    co2PerKg = 12;
    pricePerKg = 14;
  } else if (/cheese|butter|cream/.test(name)) {
    co2PerKg = 8;
    pricePerKg = 16;
  } else if (/chicken|turkey|fish|tuna|salmon|egg/.test(name)) {
    co2PerKg = 6;
    pricePerKg = 13;
  } else if (/milk|yogurt/.test(name)) {
    co2PerKg = 3.2;
    pricePerKg = 7;
  } else if (/fruit|apple|banana|berries|vegetable|broccoli|lettuce|spinach|bean|lentil|oat/.test(name)) {
    co2PerKg = 1.1;
    pricePerKg = 6;
  }

  const ecoGrade = (product.ecoscore_grade || '').toLowerCase();
  const ecoFactor = ecoGrade === 'a' ? 0.74 : ecoGrade === 'b' ? 0.82 : ecoGrade === 'c' ? 0.95 : ecoGrade === 'd' ? 1.14 : ecoGrade === 'e' ? 1.32 : 1;
  const novaFactor = product.nova_group === 1 ? 0.9 : product.nova_group === 4 ? 1.14 : 1;
  const co2Kg = clamp(getRounded(quantityKg * co2PerKg * ecoFactor * novaFactor, 2), 0.12, 40);

  if (/local|farm|regional/.test(name)) localAffinity += 0.26;
  if (ecoGrade === 'a' || ecoGrade === 'b') localAffinity += 0.08;
  if (product.nova_group === 1) localAffinity += 0.07;
  localAffinity = clamp(localAffinity, 0.2, 0.85);

  const price = clamp(getRounded(quantityKg * pricePerKg, 2), 1.25, 55);
  return { co2Kg, price, localAffinity };
}

function parseQuantityToKg(quantityText) {
  if (!quantityText) return 0.65;
  const raw = quantityText.toLowerCase().replace(',', '.').trim();
  const packMatch = raw.match(/(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)(kg|g|l|ml)/);
  if (packMatch) {
    const packs = Number(packMatch[1]);
    const unitAmount = Number(packMatch[2]);
    const unit = packMatch[3];
    return parseUnitToKg(packs * unitAmount, unit);
  }

  const singleMatch = raw.match(/(\d+(?:\.\d+)?)(kg|g|l|ml|oz|lb)/);
  if (!singleMatch) return 0.65;
  return parseUnitToKg(Number(singleMatch[1]), singleMatch[2]);
}

function parseUnitToKg(amount, unit) {
  if (unit === 'kg' || unit === 'l') return amount;
  if (unit === 'g' || unit === 'ml') return amount / 1000;
  if (unit === 'oz') return amount * 0.0283495;
  if (unit === 'lb') return amount * 0.453592;
  return 0.65;
}

function getItemCo2(item) {
  if (Number(item.co2Kg) > 0) return Number(item.co2Kg);
  const fallback = estimateLegacyItem(item);
  return fallback.co2Kg;
}

function getItemPrice(item) {
  if (Number(item.price) > 0) return Number(item.price);
  const fallback = estimateLegacyItem(item);
  return fallback.price;
}

function getItemLocalAffinity(item) {
  if (Number(item.localAffinity) > 0) return clamp01(Number(item.localAffinity));
  const fallback = estimateLegacyItem(item);
  return fallback.localAffinity;
}

function estimateLegacyItem(item) {
  const syntheticProduct = {
    product_name: item.name || '',
    categories: item.brand || '',
    quantity: '',
    ecoscore_grade: (item.score || '').toLowerCase(),
    nova_group: 3
  };
  return estimateCurrentProductMeta(syntheticProduct);
}

function calcLocalShare(prefs, items) {
  let share = 0.2;
  if (prefs.state) share += 0.12;
  if (prefs.city) share += 0.1;

  const avgAffinity = items.length
    ? items.reduce((sum, item) => sum + getItemLocalAffinity(item), 0) / items.length
    : 0.35;

  share += avgAffinity * 0.38;
  return clamp(share, 0.15, 0.9);
}

function applyMetricTone(el, status, depth) {
  const palettes = {
    good: ['#a8f5af', '#69da74', '#34b74b'],
    moderate: ['#ffd8a8', '#ffb86f', '#ee8f33'],
    bad: ['#ffb8b2', '#ff877f', '#e3534c']
  };
  const tones = palettes[status] || palettes.good;
  const idx = Math.max(0, Math.min(2, Math.floor(clamp01(depth) * 3)));
  const color = tones[idx];
  el.style.color = color;
  el.style.textShadow = `0 0 16px ${hexToRgba(color, 0.12)}`;
}

function hexToRgba(hex, alpha) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function clamp01(value) {
  return clamp(value, 0, 1);
}

function getRounded(value, digits) {
  const precision = 10 ** digits;
  return Math.round(value * precision) / precision;
}

function showToast(message, tone = 'success') {
  const existing = document.getElementById('appToast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.id = 'appToast';
  toast.className = `app-toast app-toast-${tone}`;
  toast.textContent = message;
  document.body.appendChild(toast);

  requestAnimationFrame(() => {
    toast.classList.add('show');
  });

  setTimeout(() => {
    toast.classList.remove('show');
    toast.addEventListener('transitionend', () => {
      toast.remove();
    }, { once: true });
  }, 2200);
}

// ─── Helpers ────────────────────────────────────────────────
function esc(s) {
  if (!s) return '';
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

initMetricControls();
loadLocalProductNameIndex();
ensureLocalProductNameIndex();
renderProfilePage();
updateDashboardMetrics();
