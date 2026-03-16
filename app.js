// ============================================================
//  app.js — Shopping Decision Assistant Core Logic
// ============================================================
import { detectPlatform, analyzeProduct, demoAnalyze, extractProductSlug } from './ai.js';

// ── State ─────────────────────────────────────────────────────
let currentData = null;
let apiKey = localStorage.getItem('sda_api_key') || '';
let provider = localStorage.getItem('sda_provider') || 'groq';

// ── DOM References ────────────────────────────────────────────
const $ = id => document.getElementById(id);

const heroSection = $('hero');
const loadingSection = $('loading');
const resultsSection = $('results');
const searchInput = $('searchInput');
const analyzeBtn = $('analyzeBtn');
const platformBadge = $('platformBadge');
const loadingStep = $('loadingStep');
const loadingFill = $('loadingFill');
const modalOverlay = $('apiKeyModal');
const apiKeyInput = $('apiKeyInput');
const keyDot = $('keyDot');
const toast = $('toast');
const toastMsg = $('toastMsg');

// ── Init ──────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  updateKeyStatus();
  bindEvents();
});

function updateKeyStatus() {
  if (apiKey) {
    keyDot.classList.add('active');
  } else {
    keyDot.classList.remove('active');
  }
}

// ── Event Binding ─────────────────────────────────────────────
function bindEvents() {
  // Search input — detect platform on paste/type
  searchInput.addEventListener('input', onSearchInput);
  searchInput.addEventListener('paste', () => setTimeout(onSearchInput, 50));

  // Analyze button
  analyzeBtn.addEventListener('click', onAnalyze);
  searchInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') onAnalyze();
  });

  // Hint links
  document.querySelectorAll('.hint-link').forEach(el => {
    el.addEventListener('click', () => {
      searchInput.value = el.dataset.url;
      onSearchInput();
      searchInput.focus();
    });
  });

  // API Key modal
  $('openApiKeyBtn').addEventListener('click', () => openModal());
  $('cancelKeyBtn').addEventListener('click', closeModal);
  $('saveKeyBtn').addEventListener('click', saveApiKey);
  $('toggleKeyVisibility').addEventListener('click', toggleKeyVisibility);
  modalOverlay.addEventListener('click', e => { if (e.target === modalOverlay) closeModal(); });

  // Back / New analysis
  $('backBtn').addEventListener('click', goHome);
  $('newAnalysisBtn')?.addEventListener('click', goHome);

  // Demo mode button on hero
  $('demoBtnHero')?.addEventListener('click', () => runDemo(null));

  // Toast close
  $('toastClose').addEventListener('click', hideToast);
}

// ── Search Input Handler ──────────────────────────────────────
function onSearchInput() {
  const url = searchInput.value.trim();
  const platform = detectPlatform(url);
  if (platform) {
    platformBadge.style.display = 'flex';
    platformBadge.textContent = `${platform.emoji} ${platform.name}`;
    platformBadge.style.borderColor = platform.color + '55';
    platformBadge.style.color = platform.color;
    analyzeBtn.disabled = false;
  } else {
    platformBadge.style.display = 'none';
    analyzeBtn.disabled = url.length > 0 && !isValidUrl(url);
  }
}

function isValidUrl(str) {
  try { new URL(str); return true; } catch { return false; }
}

// ── Analyze Handler ───────────────────────────────────────────
async function onAnalyze() {
  const url = searchInput.value.trim();
  if (!url) { showToast('กรุณาวาง URL สินค้าก่อนนะครับ 🔗'); return; }

  const platform = detectPlatform(url);
  if (!platform) { showToast('ไม่รู้จัก URL นี้ รองรับเฉพาะลิงก์จาก Shopee เท่านั้นค่ะ'); return; }

  if (!apiKey) { openModal(); return; }

  showLoading();

  try {
    const slug = extractProductSlug(url);
    const data = await analyzeProduct(url, platform, apiKey, provider, onProgress, slug);
    currentData = data;
    renderResults(data, platform, url);
    showResults();
  } catch (err) {
    console.error(err);
    showHero();
    if (err.isQuotaError) {
      const retryMsg = err.retryIn ? ` (ลองใหม่ใน ${err.retryIn} วิ)` : '';
      showQuotaToast(platform, retryMsg);
    } else if (err.message?.includes('401') || err.message?.includes('API_KEY') || err.message?.includes('GROQ_KEY_INVALID') || err.message?.includes('OPENAI_KEY_INVALID')) {
      showToast('API Key ไม่ถูกต้อง กรุณาตรวจสอบใหม่ 🔑');
    } else {
      showToast(`เกิดข้อผิดพลาด: ${err.message}`);
    }
  }
}

