const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, test } = require('node:test');

const testDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'nnjhokamlin-api-test-'));
const testContentPath = path.join(testDirectory, 'content.json');
fs.copyFileSync(path.join(__dirname, 'content.json'), testContentPath);
process.env.CONTENT_FILE = testContentPath;
process.env.ADMIN_PASSWORD = 'test-admin-password-123';

const app = require('./server');

let server;
let baseUrl;
const adminHeaders = {
  Authorization: `Bearer ${process.env.ADMIN_PASSWORD}`,
  'Content-Type': 'application/json'
};

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
  fs.rmSync(testDirectory, { recursive: true, force: true });
});

test('health endpoint reports the API is ready', async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
});

test('dashboard page is served', async () => {
  const response = await fetch(`${baseUrl}/admin`);
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /Content dashboard/);
  assert.match(html, /Admin password/);
});

test('content endpoint returns all current sections and entries', async () => {
  const response = await fetch(`${baseUrl}/api/content`);
  const content = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(Object.keys(content), ['articles', 'news', 'chances']);
  assert.equal(content.articles.length, 3);
  assert.equal(content.news.length, 0);
  assert.equal(content.chances[0].id, 'youcode');
});

test('section and item endpoints return matching content', async () => {
  const sectionResponse = await fetch(`${baseUrl}/api/content/articles`);
  const articles = await sectionResponse.json();
  const itemResponse = await fetch(`${baseUrl}/api/content/articles/${articles[0].id}`);

  assert.equal(sectionResponse.status, 200);
  assert.equal(itemResponse.status, 200);
  assert.deepEqual(await itemResponse.json(), articles[0]);
});

test('unknown sections and items return 404 JSON errors', async () => {
  const sectionResponse = await fetch(`${baseUrl}/api/content/unknown`);
  const itemResponse = await fetch(`${baseUrl}/api/content/articles/missing`);

  assert.equal(sectionResponse.status, 404);
  assert.deepEqual(await sectionResponse.json(), { error: 'Unknown content section' });
  assert.equal(itemResponse.status, 404);
  assert.deepEqual(await itemResponse.json(), { error: 'Content item not found' });
});

test('admin content endpoints require a password and allow add/delete', async () => {
  const unauthorizedResponse = await fetch(`${baseUrl}/api/admin/content`);
  assert.equal(unauthorizedResponse.status, 401);

  const contentResponse = await fetch(`${baseUrl}/api/admin/content`, {
    headers: adminHeaders
  });
  const content = await contentResponse.json();
  assert.equal(contentResponse.status, 200);
  assert.equal(content.articles.length, 3);

  const item = {
    id: 'dashboard-test-item',
    title: 'Dashboard test',
    summary: 'A test item',
    sections: [{ text: 'Full text' }]
  };
  const addResponse = await fetch(`${baseUrl}/api/admin/content/articles`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify(item)
  });
  assert.equal(addResponse.status, 201);
  assert.deepEqual(await addResponse.json(), item);

  const duplicateResponse = await fetch(`${baseUrl}/api/admin/content/articles`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify(item)
  });
  assert.equal(duplicateResponse.status, 409);

  const deleteResponse = await fetch(`${baseUrl}/api/admin/content/articles/${item.id}`, {
    method: 'DELETE',
    headers: adminHeaders
  });
  assert.equal(deleteResponse.status, 200);
  assert.deepEqual(await deleteResponse.json(), { deleted: true, id: item.id });
});

test('admin mutations reject malformed content', async () => {
  const response = await fetch(`${baseUrl}/api/admin/content/news`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ id: 'Bad ID', title: 'Bad', summary: 'Bad' })
  });

  assert.equal(response.status, 400);

  const unsafeLinkResponse = await fetch(`${baseUrl}/api/admin/content/news`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({
      id: 'unsafe-link-test',
      title: 'Unsafe link',
      summary: 'Should be rejected',
      link: 'javascript:alert(1)'
    })
  });
  assert.equal(unsafeLinkResponse.status, 400);
});
