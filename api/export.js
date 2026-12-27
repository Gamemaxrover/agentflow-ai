const { sql, initializeDatabase } = require('./_lib');

module.exports = async function handler(request, response) {
  if (request.method !== 'GET') {
    response.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const key = request.query.key;
  if (!process.env.ADMIN_KEY || key !== process.env.ADMIN_KEY) {
    response.status(401).json({ error: 'Authorized admin key required.' });
    return;
  }

  if (!sql) {
    response.status(503).json({ error: 'Online database is not configured.' });
    return;
  }

  try {
    await initializeDatabase();
    const rows = await sql`SELECT * FROM inquiries ORDER BY created_at DESC`;
    const csvValue = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const headers = ['id','created_at','name','email','phone','city','country','brokerage','package','currency','language','preferred_language','detected_language','detected_country','timezone','setup_price_usd','maintenance_price_usd','message','consent'];
    const csv = [headers.join(','), ...rows.map((row) => headers.map((header) => csvValue(row[header])).join(','))].join('\n') + '\n';
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader('Content-Disposition', 'attachment; filename="agentflow-inquiries.csv"');
    response.status(200).send(csv);
  } catch (error) {
    console.error(error);
    response.status(500).json({ error: 'Unable to export inquiries.' });
  }
};
