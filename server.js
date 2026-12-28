require('dotenv').config();

const http = require('http');
const fs = require('fs');
const path = require('path');
const { neon } = require('@neondatabase/serverless');

const root = __dirname;
const dataDirectory = path.join(root, 'data');
const port = Number(process.env.PORT || 3000);
const databaseUrl = process.env.DATABASE_URL;
const sql = databaseUrl ? neon(databaseUrl) : null;
let databaseReady = false;

fs.mkdirSync(dataDirectory, { recursive: true });

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8'
};

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  response.end(JSON.stringify(payload));
}

function clean(value, limit) {
  return String(value || '').trim().replace(/[\r\n]+/g, ' ').slice(0, limit);
}

async function initializeDatabase() {
  if (!sql) return;
  await sql`
    CREATE TABLE IF NOT EXISTS inquiries (
      id TEXT PRIMARY KEY,
      created_at TIMESTAMPTZ NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT,
      city TEXT,
      country TEXT NOT NULL,
      brokerage TEXT,
      package TEXT NOT NULL,
      currency TEXT,
      language TEXT,
      preferred_language TEXT,
      detected_language TEXT,
      detected_country TEXT,
      timezone TEXT,
      setup_price_usd INTEGER,
      maintenance_price_usd INTEGER,
      message TEXT NOT NULL,
      consent BOOLEAN NOT NULL
    )
  `;
  databaseReady = true;
}

async function sendToTelegram(inquiry) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return { configured: false };

  const lines = [
    'New AgentFlow AI inquiry',
    `Name: ${inquiry.name}`,
    `Email: ${inquiry.email}`,
    `Phone: ${inquiry.phone || 'Not provided'}`,
    `Country: ${inquiry.country}`,
    `City/region: ${inquiry.city || 'Not provided'}`,
    `Brokerage/business: ${inquiry.brokerage || 'Not provided'}`,
    `Package: ${inquiry.package}`,
    `Display currency: ${inquiry.currency}`,
    `Preferred language: ${inquiry.preferredLanguage || inquiry.language}`,
    `Detected language: ${inquiry.detectedLanguage || 'Not detected'}`,
    `Detected country: ${inquiry.detectedCountry || 'Not detected'}`,
    `Timezone: ${inquiry.timezone || 'Not provided'}`,
    `Setup: ${inquiry.setupPriceUsd} USD`,
    `Maintenance: ${inquiry.maintenancePriceUsd} USD/month`,
    `Message: ${inquiry.message.slice(0, 900)}${inquiry.message.length > 900 ? '...' : ''}`,
    `Submitted: ${inquiry.createdAt}`
  ];

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: lines.join('\n'), disable_web_page_preview: true }),
      signal: controller.signal
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.description || 'Telegram delivery failed');
    return { configured: true, delivered: true };
  } catch (error) {
    return { configured: true, delivered: false, error: error.name === 'AbortError' ? 'Telegram timed out' : error.message };
  } finally {
    clearTimeout(timeout);
  }
}

