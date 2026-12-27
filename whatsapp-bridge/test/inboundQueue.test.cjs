const assert = require('node:assert/strict');
const { mkdtemp, readdir, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { InboundQueue, PermanentCallbackError } = require('../dist/inboundQueue');

test('keeps a message through repeated outages and restart until acknowledged', async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), 'ragmind-whatsapp-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const message = { remoteJid: '1@s.whatsapp.net', text: 'Hello', messageId: 'stable-id' };
  let now = 1700000000000;
  let attempts = 0;
  const offline = new InboundQueue(directory, async () => {
    attempts++;
    throw new Error('Backend unavailable');
  }, () => {}, () => now);

  offline.enqueue('session', message);
  for (let i = 0; i < 6; i++) {
    await offline.drain();
    now += 60000;
  }
  assert.equal(attempts, 6);
  assert.equal((await readdir(directory)).length, 1);

  const delivered = [];
  const restored = new InboundQueue(directory, async (callback) => {
    delivered.push(callback);
  }, () => {}, () => now);
  await Promise.all([restored.drain(), restored.drain()]);

  assert.deepEqual(delivered, [{ sessionId: 'session', message }]);
  assert.deepEqual(await readdir(directory), []);
});

test('drops permanent rejections and corrupt files without blocking valid callbacks', async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), 'ragmind-whatsapp-perm-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(path.join(directory, '1699999999000-corrupt.json'), '{not-json');
  const warnings = [];
  const delivered = [];
  const queue = new InboundQueue(
    directory,
    async (callback) => {
      if (callback.message.messageId === 'bad-id') {
        throw new PermanentCallbackError('HTTP 404');
      }
      delivered.push(callback.message.messageId);
    },
    (event) => warnings.push(event),
    () => 1700000000000,
  );
  queue.enqueue('session-a', { remoteJid: '1@s.whatsapp.net', text: 'bad', messageId: 'bad-id' });
  queue.enqueue('session-a', { remoteJid: '1@s.whatsapp.net', text: 'ok', messageId: 'good-id' });

  await queue.drain();

  assert.deepEqual(delivered, ['good-id']);
  assert.deepEqual(await readdir(directory), []);
  assert.ok(warnings.length >= 2);
});

test('drops callbacks older than maxAgeMs', async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), 'ragmind-whatsapp-ttl-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  let now = 1700000000000;
  let attempts = 0;
  const queue = new InboundQueue(
    directory,
    async () => {
      attempts++;
      throw new Error('offline');
    },
    () => {},
    () => now,
    60_000,
  );
  queue.enqueue('session-ttl', { remoteJid: '1@s.whatsapp.net', text: 'old', messageId: 'old-id' });
  now += 61_000;
  await queue.drain();

  assert.equal(attempts, 0);
  assert.deepEqual(await readdir(directory), []);
});

test('purgeSession removes queued callbacks only for the deleted session', async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), 'ragmind-whatsapp-purge-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const delivered = [];
  const queue = new InboundQueue(directory, async (cb) => { delivered.push(cb.sessionId); }, () => {});
  queue.enqueue('deleted-session', { remoteJid: '1@s.whatsapp.net', text: 'gone', messageId: 'm1' });
  queue.enqueue('active-session', { remoteJid: '2@s.whatsapp.net', text: 'stay', messageId: 'm2' });

  await queue.purgeSession('deleted-session');
  await queue.drain();

  assert.deepEqual(delivered, ['active-session']);
  assert.deepEqual(await readdir(directory), []);
});
