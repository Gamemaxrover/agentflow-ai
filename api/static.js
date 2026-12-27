const fs = require('fs');
const path = require('path');

const allowed = {
  'styles.css': ['text/css; charset=utf-8', 'styles.css'],
  'script.js': ['text/javascript; charset=utf-8', 'script.js']
};

module.exports = function handler(request, response) {
  const file = allowed[request.query.file];
  if (!file || (request.method !== 'GET' && request.method !== 'HEAD')) {
    response.status(404).json({ error: 'Not found.' });
    return;
  }

  try {
    const content = fs.readFileSync(path.join(process.cwd(), file[1]));
    response.setHeader('Content-Type', file[0]);
    response.setHeader('Cache-Control', 'public, max-age=3600');
    if (request.method === 'HEAD') response.status(200).end();
    else response.status(200).send(content);
  } catch (error) {
    response.status(404).json({ error: 'Not found.' });
  }
};