const server = http.createServer(async (request, response) => {
  if (request.method === 'POST' && request.url === '/api/inquiries') {
    let raw = '';
    for await (const chunk of request) {
      raw += chunk;
      if (raw.length > 20000) {
        sendJson(response, 413, { error: 'Inquiry is too large.' });
        return;
      }
    }

    try {
      const input = JSON.parse(raw);
      const inquiry = {
        id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        createdAt: new Date().toISOString(),
        name: clean(input.name, 100),
        email: clean(input.email, 160),
        phone: clean(input.phone, 40),
        city: clean(input.city, 100),
        country: clean(input.country, 100),
        brokerage: clean(input.brokerage, 160),
        package: clean(input.package, 100),
        currency: clean(input.currency || 'USD', 10),
        language: clean(input.language || 'en', 20),
        preferredLanguage: clean(input.preferredLanguage, 30),
        detectedLanguage: clean(input.detectedLanguage, 40),
        detectedCountry: clean(input.detectedCountry, 100),
        timezone: clean(input.timezone, 100),
        setupPriceUsd: input.package?.startsWith('Market Authority') ? 1200 : input.package?.startsWith('Listing Growth') ? 800 : input.package?.startsWith('Agent Starter') ? 400 : 0,
        maintenancePriceUsd: input.package?.startsWith('Market Authority') ? 375 : input.package?.startsWith('Listing Growth') ? 250 : input.package?.startsWith('Agent Starter') ? 125 : 0,
        message: clean(input.message, 3000),
        consent: input.consent === true
      };

      if (!inquiry.name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inquiry.email) || !inquiry.country || !inquiry.package || !inquiry.message || !inquiry.consent) {
        sendJson(response, 400, { error: 'Please complete the required fields and consent to contact.' });
        return;
      }

      if (!sql || !databaseReady) {
        sendJson(response, 503, { error: 'Online database is not configured. Please try again later.' });
        return;
      }

      await sql`
        INSERT INTO inquiries (
          id, created_at, name, email, phone, city, country, brokerage, package,
          currency, language, preferred_language, detected_language, detected_country,
          timezone, setup_price_usd, maintenance_price_usd, message, consent
        ) VALUES (
          ${inquiry.id}, ${inquiry.createdAt}, ${inquiry.name}, ${inquiry.email}, ${inquiry.phone},
          ${inquiry.city}, ${inquiry.country}, ${inquiry.brokerage}, ${inquiry.package},
          ${inquiry.currency}, ${inquiry.language}, ${inquiry.preferredLanguage},
          ${inquiry.detectedLanguage}, ${inquiry.detectedCountry}, ${inquiry.timezone},
          ${inquiry.setupPriceUsd}, ${inquiry.maintenancePriceUsd}, ${inquiry.message}, ${inquiry.consent}
        )
      `;
      const telegram = await sendToTelegram(inquiry);
      sendJson(response, 201, { ok: true, id: inquiry.id, telegram, database: 'neon' });
    } catch {
      sendJson(response, 400, { error: 'Invalid inquiry data.' });
    }
    return;
  }

  if (request.method === 'GET' && request.url.startsWith('/api/inquiries/export.csv')) {
    const exportKey = new URL(request.url, 'http://localhost').searchParams.get('key');
    if (!process.env.ADMIN_KEY || exportKey !== process.env.ADMIN_KEY) {
      sendJson(response, 401, { error: 'Authorized admin key required.' });
      return;
    }

    if (!sql || !databaseReady) {
      sendJson(response, 503, { error: 'Online database is not configured.' });
      return;
    }

    const rows = await sql`SELECT * FROM inquiries ORDER BY created_at DESC`;
    const csvValue = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const headers = ['id','created_at','name','email','phone','city','country','brokerage','package','currency','language','preferred_language','detected_language','detected_country','timezone','setup_price_usd','maintenance_price_usd','message','consent'];
    const csv = [headers.join(','), ...rows.map((row) => headers.map((header) => csvValue(row[header])).join(','))].join('\n') + '\n';
    response.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="agentflow-inquiries.csv"' });
    response.end(csv);
    return;
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendJson(response, 405, { error: 'Method not allowed.' });
    return;
  }

  const rawPath = request.url.split('?')[0];
  const requestedPath = rawPath === '/' ? '/index.html' : rawPath === '/demos' ? '/demos/index.html' : rawPath.endsWith('/') ? `${rawPath}index.html` : rawPath;
  const filePath = path.normalize(path.join(root, requestedPath));

  if (!filePath.startsWith(root)) {
    sendJson(response, 403, { error: 'Forbidden.' });
    return;
  }

  fs.stat(filePath, (error, stats) => {
    if (error || !stats.isFile()) {
      sendJson(response, 404, { error: 'Not found.' });
      return;
    }

    response.writeHead(200, {
      'Content-Type': contentTypes[path.extname(filePath)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff'
    });
    if (request.method === 'HEAD') response.end();
    else fs.createReadStream(filePath).pipe(response);
  });
});

if (require.main === module) {
  initializeDatabase()
    .then(() => {
      server.listen(port, '0.0.0.0', () => {
        console.log(`AgentFlow AI running at http://localhost:${port}`);
        if (!databaseUrl) console.warn('DATABASE_URL is missing; inquiry submissions will be rejected.');
      });
    })
    .catch((error) => {
      console.error('Unable to initialize Neon database:', error.message);
      server.listen(port, '0.0.0.0', () => {
        console.log(`AgentFlow AI running at http://localhost:${port} without a ready database`);
      });
    });
}

module.exports = async (request, response) => {
  if (!databaseReady) {
    await initializeDatabase().catch(() => {});
  }
  server.emit('request', request, response);
};
