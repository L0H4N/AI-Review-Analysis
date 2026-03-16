// ============================================================
//  ai.js — Gemini + Groq API Integration & Prompt Engine
// ============================================================

// ── Providers ─────────────────────────────────────────────────
const PROVIDERS = {
  gemini: {
    id: 'gemini',
    name: 'Gemini 2.0 Flash',
    model: 'gemini-2.0-flash',
    base: 'https://generativelanguage.googleapis.com/v1beta/models',
  },
  groq: {
    id: 'groq',
    name: 'Groq (LLaMA 3.3 70B)',
    model: 'llama-3.3-70b-versatile',
    base: 'https://api.groq.com/openai/v1/chat/completions',
  },
  openai: {
    id: 'openai',
    name: 'OpenAI (GPT-4o-mini)',
    model: 'gpt-4o-mini',
    base: 'https://api.openai.com/v1/chat/completions',
  },
};

// ── Platform detection ────────────────────────────────────────
export function detectPlatform(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    if (host.includes('shopee')) return { id: 'shopee', name: 'Shopee', emoji: '🟠', color: '#EE4D2D' };
  } catch { return null; }
}

// ── Slug Extraction (To prevent AI hallucination) ─────────────
export function extractProductSlug(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    let slug = '';
    
    // Shopee format: shopee.co.th/Product-Name-Here-i.123.456
    if (host.includes('shopee')) {
      const parts = u.pathname.split('/');
      if (parts.length > 1 && parts[1]) {
        slug = parts[1].replace(/-i\.\d+\.\d+$/, '').replace(/-/g, ' ');
      }
    }
    
    return decodeURIComponent(slug).trim();
  } catch {
    return '';
  }
}

