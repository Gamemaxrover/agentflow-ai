require('dotenv').config();

const express = require('express');
const path = require('path');
const { neon } = require('@neondatabase/serverless');

const app = express();
const sql = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null;

app.use(express.json({ limit: '20kb' }));
app.use(express.static(path.join(__dirname, 'public')));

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

  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: lines.join('\n'), disable_web_page_preview: true })
    });
    const result = await response.json();
    return response.ok && result.ok
      ? { configured: true, delivered: true }
      : { configured: true, delivered: false, error: result.description || 'Telegram delivery failed' };
  } catch (error) {
    return { configured: true, delivered: false, error: error.message };
  }
}

async function sendInquiryEmail(inquiry) {
  const apiKey = process.env.RESEND_API_KEY;
  const recipient = process.env.AGENT_NOTIFICATION_EMAIL;
  const sender = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !recipient || !sender) return { configured: false };

  try {
    const emailResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: sender,
        to: [recipient],
        reply_to: inquiry.email,
        subject: `New inquiry from ${inquiry.name}`,
        text: [
          'New client inquiry received',
          '',
          `Name: ${inquiry.name}`,
          `Email: ${inquiry.email}`,
          `Phone: ${inquiry.phone}`,
          `Location: ${inquiry.city || 'Not provided'}, ${inquiry.country}`,
          `Package: ${inquiry.package}`,
          `Setup estimate: ${inquiry.setupPriceUsd} USD`,
          `Monthly maintenance: ${inquiry.maintenancePriceUsd} USD/month`,
          `Preferred language: ${inquiry.preferredLanguage || inquiry.language}`,
          '',
          'Message:',
          inquiry.message,
          '',
          `Consent to data collection: ${inquiry.consent}`,
          `Submitted: ${inquiry.createdAt}`,
          `Inquiry ID: ${inquiry.id}`
        ].join('\n')
      })
    });
    if (!emailResponse.ok) {
      return { configured: true, delivered: false, status: emailResponse.status };
    }
    return { configured: true, delivered: true };
  } catch (error) {
    return { configured: true, delivered: false, error: error.message };
  }
}

async function sendCustomerAcknowledgement(inquiry) {
  const apiKey = process.env.RESEND_API_KEY;
  const recipient = process.env.AGENT_NOTIFICATION_EMAIL;
  const sender = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !recipient || !sender) return { configured: false };

  try {
    const emailResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: sender,
        to: [inquiry.email],
        reply_to: recipient,
        subject: `Thanks for reaching out, ${inquiry.name}`,
        text: [
          `Hi ${inquiry.name},`,
          '',
          `Thanks for getting in touch with us about ${inquiry.package}. We're glad you reached out.`,
          '',
          'Would you like us to prepare a free sample so you can see how our services could support your real estate marketing?',
          '',
          'Just reply to this email and let us know. Our team will follow up with you personally.',
          '',
          'Best,',
          'AgentFlow AI'
        ].join('\n')
      })
    });
    if (!emailResponse.ok) {
      return { configured: true, delivered: false, status: emailResponse.status };
    }
    return { configured: true, delivered: true };
  } catch (error) {
    return { configured: true, delivered: false, error: error.message };
  }
}

app.post('/api/inquiries', async (request, response) => {
  if (!sql) return response.status(503).json({ error: 'Online database is not configured.' });

  try {
    const input = request.body || {};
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
      maintenancePriceUsd: input.package?.startsWith('Market Authority') ? 300 : input.package?.startsWith('Listing Growth') ? 200 : input.package?.startsWith('Agent Starter') ? 100 : 0,
      message: clean(input.message, 3000),
      consent: input.consent === true
    };

    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inquiry.email);
    const validPhone = /^[+()0-9\s.-]{6,30}$/.test(inquiry.phone);
    const validPackage = ['Agent Starter', 'Listing Growth', 'Market Authority', 'Custom project'].some((name) => inquiry.package.startsWith(name));

    if (!inquiry.name || !validEmail || !validPhone || !inquiry.country || !validPackage || !inquiry.message || !inquiry.consent) {
      return response.status(400).json({ error: 'Please provide valid name, email, phone, country, package, project details, and consent.' });
    }

    await initializeDatabase();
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

    const [telegram, emailNotification, customerAcknowledgement] = await Promise.all([
      sendToTelegram(inquiry),
      sendInquiryEmail(inquiry),
      sendCustomerAcknowledgement(inquiry)
    ]);
    return response.status(201).json({ ok: true, id: inquiry.id, telegram, emailNotification, customerAcknowledgement, database: 'neon' });
  } catch (error) {
    console.error(error);
    return response.status(500).json({ error: 'Unable to save inquiry. Please try again later.' });
  }
});

app.get('/api/inquiries/export.csv', async (request, response) => {
  if (!process.env.ADMIN_KEY || request.query.key !== process.env.ADMIN_KEY) {
    return response.status(401).json({ error: 'Authorized admin key required.' });
  }
  if (!sql) return response.status(503).json({ error: 'Online database is not configured.' });

  try {
    await initializeDatabase();
    const rows = await sql`SELECT * FROM inquiries ORDER BY created_at DESC`;
    const csvValue = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const headers = ['id','created_at','name','email','phone','city','country','brokerage','package','currency','language','preferred_language','detected_language','detected_country','timezone','setup_price_usd','maintenance_price_usd','message','consent'];
    const csv = [headers.join(','), ...rows.map((row) => headers.map((header) => csvValue(row[header])).join(','))].join('\n') + '\n';
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader('Content-Disposition', 'attachment; filename="agentflow-inquiries.csv"');
    return response.status(200).send(csv);
  } catch (error) {
    console.error(error);
    return response.status(500).json({ error: 'Unable to export inquiries.' });
  }
});

app.get('/', (request, response) => {
  response.sendFile(path.join(__dirname, 'public', 'index.html'));
});

module.exports = app;
