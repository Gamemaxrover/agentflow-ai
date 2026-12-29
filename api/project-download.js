const archiver = require('archiver');
const { Readable } = require('node:stream');
const { get } = require('@vercel/blob');
const { sql, isAdmin, ensureTables, json, clean } = require('./_projects');

function safeFilename(value) {
  return clean(value, 160)
    .replace(/[\\/\u0000-\u001f]/g, '_')
    .replace(/\.\.+/g, '.')
    .replace(/^\.+/, '') || 'project';
}

function csvValue(value) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

module.exports = async function handler(request, response) {
  if (request.method !== 'GET') return json(response, 405, { error: 'Method not allowed.' });
  if (!isAdmin(request)) return json(response, 401, { error: 'Admin authentication required.' });
  if (!sql) return json(response, 503, { error: 'DATABASE_URL is not configured.' });

  try {
    await ensureTables();
    const projectId = clean(request.query?.projectId || new URL(request.url, 'https://local.invalid').searchParams.get('projectId'), 80);
    if (!projectId) return json(response, 400, { error: 'Project ID is required.' });

    const projects = await sql`SELECT * FROM projects WHERE id=${projectId} LIMIT 1`;
    if (!projects.length) return json(response, 404, { error: 'Project not found.' });
    const project = projects[0];
    const tasks = await sql`SELECT title,status,position,created_at,updated_at FROM project_tasks WHERE project_id=${projectId} ORDER BY position`;
    const files = await sql`SELECT pathname,original_name,content_type,size_bytes,created_at FROM project_files WHERE project_id=${projectId} ORDER BY created_at`;

    const archive = archiver('zip', { zlib: { level: 5 } });
    const filename = `${safeFilename(project.property_title)}-${projectId.slice(0, 8)}.zip`;
    response.status(200);
    response.setHeader('Content-Type', 'application/zip');
    response.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');

    archive.on('warning', (error) => {
      if (error.code === 'ENOENT') console.warn('Project archive warning:', error.message);
      else archive.emit('error', error);
    });
    archive.on('error', (error) => {
      console.error('Project archive failed:', error.message);
      response.destroy(error);
    });
    archive.pipe(response);

    archive.append(JSON.stringify(project, null, 2), { name: 'project-brief.json' });
    const taskHeaders = ['title', 'status', 'position', 'created_at', 'updated_at'];
    const taskCsv = [taskHeaders.join(','), ...tasks.map((task) => taskHeaders.map((key) => csvValue(task[key])).join(','))].join('\n') + '\n';
    archive.append(taskCsv, { name: 'production-checklist.csv' });

    for (let index = 0; index < files.length; index += 1) {
      const metadata = files[index];
      const blob = await get(metadata.pathname, { access: 'private' });
      if (!blob || blob.statusCode !== 200 || !blob.stream) {
        archive.append(`Unable to retrieve ${metadata.original_name}.`, { name: `client-files/${String(index + 1).padStart(2, '0')}-DOWNLOAD-ERROR.txt` });
        continue;
      }
      const storedName = safeFilename(metadata.original_name);
      archive.append(Readable.fromWeb(blob.stream), {
        name: `client-files/${String(index + 1).padStart(2, '0')}-${storedName}`
      });
    }

    await archive.finalize();
  } catch (error) {
    console.error('Project download failed:', error.message);
    if (!response.headersSent) return json(response, 500, { error: 'Could not create project download.' });
    response.destroy(error);
  }
};
