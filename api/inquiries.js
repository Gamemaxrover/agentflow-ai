const { sql, clean, initializeDatabase, sendToTelegram } = require('./_lib');

module.exports = async function handler(request, response) {
  if (request.method !== 'POST') {
    response.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  if (!sql) {
    response.status(503).json({ error: 'Online database is not configured.' });
    return;
  }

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

    if (!inquiry.name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inquiry.email) || !inquiry.country || !inquiry.package || !inquiry.message || !inquiry.consent) {
      response.status(400).json({ error: 'Please complete the required fields and consent to contact.' });
      return;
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

    const telegram = await sendToTelegram(inquiry);
    response.status(201).json({ ok: true, id: inquiry.id, telegram, database: 'neon' });
  } catch (error) {
    console.error(error);
    response.status(500).json({ error: 'Unable to save inquiry. Please try again later.' });
  }
};