// ── Progress Handler ──────────────────────────────────────────
function onProgress(stepText, pct) {
  loadingStep.textContent = stepText;
  loadingFill.style.width = pct + '%';

  // Update step indicators
  const steps = document.querySelectorAll('.lstep');
  const index = Math.floor((pct / 100) * steps.length);
  steps.forEach((el, i) => {
    el.classList.remove('done', 'active');
    if (i < index) el.classList.add('done');
    else if (i === index) el.classList.add('active');
  });
}

// ── Section Visibility ────────────────────────────────────────
function showLoading() {
  heroSection.style.display = 'none';
  loadingSection.classList.add('active');
  resultsSection.classList.remove('active');
}
function showResults() {
  heroSection.style.display = 'none';
  loadingSection.classList.remove('active');
  resultsSection.classList.add('active');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  // Trigger animations
  setTimeout(animateSentimentBars, 300);
  setTimeout(animateTrustBars, 400);
  setTimeout(animateGauges, 200);
}
function showHero() {
  heroSection.style.display = '';
  loadingSection.classList.remove('active');
  resultsSection.classList.remove('active');
}
async function runDemo(platform) {
  const pl = platform || { id: 'shopee', name: 'Shopee', emoji: '🟠', color: '#EE4D2D' };
  showLoading();
  try {
    const data = await demoAnalyze(pl, onProgress);
    currentData = data;
    renderResults(data, pl);
    showResults();
  } catch (err) {
    showHero();
    showToast('Demo ไม่สำเร็จ: ' + err.message);
  }
}
function goHome() {
  showHero();
  searchInput.value = '';
  platformBadge.style.display = 'none';
  analyzeBtn.disabled = false;
}

// ── IMAGE HELPER ──────────────────────────────────────────────
// Images are only shown if the AI provides a direct URL that loads successfully.
// If no URL or load fails, the section is hidden.

