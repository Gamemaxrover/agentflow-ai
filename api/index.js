const fs = require('fs');
const path = require('path');

module.exports = function handler(request, response) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const filePath = path.join(process.cwd(), 'index.html');
  try {
    const html = fs.readFileSync(filePath);
    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    response.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    if (request.method === 'HEAD') response.status(200).end();
    else response.status(200).send(html);
  } catch (error) {
    response.status(500).json({ error: 'Unable to load homepage.' });
  }
};
