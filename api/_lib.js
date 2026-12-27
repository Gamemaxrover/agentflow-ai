const { neon } = require('@neondatabase/serverless');

const sql = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null;

function clean(value, limit) {
  return String(value || '').trim().replace(/[\r\n]+/g, ' ').slice(0, limit);
}

async function initializeDatabase() {
  if (!sql) throw new Error('DATABASE_URL is not configured');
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

module.exports = { sql, clean, initializeDatabase, sendToTelegram };