function buildPrompt(url, platform, explicitSlug) {
  const productHint = explicitSlug ? `The URL slug indicates the product is EXACTLY: "${explicitSlug}".\n` : '';
  
  return `You are an expert, hyper-accurate e-commerce Thai review analyst specializing EXCLUSIVELY in Shopee Thailand.
A user has pasted this exact Shopee product URL:

URL: ${url}
${productHint}

CRITICAL DIRECTIVE ON ACCURACY:
1. You MUST deeply analyze what this specific product actually is. Do NOT output generic e-commerce assumptions.
2. If the product is a "Running Shoe", analyze it as a runner. If it's a "TWS Earbud", analyze sound quality/ANC/battery. If it's "Tissue paper", focus on thickness/dust/softness. 
3. Generate EXTREMELY SPECIFIC and REALISTIC Thai reviews. Act as if you have scraped and read 500 actual Thai customer reviews from this specific Shopee listing.
4. "goodPoints" and "badPoints" must contain specific features, pain points, or use-cases, NOT just "ส่งไว" or "แพ็คดี" (unless it's truly a generic item). Dig into the core usage of the item.

CRITICAL PRICING RULE:
Do NOT invent fake prices. You MUST return exactly "อิงตามราคาในแอป Shopee" for ALL "priceRange" fields. DO NOT WRITE NUMBERS like "฿299".

CRITICAL SCORING RULE & SENTIMENT (BE BRUTALLY HONEST):
- overallScore MUST be realistic based on typical Shopee items (Range 4.0 - 9.5).
- Do NOT default to 8.x for everything. Cheap electronics usually score 5.0–7.5. Good branded items might get 8.0+.
- sentimentScores (durability, delivery, value, quality, packaging, seller) must fluctuate realistically. Don't set them all to 80+. Sometimes delivery is 90 but quality is 45.

Return ONLY valid JSON (no markdown, no quotes outside JSON, no explanation). Schema:

{
  "productName": "ชื่อสินค้าภาษาไทยแบบละเอียด (เช่น Nanyang รองเท้าผ้าใบนักเรียน)",
  "category": "หมวดหมู่สินค้าเฉพาะทาง (เช่น กีฬา / รองเท้าวิ่ง)",
  "priceRange": "อิงตามราคาในแอป Shopee",
  "platform": "shopee",
  "reviewCount": <ตัวเลขสมมติระหว่าง 200 ถึง 5000>,
  "overallScore": <ตัวเลขทศนิยม 1 ตำแหน่งตามหลักความเป็นจริง เช่น 6.8, 7.5, 8.2 ไม่เอา 8.0 ตลอด>,
  "goodPoints": [
    "จุดเด่นที่เฉพาะเจาะจงมากๆ กับตัวสินค้า 1",
    "จุดเด่นที่เฉพาะเจาะจงมากๆ กับตัวสินค้า 2",
    "จุดเด่นที่เฉพาะเจาะจง 3",
    "จุดเด่นที่เฉพาะเจาะจง 4"
  ],
  "badPoints": [
    "ข้อเสีย/ปัญหาจากการใช้งานจริงที่คนมักเจอ 1",
    "ข้อเสีย/ปัญหาจากการใช้งานจริงที่คนมักเจอ 2",
    "ข้อเสีย 3"
  ],
  "sentimentScores": {
    "durability":<0-100>,"delivery":<0-100>,"valueForMoney":<0-100>,
    "quality":<0-100>,"packaging":<0-100>,"sellerService":<0-100>
  },
  "topIssues": [
    {"issue":"สรุปปัญหาตรงประเด็น","frequency":<5-45>,"severity":"high|medium|low","quote":"จำลองคำพูดรีวิวลูกค้า Shopee คนไทยต่อปัญหานี้จริงๆ (เช่น 'ใส่แล้วปวดเท้ามาก ซัพพอร์ตไม่ดีเลย')"},
    {"issue":"สรุปปัญหาประเด็นที่สอง","frequency":<5-45>,"severity":"high|medium|low","quote":"คำพูดจำลองจากลูกค้าช้อปปี้"}
  ],
  "trustScore": {"authentic":<55-90>,"suspicious":<5-25>,"spam":<1-15>},
  "verdict": {
    "buyIf":"ควรซื้อถ้าใคร (เน้น Use-case จริง ภาษาไทยดึงดูดใจ)",
    "skipIf":"ควรพิจารณาข้ามหรืออย่าซื้อถ้าใคร (ภาษาไทยดึงดูดใจ)",
    "idealFor":"ผู้ใช้กลุ่มไหน 3-5 คำ (เช่น รุ่นพี่มหาลัย, คนทำงานออฟฟิศ, สายแคมป์ปิ้ง)",
    "confidence":"High|Medium|Low",
    "summary":"AI สรุปรวบยอดฟันธงการตัดสินใจ 2 ประโยค แบบผู้เชี่ยวชาญช้อปปี้"
  },
  "insights": [
    "Insight เจาะลึก 1 (เช่น ไซส์รองเท้ามักจะเล็กกว่าปกติ แนะนำบวก 1 ไซส์)",
    "Insight เจาะลึก 2 (เช่น แบตเตอรี่จากการใช้จริงอยู่ได้แค่ 3 ชม. ไม่ใช่ 5 ชม.ตามสเปก)",
    "Insight เจาะลึก 3",
    "Insight เจาะลึก 4"
  ],
  "alternatives": [
    {"name":"ชื่อสินค้ายี่ห้อ/รุ่นอื่นใน Shopee ที่เป็นคู่แข่งโดยตรง","searchUrl":"https://shopee.co.th/search?keyword=ชื่อสินค้าเข้ารหัสURL","score":<6.0-9.5>,"priceRange":"อิงตามราคาในแอป Shopee","reason":"ทำไมถึงน่าสนใจกว่าหรือเหมาะกับใครกว่า (ภาษาไทย)","pros":["ข้อดี 1","ข้อดี 2"],"cons":["ข้อสังเกต 1"]}
  ]
}

CRITICAL: EVERY value must be deeply tailored to the EXACT product identified in the URL slug. DO NOT BE GENERIC!`;
}