// ── RENDER RESULTS ────────────────────────────────────────────
function renderResults(data, platform, originalUrl = null) {
  // ── Meta Header
  $('resMeta').innerHTML = `
    <span class="badge badge-platform">${platform.emoji} ${platform.name}</span>
    <span class="badge badge-demo">🤖 AI Review Analysis</span>
    <span class="badge" style="background:rgba(56,189,248,0.1);border:1px solid rgba(56,189,248,0.2);color:#38BDF8">
      ${data.reviewCount?.toLocaleString() ?? '—'} รีวิว
    </span>
  `;

  // ── Product Title — clickable link if we have the original URL
  const titleEl = $('resTitle');
  const productName = data.productName ?? 'สินค้า';
  if (originalUrl) {
    titleEl.innerHTML = `<a href="${originalUrl}" target="_blank" rel="noopener" style="color:inherit;text-decoration:underline;text-underline-offset:3px;">${productName} ↗</a>`;
  } else {
    titleEl.textContent = productName;
  }

  $('resSub').textContent = `${data.category ?? ''} · ราคาประมาณ ${data.priceRange ?? '—'}`;

  // ── Product Image — only show if AI provided a direct imageUrl that loads
  const productImageSection = document.querySelector('.product-image-section');
  const productImgEl = $('productImage');
  if (data.imageUrl) {
    productImgEl.src = data.imageUrl;
    productImgEl.onload = function () { productImageSection.style.display = ''; };
    productImgEl.onerror = function () { productImageSection.style.display = 'none'; };
    productImageSection.style.display = 'none'; // hidden until onload fires
  } else {
    productImageSection.style.display = 'none';
  }

  // ── Score Gauge
  renderScoreGauge(data.overallScore ?? 0);

  // ── Stars
  const stars = Math.round((data.overallScore / 10) * 5);
  $('resStars').textContent = '★'.repeat(stars) + '☆'.repeat(5 - stars);
  $('resScore').textContent = (data.overallScore ?? 0).toFixed(1);
  $('resReviews').textContent = `วิเคราะห์จาก ${data.reviewCount?.toLocaleString() ?? '—'} รีวิว`;

  // ── Good / Bad
  $('goodList').innerHTML = (data.goodPoints ?? []).map(p => `
    <li>
      <span class="gb-bullet">✓</span>
      <span>${p}</span>
    </li>
  `).join('');
  $('badList').innerHTML = (data.badPoints ?? []).map(p => `
    <li>
      <span class="gb-bullet">✗</span>
      <span>${p}</span>
    </li>
  `).join('');

  // ── Sentiment Sliders
  const sentMap = {
    durability: { label: 'ความทนทาน', icon: '🛡️' },
    delivery: { label: 'ความเร็วจัดส่ง', icon: '🚀' },
    valueForMoney: { label: 'ความคุ้มค่า', icon: '💰' },
    quality: { label: 'คุณภาพสินค้า', icon: '✨' },
    packaging: { label: 'บรรจุภัณฑ์', icon: '📦' },
    sellerService: { label: 'บริการผู้ขาย', icon: '🏪' },
  };
  const scores = data.sentimentScores ?? {};
  $('sentimentGrid').innerHTML = Object.entries(sentMap).map(([key, meta]) => {
    const val = scores[key] ?? 0;
    const tier = val >= 70 ? 'high' : val >= 40 ? 'medium' : 'low';
    return `
      <div class="sent-row">
        <div class="sent-label">
          <span class="sent-icon">${meta.icon}</span>
          ${meta.label}
        </div>
        <div class="sent-bar-track">
          <div class="sent-bar-fill ${tier}" data-val="${val}" style="width:0%"></div>
        </div>
        <div class="sent-score ${tier}">${val}%</div>
      </div>
    `;
  }).join('');

  // ── Top Issues
  const issues = data.topIssues ?? [];
  $('issuesList').innerHTML = issues.map((iss, i) => `
    <div class="issue-card ${iss.severity ?? 'medium'}">
      <div class="issue-rank">${['⚠️', '⚡', '💬'][i] ?? '•'}</div>
      <div class="issue-body">
        <div class="issue-title">${iss.issue ?? '—'}</div>
        <div class="issue-quote">"${iss.quote ?? ''}"</div>
      </div>
      <div class="issue-freq">
        <span class="issue-pct">${iss.frequency ?? 0}%</span>
        <span class="issue-freq-label">ของรีวิว</span>
      </div>
    </div>
  `).join('');

  // ── Review Images — only show if AI returned actual image URLs in reviewImageUrls[]
  const reviewSection = document.querySelector('.review-images-section');
  const reviewUrls = data.reviewImageUrls || [];
  if (reviewUrls.length > 0) {
    reviewSection.style.display = '';
    $('reviewImagesGrid').innerHTML = reviewUrls.map((url, i) => `
      <div class="review-img-wrap">
        <img class="review-img" src="${url}" alt="Review ${i + 1}" onerror="this.closest('.review-img-wrap').style.display='none'">
        <div class="review-img-label">ภาพรีวิว ${i + 1}</div>
      </div>
    `).join('');
  } else {
    reviewSection.style.display = 'none';
  }

  // ── Trust Score
  const trust = data.trustScore ?? { authentic: 70, suspicious: 20, spam: 10 };
  renderTrustGauge(trust.authentic ?? 70);
  $('trustBarsEl').innerHTML = `
    <div class="trust-bar-row">
      <span class="trust-bar-label">✅ ผู้ซื้อจริง</span>
      <div class="trust-bar-track"><div class="trust-bar-fill authentic" data-val="${trust.authentic}"></div></div>
      <span class="trust-bar-val" style="color:var(--accent-green)">${trust.authentic}%</span>
    </div>
    <div class="trust-bar-row">
      <span class="trust-bar-label">⚠️ น่าสงสัย</span>
      <div class="trust-bar-track"><div class="trust-bar-fill suspicious" data-val="${trust.suspicious}"></div></div>
      <span class="trust-bar-val" style="color:var(--accent-yellow)">${trust.suspicious}%</span>
    </div>
    <div class="trust-bar-row">
      <span class="trust-bar-label">🚫 สแปม/หน้าม้า</span>
      <div class="trust-bar-track"><div class="trust-bar-fill spam" data-val="${trust.spam}"></div></div>
      <span class="trust-bar-val" style="color:var(--accent-red)">${trust.spam}%</span>
    </div>
  `;

  // ── Verdict
  const v = data.verdict ?? {};
  $('verdictIdeal').textContent = `🎯 เหมาะสำหรับ: ${v.idealFor ?? '—'}`;
  $('verdictConfidence').textContent = `Confidence: ${v.confidence ?? '—'}`;
  $('verdictConfidence').className = `verdict-confidence ${v.confidence ?? 'Medium'}`;
  $('verdictBuyText').textContent = v.buyIf ?? '—';
  $('verdictSkipText').textContent = v.skipIf ?? '—';
  $('verdictSummary').textContent = v.summary ?? '';

  // ── Insights
  const insightTags = ['คุณภาพ', 'ผู้ขาย', 'การใช้งาน', 'เปรียบเทียบ', 'ราคา', 'บรรจุภัณฑ์'];
  $('insightsGrid').innerHTML = (data.insights ?? []).map((ins, i) => `
    <div class="insight-card">
      <span class="insight-tag">${insightTags[i] ?? 'ข้อมูล'}</span>
      <p class="insight-text">${ins}</p>
    </div>
  `).join('');

  // ── Alternatives / Comparison
  $('compareGrid').innerHTML = (data.alternatives ?? []).map((alt, i) => {
    const linkHtml = alt.searchUrl ? `<a href="${alt.searchUrl}" target="_blank" class="compare-name" style="color:var(--accent-primary); text-decoration: underline;">${alt.name} ↗</a>` : `<div class="compare-name">${alt.name}</div>`;
    return `
    <div class="compare-card">
      ${alt.imageUrl ? `<div class="compare-img-wrap"><img class="compare-img" src="${alt.imageUrl}" alt="${alt.name}" onerror="this.closest('.compare-img-wrap').style.display='none'"></div>` : ''}
      <div class="compare-body">
        <div class="compare-top">
          <div>
            ${linkHtml}
            <div class="compare-price">${alt.priceRange}</div>
          </div>
          <div class="compare-score-badge">${alt.score.toFixed(1)}</div>
        </div>
        <div class="compare-reason">${alt.reason}</div>
        <div class="compare-pros-cons">
          <div class="cpros">
            <div class="cpros-title">ข้อดี</div>
            <ul>${alt.pros.map(p => `<li>${p}</li>`).join('')}</ul>
          </div>
          <div class="ccons">
            <div class="ccons-title">ข้อพิจารณา</div>
            <ul>${alt.cons.map(c => `<li>${c}</li>`).join('')}</ul>
          </div>
        </div>
      </div>
    </div>
  `}).join('');
}

