const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const { timingSafeEqual } = require('node:crypto');

const app = express();
const defaultContentPath = path.join(__dirname, 'content.json');
const contentPath = path.resolve(process.env.CONTENT_FILE || defaultContentPath);
const sectionIds = ['articles', 'news', 'chances'];
const stringFields = [
  'label', 'date', 'dateLabel', 'image', 'imageAlt', 'link', 'linkLabel',
  'articleUrl', 'officialLink', 'officialLinkLabel'
];
const urlFields = ['image', 'link', 'articleUrl', 'officialLink'];

if (contentPath !== defaultContentPath && !fs.existsSync(contentPath)) {
  fs.mkdirSync(path.dirname(contentPath), { recursive: true });
  fs.copyFileSync(defaultContentPath, contentPath);
}

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: '1mb' }));

function isValidItem(item) {
  return item && typeof item.id === 'string' &&
    typeof item.title === 'string' &&
    typeof item.summary === 'string' &&
    urlFields.every((field) =>
      !Object.prototype.hasOwnProperty.call(item, field) || isSafeUrl(item[field])
    ) &&
    stringFields.every((field) =>
      !Object.prototype.hasOwnProperty.call(item, field) ||
      typeof item[field] === 'string'
    ) &&
    (!Object.prototype.hasOwnProperty.call(item, 'sections') ||
      (Array.isArray(item.sections) && item.sections.every((section) =>
        section && typeof section === 'object' &&
        (!Object.prototype.hasOwnProperty.call(section, 'title') ||
          typeof section.title === 'string') &&
        (!Object.prototype.hasOwnProperty.call(section, 'text') ||
          typeof section.text === 'string') &&
        (!Object.prototype.hasOwnProperty.call(section, 'bullets') ||
          (Array.isArray(section.bullets) &&
            section.bullets.every((bullet) => typeof bullet === 'string')))
      )));
}

function isSafeUrl(value) {
  try {
    const parsed = new URL(value, 'https://content.local/');
    return ['http:', 'https:'].includes(parsed.protocol) &&
      (parsed.origin === 'https://content.local' || /^https?:\/\//i.test(value));
  } catch {
    return false;
  }
}

function isValidContent(content) {
  return content && sectionIds.every((sectionId) =>
    Array.isArray(content[sectionId]) && content[sectionId].every(isValidItem)
  );
}

function readContent() {
  const content = JSON.parse(fs.readFileSync(contentPath, 'utf8'));
  if (!isValidContent(content)) {
    throw new Error('content file must define valid articles, news, and chances arrays');
  }
  return content;
}

function writeContent(content) {
  const temporaryPath = `${contentPath}.${process.pid}.tmp`;
  fs.writeFileSync(temporaryPath, `${JSON.stringify(content, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(temporaryPath, contentPath);
}

function requireAdmin(req, res, next) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || expected.length < 16) {
    return res.status(503).json({
      error: 'Admin is disabled. Set ADMIN_PASSWORD to a value with at least 16 characters.'
    });
  }

  const authorization = req.get('authorization') || '';
  const match = authorization.match(/^Bearer (.+)$/);
  const provided = match ? Buffer.from(match[1]) : Buffer.alloc(0);
  const expectedBuffer = Buffer.from(expected);
  if (provided.length !== expectedBuffer.length ||
      !timingSafeEqual(provided, expectedBuffer)) {
    return res.status(401).json({ error: 'Incorrect admin password.' });
  }
  next();
}

app.get('/', (req, res) => {
  res.json({
    name: 'ننجحوا كاملين Content API',
    endpoints: ['/api/health', '/api/content', '/api/content/:section', '/api/content/:section/:id']
  });
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'admin.html'));
});

app.get('/api/admin/content', requireAdmin, (req, res, next) => {
  try {
    res.json(readContent());
  } catch (error) {
    next(error);
  }
});

app.post('/api/admin/content/:section', requireAdmin, (req, res, next) => {
  try {
    const { section } = req.params;
    const item = req.body;
    if (!sectionIds.includes(section)) {
      return res.status(404).json({ error: 'Unknown content section' });
    }
    if (!isValidItem(item) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.id)) {
      return res.status(400).json({ error: 'Provide a valid item with a lowercase, hyphenated id.' });
    }

    const content = readContent();
    if (content[section].some((entry) => entry.id === item.id)) {
      return res.status(409).json({ error: 'An item with this id already exists in that section.' });
    }
    content[section].push(item);
    writeContent(content);
    res.status(201).json(item);
  } catch (error) {
    next(error);
  }
});

app.delete('/api/admin/content/:section/:id', requireAdmin, (req, res, next) => {
  try {
    const { section, id } = req.params;
    if (!sectionIds.includes(section)) {
      return res.status(404).json({ error: 'Unknown content section' });
    }

    const content = readContent();
    const remainingItems = content[section].filter((entry) => entry.id !== id);
    if (remainingItems.length === content[section].length) {
      return res.status(404).json({ error: 'Content item not found' });
    }
    content[section] = remainingItems;
    writeContent(content);
    res.json({ deleted: true, id });
  } catch (error) {
    next(error);
  }
});

app.get('/api/content', (req, res, next) => {
  try {
    res.json(readContent());
  } catch (error) {
    next(error);
  }
});

app.get('/api/content/:section/:id', (req, res, next) => {
  try {
    const { section, id } = req.params;
    if (!sectionIds.includes(section)) {
      return res.status(404).json({ error: 'Unknown content section' });
    }

    const item = readContent()[section].find((entry) => entry.id === id);
    if (!item) return res.status(404).json({ error: 'Content item not found' });
    res.json(item);
  } catch (error) {
    next(error);
  }
});

app.get('/api/content/:section', (req, res, next) => {
  try {
    const { section } = req.params;
    if (!sectionIds.includes(section)) {
      return res.status(404).json({ error: 'Unknown content section' });
    }
    res.json(readContent()[section]);
  } catch (error) {
    next(error);
  }
});

app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

app.use((error, req, res, next) => {
  console.error('API request failed:', error);
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body must be valid JSON.' });
  }
  if (error.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large.' });
  }
  res.status(500).json({ error: 'Unable to load API content' });
});

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Content API listening on port ${port}`);
  });
}

module.exports = app;