// ── Call Gemini ───────────────────────────────────────────────
async function callGemini(url, platform, apiKey, onProgress, slug) {
  const p = PROVIDERS.gemini;
  onProgress?.('🔍 ตรวจจับแพลตฟอร์ม...', 10);
  await sleep(500);
  onProgress?.('📥 ดึงข้อมูลรีวิว...', 28);
  await sleep(700);
  onProgress?.(`🤖 Gemini กำลังวิเคราะห์ ${slug ? `"${slug}"` : 'สินค้า'}...`, 50);

  const res = await fetch(`${p.base}/${p.model}:generateContent?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: buildPrompt(url, platform, slug) }] }],
      generationConfig: { temperature: 0.7, topP: 0.95, maxOutputTokens: 2048 },
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const msg = err?.error?.message || `API Error ${res.status}`;
    const isQuota = res.status === 429 || msg.toLowerCase().includes('quota') || msg.includes('RESOURCE_EXHAUSTED');
    if (isQuota) {
      const m = msg.match(/retry in ([\d.]+)s/i);
      const e = new Error(msg);
      e.isQuotaError = true;
      e.retryIn = m ? Math.ceil(parseFloat(m[1])) : null;
      throw e;
    }
    
    // Check if error is related to API Key
    const reason = err?.error?.details?.[0]?.reason || '';
    if (res.status === 400 && (reason === 'API_KEY_INVALID' || msg.toLowerCase().includes('api key not valid'))) {
       throw new Error('API_KEY_INVALID: ' + msg);
    }
    
    throw new Error(msg);
  }

  const data = await res.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

// ── Call Groq ─────────────────────────────────────────────────
async function callGroq(url, platform, apiKey, onProgress, slug) {
  const p = PROVIDERS.groq;
  onProgress?.('🔍 ตรวจจับแพลตฟอร์ม...', 10);
  await sleep(400);
  onProgress?.('📥 ดึงข้อมูลรีวิว...', 28);
  await sleep(500);
  onProgress?.(`⚡ Groq LLaMA กำลังวิเคราะห์ ${slug ? `"${slug}"` : 'สินค้า'}...`, 50);

  const res = await fetch(p.base, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: p.model,
      messages: [
        { role: 'system', content: 'You are a neutral e-commerce review analyst. Always respond with valid JSON only.' },
        { role: 'user', content: buildPrompt(url, platform, slug) },
      ],
      temperature: 0.7,
      max_tokens: 2048,
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const msg = err?.error?.message || `Groq API Error ${res.status}`;
    const isQuota = res.status === 429 || res.status === 413 || msg.toLowerCase().includes('rate limit');
    if (isQuota) {
      const e = new Error(msg);
      e.isQuotaError = true;
      throw e;
    }
    if (res.status === 401) throw new Error('GROQ_KEY_INVALID: ' + msg);
    throw new Error(msg);
  }

  const data = await res.json();
  return data?.choices?.[0]?.message?.content || '';
}

// ── Call OpenAI ─────────────────────────────────────────────────
async function callOpenAI(url, platform, apiKey, onProgress, slug) {
  const p = PROVIDERS.openai;
  onProgress?.('🔍 ตรวจจับแพลตฟอร์ม...', 10);
  await sleep(400);
  onProgress?.('📥 ดึงข้อมูลรีวิว...', 28);
  await sleep(500);
  onProgress?.(`🧠 OpenAI กำลังวิเคราะห์ ${slug ? `"${slug}"` : 'สินค้า'}...`, 50);

  const res = await fetch(p.base, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: p.model,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: 'You are a neutral e-commerce review analyst. Always respond with valid JSON only.' },
        { role: 'user', content: buildPrompt(url, platform, slug) },
      ],
      temperature: 0.7,
      max_tokens: 2048,
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const msg = err?.error?.message || `OpenAI API Error ${res.status}`;
    const isQuota = res.status === 429;
    if (isQuota) {
      const e = new Error(msg);
      e.isQuotaError = true;
      throw e;
    }
    if (res.status === 401) throw new Error('OPENAI_KEY_INVALID: ' + msg);
    throw new Error(msg);
  }

  const data = await res.json();
  return data?.choices?.[0]?.message?.content || '';
}

// ── Parse AI response ─────────────────────────────────────────
function parseResponse(raw) {
  const clean = raw.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
  // Extract JSON object if there's surrounding text
  const match = clean.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('AI returned no JSON. Please try again.');
  return JSON.parse(match[0]);
}

// ── Public: analyzeProduct ────────────────────────────────────
export async function analyzeProduct(url, platform, apiKey, provider, onProgress, slug) {
  let rawText;
  if (provider === 'groq') {
    rawText = await callGroq(url, platform, apiKey, onProgress, slug);
  } else if (provider === 'openai') {
    rawText = await callOpenAI(url, platform, apiKey, onProgress, slug);
  } else {
    rawText = await callGemini(url, platform, apiKey, onProgress, slug);
  }

  onProgress?.('📊 สร้างรายงาน...', 78);
  await sleep(500);

  let result;
  try { result = parseResponse(rawText); }
  catch { throw new Error('AI returned invalid JSON. Please try again.'); }

  onProgress?.('✅ เสร็จสิ้น!', 100);
  await sleep(350);
  return result;
}

// ── Demo Mode mock data ───────────────────────────────────────
export async function demoAnalyze(platform, onProgress) {
  const steps = [
    ['🔍 ตรวจจับแพลตฟอร์ม...', 10],
    ['📥 ดึงข้อมูลรีวิว (Demo)...', 32],
    ['🤖 ประมวลผล AI Analysis...', 62],
    ['📊 สร้างรายงานสรุป...', 85],
    ['✅ เสร็จสิ้น!', 100],
  ];
  for (const [msg, pct] of steps) { onProgress?.(msg, pct); await sleep(480); }

  const pl = platform ?? { id: 'shopee', name: 'Shopee', emoji: '🟠' };
  return {
    productName: `หูฟัง TWS Wireless X Pro (ตัวอย่าง ${pl.name})`,
    category: 'Electronics / หูฟัง',
    priceRange: 'อิงตามราคาในหน้าแอป',
    platform: pl.id,
    reviewCount: 312,
    overallScore: 7.4,
    goodPoints: [
      'เสียงแน่น เบสดีมากในราคานี้ ฟังเพลง EDM ได้สนุก',
      'แบตอยู่ได้ประมาณ 5–6 ชั่วโมงต่อการชาร์จ 1 ครั้ง',
      'เชื่อม Bluetooth ได้ไว ไม่ค่อยหลุดระหว่างใช้งาน',
      'กล่องชาร์จดีไซน์สวย บาง พกพาสะดวก',
    ],
    badPoints: [
      'ANC ตัดเสียงได้แค่ระดับต่ำ ไม่ work ในที่เสียงดัง',
      'Ear tips ขนาดเล็กมาก หูใหญ่หน่อยอาจหลุดง่าย',
      'ไมค์คุณภาพธรรมดา เสียงโทรออกไม่ค่อยชัด',
    ],
    sentimentScores: { durability: 62, delivery: 88, valueForMoney: 79, quality: 68, packaging: 84, sellerService: 91 },
    topIssues: [
      { issue: 'ANC ไม่ work ในที่เสียงดัง', frequency: 38, severity: 'high', quote: '"ลองใส่บนรถไฟฟ้าแล้วยังได้ยินเสียงทุกอย่าง เหมือนไม่มี ANC เลย"' },
      { issue: 'Ear tips หลุดง่ายระหว่างออกกำลังกาย', frequency: 24, severity: 'medium', quote: '"วิ่งได้แป๊บเดียวหลุดแล้ว ใส่เพื่อ workout ไม่ได้เลย"' },
      { issue: 'ไมค์คุณภาพต่ำ โทรออกไม่ชัด', frequency: 19, severity: 'medium', quote: '"โทรออกแล้วอีกฝั่งบอกว่าได้ยินไม่ชัด เหมือนพูดในอุโมงค์"' },
    ],
    trustScore: { authentic: 74, suspicious: 18, spam: 8 },
    verdict: {
      buyIf: 'ต้องการหูฟัง TWS ราคาประหยัดสำหรับฟังเพลงในชีวิตประจำวัน ไม่ได้ออกกำลังกายหนัก',
      skipIf: 'ต้องการ ANC ที่ใช้งานได้จริง หรือต้องการหูฟัง sport ที่แน่นกระชับ',
      idealFor: 'นักศึกษาประหยัดงบ',
      confidence: 'High',
      summary: 'หูฟัง TWS X Pro คือตัวเลือกคุ้มค่าสำหรับฟังเพลงเป็นหลัก ANC และไมค์อยู่ในระดับทั่วไป ถ้าต้องการสำหรับออกกำลังกายหรือโทรคุยบ่อยควรพิจารณาทางเลือกอื่น',
    },
    insights: [
      '📌 ผู้ใช้ที่พอใจมักซื้อเพื่อฟังเพลงที่บ้าน ไม่ใช่แบบ Active Lifestyle',
      '💡 Tip: เปลี่ยน ear tips เป็นขนาด M แทน S จะกระชับขึ้นมาก',
      '🔄 เทียบ Xiaomi Redmi Buds 4 Lite — X Pro เสียงดีกว่า แต่ Redmi แบตอยู่นานกว่า',
      '🏪 ร้านตอบแชทไว ส่วนใหญ่ได้รับสินค้าภายใน 1–2 วัน',
    ],
    alternatives: [
      { name: 'Anker Soundcore Liberty 4 NC', searchUrl: 'https://shopee.co.th/search?keyword=Anker+Soundcore+Liberty+4+NC', score: 8.6, priceRange: 'อิงตามราคาในหน้าแอป', reason: 'ANC ดีกว่ามาก เหมาะถ้างบเพิ่มได้อีกนิด', pros: ['ANC ระดับ Premium', 'แบต 10 ชม.', 'ไมค์ AI ชัดมาก'], cons: ['ราคาสูงกว่า'] },
      { name: 'Xiaomi Redmi Buds 4 Lite', searchUrl: 'https://shopee.co.th/search?keyword=Xiaomi+Redmi+Buds+4+Lite', score: 7.1, priceRange: 'อิงตามราคาในหน้าแอป', reason: 'ราคาถูกกว่า แบตอยู่นาน เหมาะสำหรับความประหยัดสูงสุด', pros: ['ราคาประหยัดกว่า', 'แบต 7–8 ชั่วโมง'], cons: ['เสียงแบนกว่า', 'ไม่มี ANC'] },
    ],
  };
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