// ── Gauge Renderers ───────────────────────────────────────────
function renderScoreGauge(score) {
  const circumference = 2 * Math.PI * 54;
  const pct = score / 10;
  const offset = circumference * (1 - pct);
  const fillEl = $('gaugeFill');
  fillEl.setAttribute('stroke-dasharray', circumference);
  fillEl.setAttribute('stroke-dashoffset', circumference); // start hidden
  setTimeout(() => {
    fillEl.style.transition = 'stroke-dashoffset 1.5s cubic-bezier(0.16,1,0.3,1)';
    fillEl.setAttribute('stroke-dashoffset', offset);
  }, 200);
}

function renderTrustGauge(pct) {
  const circumference = 2 * Math.PI * 42;
  const offset = circumference * (1 - pct / 100);
  const fillEl = $('trustGaugeFill');
  fillEl.setAttribute('stroke-dasharray', circumference);
  fillEl.setAttribute('stroke-dashoffset', circumference);
  setTimeout(() => {
    fillEl.style.transition = 'stroke-dashoffset 1.5s cubic-bezier(0.16,1,0.3,1) 0.2s';
    fillEl.setAttribute('stroke-dashoffset', offset);
  }, 200);
  $('trustPct').textContent = pct + '%';
}

function animateGauges() {
  // Already triggered via renderScoreGauge / renderTrustGauge with setTimeout
}

function animateSentimentBars() {
  document.querySelectorAll('.sent-bar-fill').forEach(el => {
    const val = el.dataset.val ?? '0';
    el.style.width = val + '%';
  });
}

function animateTrustBars() {
  document.querySelectorAll('.trust-bar-fill').forEach(el => {
    const val = el.dataset.val ?? '0';
    el.style.width = val + '%';
  });
}

// ── API Key Modal ─────────────────────────────────────────────
function openModal() {
  apiKeyInput.value = apiKey || '';
  modalOverlay.classList.add('active');
  setTimeout(() => apiKeyInput.focus(), 200);
}
function closeModal() {
  modalOverlay.classList.remove('active');
}
function saveApiKey() {
  const val = apiKeyInput.value.trim();
  if (!val) { showToast('กรุณากรอก API Key ก่อนนะครับ'); return; }
  // Sync provider from modal toggle
  if (window.__selectedProvider) {
    provider = window.__selectedProvider;
    localStorage.setItem('sda_provider', provider);
  }
  apiKey = val;
  localStorage.setItem('sda_api_key', apiKey);
  updateKeyStatus();
  closeModal();
  const providerLabel = provider === 'groq' ? '⚡ Groq' : provider === 'openai' ? '🧠 OpenAI' : '🌟 Gemini';
  showToast(`บันทึก ${providerLabel} API Key เรียบร้อย ✅`, false);
}
function toggleKeyVisibility() {
  const isPass = apiKeyInput.type === 'password';
  apiKeyInput.type = isPass ? 'text' : 'password';
  $('toggleKeyVisibility').textContent = isPass ? '🙈' : '👁️';
}

// ── Toast ─────────────────────────────────────────────────────
let toastTimer;
function showToast(msg, isError = true) {
  // Remove any demo button from previous quota toast
  const old = toast.querySelector('.toast-demo-btn');
  if (old) old.remove();
  toastMsg.textContent = msg;
  toast.style.borderColor = isError ? 'rgba(255,87,87,0.3)' : 'rgba(34,211,160,0.3)';
  $('toastIcon').textContent = isError ? '❌' : '✅';
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 5000);
}
function showQuotaToast(platform, retryMsg) {
  const old = toast.querySelector('.toast-demo-btn');
  if (old) old.remove();
  toastMsg.textContent = `Quota หมด${retryMsg} — ลองใช้ Demo Mode ดูก่อน`;
  toast.style.borderColor = 'rgba(251,191,36,0.35)';
  $('toastIcon').textContent = '⚠️';
  // Inject demo button inside toast
  const btn = document.createElement('button');
  btn.className = 'toast-demo-btn';
  btn.textContent = 'ลองดู Demo';
  btn.style.cssText = 'margin-left:8px;padding:5px 12px;border-radius:999px;background:linear-gradient(135deg,#7C6FFF,#FF6B9D);color:#fff;font-size:0.75rem;font-weight:700;border:none;cursor:pointer;flex-shrink:0;';
  btn.onclick = () => { hideToast(); runDemo(platform); };
  toastMsg.after(btn);
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 10000);
}
function hideToast() {
  toast.classList.remove('show');
}
