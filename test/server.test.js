'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { mkdtemp, readFile, rm } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { createApplication } = require('../server');
const { createStore } = require('../server/store');

globalThis.crypto ||= crypto.webcrypto;
let secure;
test.before(async () => {
  const source = await readFile(path.join(__dirname, '..', 'public', 'secure.js'), 'utf8');
  secure = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
});

const cookieFrom = (response) => {
  const header = response.headers.get('set-cookie');
  return header ? header.split(';', 1)[0] : '';
};
const makePublicKey = (seed) => ({
  kty: 'EC', crv: 'P-256',
  x: Buffer.alloc(32, seed).toString('base64url'),
  y: Buffer.alloc(32, seed + 1).toString('base64url')
});
const makeKeyBackup = (seed) => ({
  algorithm: 'PBKDF2-AES-GCM',
  salt: Buffer.alloc(16, seed).toString('base64url'),
  iv: Buffer.alloc(12, seed + 1).toString('base64url'),
  ciphertext: Buffer.alloc(112, seed + 2).toString('base64url'),
  iterations: 310_000
});
const registration = (name, username, login, seed, identity) => ({
  fullName: name,
  username,
  login,
  password: 'A-strong-password-482!',
  publicKey: identity?.publicKey || makePublicKey(seed),
  keyBackup: identity?.keyBackup || makeKeyBackup(seed),
  city: 'Ростов-на-Дону',
  birthDate: '1992-06-14'
});

async function createTestApplication(t) {
  const application = createApplication({ dbPath: ':memory:' });
  const address = await application.listen(0, '127.0.0.1');
  const base = `http://127.0.0.1:${address.port}`;
  t.after(async () => { await application.close(); });
  const request = async (path, { cookie = '', method = 'GET', body, headers = {} } = {}) => {
    const requestHeaders = new Headers(headers);
    if (cookie) requestHeaders.set('Cookie', cookie);
    if (body !== undefined && !(body instanceof Uint8Array) && !(body instanceof ArrayBuffer)) requestHeaders.set('Content-Type', 'application/json');
    const response = await fetch(`${base}${path}`, {
      method,
      headers: requestHeaders,
      body: body === undefined ? undefined : (body instanceof Uint8Array || body instanceof ArrayBuffer ? body : JSON.stringify(body))
    });
    return { response, payload: await response.json().catch(() => null) };
  };
  return { application, request };
}

test('empty database, register two accounts, authenticate, find and message each other', async (t) => {
  const { application, request } = await createTestApplication(t);
  assert.equal(application.store.countUsers(), 0);

  const aliceIdentity = await secure.createIdentity('A-strong-password-482!');
  const bobIdentity = await secure.createIdentity('A-strong-password-482!');
  const a = await request('/api/auth/register', { method: 'POST', body: registration('Анна Петрова', 'anna_p', 'anna@example.test', 7, aliceIdentity) });
  assert.equal(a.response.status, 201);
  const cookieA = cookieFrom(a.response);
  assert.match(cookieA, /^pulse_session=/);
  assert.match(a.response.headers.get('set-cookie'), /HttpOnly/);
  assert.match(a.response.headers.get('set-cookie'), /SameSite=Strict/);
  assert.equal(a.payload.user.fullName, 'Анна Петрова');
  assert.equal(a.payload.user.username, 'anna_p');
  assert.equal(a.payload.user.publicKey.crv, 'P-256');

  const b = await request('/api/auth/register', { method: 'POST', body: registration('Иван Сидоров', 'ivan_s', 'ivan@example.test', 21, bobIdentity) });
  assert.equal(b.response.status, 201);
  const cookieB = cookieFrom(b.response);
  assert.notEqual(cookieA, cookieB);
  assert.equal(application.store.countUsers(), 2);
  const crossIdentifier = await request('/api/auth/register', {
    method: 'POST', body: registration('Кто-то ещё', 'other_user', 'ivan_s', 70)
  });
  assert.equal(crossIdentifier.response.status, 409);
  assert.equal(application.store.countUsers(), 2);
  assert.deepEqual((await request('/api/posts', { cookie: cookieA })).payload.posts, []);
  assert.deepEqual((await request('/api/tracks', { cookie: cookieA })).payload.tracks, []);
  assert.deepEqual((await request('/api/clips', { cookie: cookieA })).payload.clips, []);
  assert.deepEqual((await request('/api/chats', { cookie: cookieA })).payload.chats, []);

  const people = await request('/api/users?q=ivan', { cookie: cookieA });
  assert.equal(people.response.status, 200);
  assert.deepEqual(people.payload.users.map((user) => user.username), ['ivan_s']);
  const peopleCyrillic = await request('/api/users?q=%D0%98%D0%92%D0%90%D0%9D', { cookie: cookieA });
  assert.deepEqual(peopleCyrillic.payload.users.map((user) => user.username), ['ivan_s']);

  const originalMessage = { type: 'text', text: 'Реальное E2EE сообщение между Анной и Иваном.' };
  const envelope = await secure.encryptPayload(
    aliceIdentity.privateKey, bobIdentity.publicKey, a.payload.user.id, b.payload.user.id, originalMessage
  );
  const { iv, ciphertext } = envelope;
  const sent = await request('/api/messages', {
    cookie: cookieA,
    method: 'POST',
    body: { recipientId: b.payload.user.id, iv, ciphertext }
  });
  assert.equal(sent.response.status, 201);
  assert.equal(sent.payload.message.ciphertext, ciphertext);
  const stored = application.store.db.prepare('SELECT iv,ciphertext FROM messages').get();
  assert.deepEqual({ ...stored }, { iv, ciphertext });
  assert.equal(Object.hasOwn(stored, 'plaintext'), false);

  const inbox = await request(`/api/messages/${a.payload.user.id}`, { cookie: cookieB });
  assert.equal(inbox.response.status, 200);
  assert.equal(inbox.payload.messages.length, 1);
  assert.equal(inbox.payload.messages[0].senderId, a.payload.user.id);
  assert.equal(inbox.payload.messages[0].ciphertext, ciphertext);
  assert.deepEqual(
    await secure.decryptPayload(bobIdentity.privateKey, aliceIdentity.publicKey, b.payload.user.id, a.payload.user.id, inbox.payload.messages[0].iv, inbox.payload.messages[0].ciphertext),
    originalMessage
  );

  const plainAttachment = Buffer.from('private image/audio bytes');
  const encryptedAttachment = await secure.encryptAttachment(
    aliceIdentity.privateKey, bobIdentity.publicKey, a.payload.user.id, b.payload.user.id, plainAttachment
  );
  const uploadedAttachment = await request('/api/media/encrypted', {
    cookie: cookieA, method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: Buffer.from(encryptedAttachment.ciphertext)
  });
  assert.equal(uploadedAttachment.response.status, 201);
  const attachmentPayload = {
    type: 'audio', text: '',
    attachment: { id: uploadedAttachment.payload.media.id, iv: encryptedAttachment.iv, mime: 'audio/webm', name: 'голосовое.webm', kind: 'audio' }
  };
  const attachmentEnvelope = await secure.encryptPayload(
    aliceIdentity.privateKey, bobIdentity.publicKey, a.payload.user.id, b.payload.user.id, attachmentPayload
  );
  const attachmentMessage = await request('/api/messages', {
    cookie: cookieA, method: 'POST',
    body: { recipientId: b.payload.user.id, ...attachmentEnvelope, attachmentId: uploadedAttachment.payload.media.id }
  });
  assert.equal(attachmentMessage.response.status, 201);
  const inboxAfterAttachment = await request(`/api/messages/${a.payload.user.id}`, { cookie: cookieB });
  assert.equal(inboxAfterAttachment.payload.messages.length, 2);
  const receivedEnvelope = inboxAfterAttachment.payload.messages[1];
  const receivedPayload = await secure.decryptPayload(
    bobIdentity.privateKey, aliceIdentity.publicKey, b.payload.user.id, a.payload.user.id, receivedEnvelope.iv, receivedEnvelope.ciphertext
  );
  assert.deepEqual(receivedPayload, attachmentPayload);
  const attachmentDownload = await request(`/api/media/${uploadedAttachment.payload.media.id}`, { cookie: cookieB });
  assert.equal(attachmentDownload.response.status, 200);
  const storedEncryptedBytes = Buffer.from(application.store.getMedia(uploadedAttachment.payload.media.id, b.payload.user.id).data);
  assert.deepEqual(storedEncryptedBytes, Buffer.from(encryptedAttachment.ciphertext));
  assert.notDeepEqual(storedEncryptedBytes, plainAttachment);

  const chats = await request('/api/chats', { cookie: cookieB });
  assert.equal(chats.payload.chats.length, 1);
  assert.equal(chats.payload.chats[0].peer.username, 'anna_p');

  const login = await request('/api/auth/login', {
    method: 'POST', body: { login: 'ANNA_P', password: 'A-strong-password-482!' }
  });
  assert.equal(login.response.status, 200);
  assert.equal(login.payload.user.id, a.payload.user.id);
  const wrongPassword = await request('/api/auth/login', {
    method: 'POST', body: { login: 'anna_p', password: 'not-the-password' }
  });
  assert.equal(wrongPassword.response.status, 401);

  const logout = await request('/api/auth/logout', { cookie: cookieB, method: 'POST', body: {} });
  assert.equal(logout.response.status, 200);
  const afterLogout = await request('/api/chats', { cookie: cookieB });
  assert.equal(afterLogout.response.status, 401);
});

test('clips, posts, comments, likes and protected media reject invalid input', async (t) => {
  const { request } = await createTestApplication(t);
  const account = await request('/api/auth/register', { method: 'POST', body: registration('Ольга Тестова', 'olga_t', 'olga@example.test', 41) });
  assert.equal(account.response.status, 201);
  const cookie = cookieFrom(account.response);

  const empty = await request('/api/posts', { cookie, method: 'POST', body: {} });
  assert.equal(empty.response.status, 400);
  assert.equal(empty.payload.error.code, 'EMPTY_POST');

  const createdPost = await request('/api/posts', { cookie, method: 'POST', body: { content: '<img src=x onerror=alert(1)>' } });
  assert.equal(createdPost.response.status, 201);
  const postId = createdPost.payload.post.id;
  const comment = await request(`/api/posts/${postId}/comments`, { cookie, method: 'POST', body: { content: '<script>alert(1)</script>' } });
  assert.equal(comment.response.status, 201);
  const postList = await request('/api/posts', { cookie });
  assert.equal(postList.payload.posts[0].comments[0].content, '<script>alert(1)</script>');
  assert.equal((await request(`/api/posts/${postId}/like`, { cookie, method: 'POST', body: {} })).payload.liked, true);
  assert.equal((await request(`/api/posts/${postId}/like`, { cookie, method: 'POST', body: {} })).payload.liked, false);

  const fakeImage = await request('/api/media', {
    cookie, method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', 'X-Media-Kind': 'image' },
    body: new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
  });
  assert.equal(fakeImage.response.status, 415);
  assert.equal(fakeImage.payload.error.code, 'INVALID_FILE_SIGNATURE');

  const clips = await request('/api/clips', { cookie });
  assert.deepEqual(clips.payload.clips, []);
  const audioUpload = await request('/api/media', {
    cookie, method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', 'X-Media-Kind': 'audio', 'X-File-Name': 'sample.mp3' },
    body: Buffer.concat([Buffer.from('ID3'), Buffer.alloc(12)])
  });
  assert.equal(audioUpload.response.status, 201);
  const track = await request('/api/tracks', {
    cookie, method: 'POST',
    body: { title: 'Первый трек', artist: 'Автор', mediaId: audioUpload.payload.media.id }
  });
  assert.equal(track.response.status, 201);
  assert.equal((await request(`/api/tracks/${track.payload.track.id}/favorite`, { cookie, method: 'POST', body: {} })).payload.favorite, true);
  assert.equal((await request('/api/tracks', { cookie })).payload.tracks[0].favorite, true);

  const videoUpload = await request('/api/media', {
    cookie, method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', 'X-Media-Kind': 'video', 'X-File-Name': 'sample.mp4' },
    body: Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(16)])
  });
  assert.equal(videoUpload.response.status, 201);
  const clip = await request('/api/clips', {
    cookie, method: 'POST', body: { caption: 'Короткое видео', mediaId: videoUpload.payload.media.id }
  });
  assert.equal(clip.response.status, 201);
  assert.equal((await request(`/api/clips/${clip.payload.clip.id}/like`, { cookie, method: 'POST', body: {} })).payload.liked, true);
  const clipComment = await request(`/api/clips/${clip.payload.clip.id}/comments`, {
    cookie, method: 'POST', body: { content: 'Первый комментарий' }
  });
  assert.equal(clipComment.response.status, 201);
  const clipList = await request('/api/clips', { cookie });
  assert.equal(clipList.payload.clips[0].likes, 1);
  assert.equal(clipList.payload.clips[0].comments[0].content, 'Первый комментарий');
});

test('registration requires city and valid birth date', async (t) => {
  const { request } = await createTestApplication(t);
  for (const body of [
    { ...registration('Город пропущен', 'no_city', 'no-city@example.test', 81), city: '' },
    { ...registration('Дата пропущена', 'no_birth', 'no-birth@example.test', 82), birthDate: '' },
    { ...registration('Дата некорректна', 'bad_birth', 'bad-birth@example.test', 83), birthDate: '1992-02-30' }
  ]) {
    const response = await request('/api/auth/register', { method: 'POST', body });
    assert.equal(response.response.status, 400);
    assert.equal(response.payload.error.code, 'INVALID_REGISTRATION');
    assert.match(response.payload.error.message, /город|дату рождения/i);
  }
  const valid = await request('/api/auth/register', {
    method: 'POST', body: registration('Анна Обязательная', 'anna_required', 'anna-required@example.test', 84)
  });
  assert.equal(valid.response.status, 201);
  assert.equal(valid.payload.user.city, 'Ростов-на-Дону');
  assert.equal(valid.payload.user.birthDate, '1992-06-14');
});

test('profile fields are validated, searchable and editable; post actions enforce ownership', async (t) => {
  const { application, request } = await createTestApplication(t);
  const author = await request('/api/auth/register', {
    method: 'POST', body: {
      ...registration('Мария Ковалева', 'maria_k', 'maria@example.test', 61),
      bio: 'Люблю прогулки и книги', city: 'Ростов-на-Дону', birthDate: '1992-06-14',
      education: 'Южный федеральный университет', work: 'Инженер', interests: 'Книги, музыка'
    }
  });
  assert.equal(author.response.status, 201);
  const authorCookie = cookieFrom(author.response);
  assert.equal(author.payload.user.city, 'Ростов-на-Дону');
  assert.equal(author.payload.user.birthDate, '1992-06-14');
  assert.equal(author.payload.user.education, 'Южный федеральный университет');

  const viewer = await request('/api/auth/register', {
    method: 'POST', body: { ...registration('Пётр Тестов', 'petr_t', 'petr@example.test', 71), city: 'Ростов' }
  });
  assert.equal(viewer.response.status, 201);
  const viewerCookie = cookieFrom(viewer.response);
  for (const query of ['@maria_k', 'Ростов', 'федеральный', 'Инженер']) {
    const results = await request(`/api/users?q=${encodeURIComponent(query)}`, { cookie: viewerCookie });
    assert.equal(results.response.status, 200);
    assert.deepEqual(results.payload.users.map((user) => user.username), ['maria_k']);
  }
  for (const [field, value] of [
    ['firstName', 'МАР'], ['lastName', 'КОВ'], ['username', '@MARIA_K'], ['city', 'РОСТОВ'],
    ['education', 'ФЕДЕРАЛЬНЫЙ'], ['work', 'ИНЖЕНЕР']
  ]) {
    const results = await request(`/api/users?${field}=${encodeURIComponent(value)}`, { cookie: viewerCookie });
    assert.equal(results.response.status, 200);
    assert.deepEqual(results.payload.users.map((user) => user.username), ['maria_k'], `structured ${field} filter`);
  }
  const longCitySearch = await request('/api/users?city=%D0%A0%D0%BE%D1%81%D1%82%D0%BE%D0%B2-%D0%BD%D0%B0-%D0%94%D0%BE%D0%BD%D1%83', { cookie: authorCookie });
  assert.deepEqual(longCitySearch.payload.users.map((user) => user.username), ['petr_t']);
  const combinedFilters = await request('/api/users?firstName=%D0%9C%D0%B0%D1%80&lastName=%D0%9A%D0%BE%D0%B2&work=%D0%B8%D0%BD%D0%B6%D0%B5%D0%BD', { cookie: viewerCookie });
  assert.deepEqual(combinedFilters.payload.users.map((user) => user.username), ['maria_k']);
  const unrelatedSurname = await request('/api/users?lastName=%D0%9C%D0%B0%D1%80%D0%B8%D1%8F', { cookie: viewerCookie });
  assert.deepEqual(unrelatedSurname.payload.users, []);

  const updated = await request('/api/profile', {
    cookie: authorCookie, method: 'PATCH', body: {
      bio: '<b>текст, а не HTML</b>', city: 'Казань', birthDate: '1992-06-14',
      education: 'КФУ', work: 'Архитектор', interests: 'Бег и театр', status: 'На связи'
    }
  });
  assert.equal(updated.response.status, 200);
  assert.equal(updated.payload.user.bio, '<b>текст, а не HTML</b>');
  assert.equal(updated.payload.user.city, 'Казань');
  assert.equal(updated.payload.user.status, 'На связи');
  assert.equal((await request('/api/users?q=%D0%9A%D0%B0%D0%B7%D0%B0%D0%BD%D1%8C', { cookie: viewerCookie })).payload.users[0].city, 'Казань');
  const tooLong = await request('/api/profile', { cookie: authorCookie, method: 'PATCH', body: { bio: 'x'.repeat(601) } });
  assert.equal(tooLong.response.status, 400);
  assert.equal(tooLong.payload.error.code, 'INVALID_PROFILE');
  const nonText = await request('/api/profile', { cookie: authorCookie, method: 'PATCH', body: { bio: ['not text'] } });
  assert.equal(nonText.response.status, 400);
  const invalidDate = await request('/api/profile', { cookie: authorCookie, method: 'PATCH', body: { birthDate: '1992-02-30' } });
  assert.equal(invalidDate.response.status, 400);

  const postImage = await request('/api/media', {
    cookie: authorCookie, method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', 'X-Media-Kind': 'image' },
    body: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0])
  });
  assert.equal(postImage.response.status, 201);
  const mediaId = postImage.payload.media.id;
  const created = await request('/api/posts', { cookie: authorCookie, method: 'POST', body: { content: 'Исходная запись', mediaId } });
  assert.equal(created.response.status, 201);
  const postId = created.payload.post.id;
  const feed = await request('/api/posts', { cookie: viewerCookie });
  assert.equal(feed.payload.posts[0].id, postId);

  const forbiddenEdit = await request(`/api/posts/${postId}`, { cookie: viewerCookie, method: 'PATCH', body: { content: 'Чужое изменение' } });
  assert.equal(forbiddenEdit.response.status, 403);
  const edited = await request(`/api/posts/${postId}`, { cookie: authorCookie, method: 'PATCH', body: { content: '<script>обычный текст</script>' } });
  assert.equal(edited.response.status, 200);
  assert.equal(edited.payload.post.content, '<script>обычный текст</script>');
  const comment = await request(`/api/posts/${postId}/comments`, { cookie: viewerCookie, method: 'POST', body: { content: 'Комментарий останется текстом' } });
  assert.equal(comment.response.status, 201);

  const report = await request(`/api/posts/${postId}/report`, { cookie: viewerCookie, method: 'POST', body: { reason: 'Проверить публикацию' } });
  assert.equal(report.response.status, 201);
  assert.equal(application.store.db.prepare('SELECT reason FROM post_reports WHERE post_id=?').get(postId).reason, 'Проверить публикацию');
  const duplicateReport = await request(`/api/posts/${postId}/report`, { cookie: viewerCookie, method: 'POST', body: { reason: 'Повтор' } });
  assert.equal(duplicateReport.response.status, 200);
  assert.equal(duplicateReport.payload.duplicate, true);
  const hidden = await request(`/api/posts/${postId}/hide`, { cookie: viewerCookie, method: 'POST', body: {} });
  assert.equal(hidden.response.status, 200);
  assert.deepEqual((await request('/api/posts', { cookie: viewerCookie })).payload.posts, []);
  assert.equal((await request('/api/posts', { cookie: authorCookie })).payload.posts[0].id, postId);

  const forbiddenDelete = await request(`/api/posts/${postId}`, { cookie: viewerCookie, method: 'DELETE' });
  assert.equal(forbiddenDelete.response.status, 403);
  const deleted = await request(`/api/posts/${postId}`, { cookie: authorCookie, method: 'DELETE' });
  assert.equal(deleted.response.status, 200);
  assert.equal(application.store.db.prepare('SELECT 1 FROM posts WHERE id=?').get(postId), undefined);
  assert.equal(application.store.db.prepare('SELECT 1 FROM comments WHERE post_id=?').get(postId), undefined);
  assert.equal(application.store.db.prepare('SELECT 1 FROM media WHERE id=?').get(mediaId), undefined);
});

test('existing SQLite user tables receive an idempotent profile/search migration', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'pulse-profile-migration-'));
  const filename = path.join(directory, 'legacy.sqlite');
  const legacy = new DatabaseSync(filename);
  legacy.exec(`
    CREATE TABLE users (
      id TEXT PRIMARY KEY, full_name TEXT NOT NULL, username TEXT NOT NULL COLLATE NOCASE UNIQUE,
      login TEXT NOT NULL COLLATE NOCASE UNIQUE, password_salt TEXT NOT NULL, password_hash TEXT NOT NULL,
      password_iterations INTEGER NOT NULL, public_key TEXT NOT NULL, key_backup TEXT NOT NULL,
      avatar_media_id TEXT, status TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL
    );
    INSERT INTO users(id,full_name,username,login,password_salt,password_hash,password_iterations,public_key,key_backup,status,created_at)
      VALUES('legacy-id','Legacy Person','legacy_user','legacy@example.test','salt','hash',310000,'{}','{}','Старый статус',1);
  `);
  legacy.close();

  let store;
  try {
    store = createStore(filename);
    const expectedColumns = ['search_text', 'bio', 'city', 'birth_date', 'education', 'work', 'interests'];
    const columns = store.db.prepare('PRAGMA table_info(users)').all().map((column) => column.name);
    for (const column of expectedColumns) assert.ok(columns.includes(column), `missing migrated column ${column}`);
    const profile = store.getProfile('legacy-id');
    assert.equal(profile.bio, '');
    assert.equal(profile.city, '');
    assert.equal(profile.status, 'Старый статус');
    assert.deepEqual(store.searchUsers('legacy_user', 'someone-else', new Set()).map((user) => user.username), ['legacy_user']);
    store.close(); store = null;

    const reopened = createStore(filename);
    try {
      assert.equal(reopened.getProfile('legacy-id').interests, '');
      assert.deepEqual(reopened.searchUsers('legacy', 'someone-else', new Set()).map((user) => user.id), ['legacy-id']);
    } finally { reopened.close(); }
  } finally {
    store?.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('same-origin guard and cookie session protect the API', async (t) => {
  const { request } = await createTestApplication(t);
  const denied = await request('/api/meta', { headers: { Origin: 'https://attacker.example' } });
  assert.equal(denied.response.status, 403);
  const crossSite = await request('/api/meta', { headers: { 'Sec-Fetch-Site': 'cross-site' } });
  assert.equal(crossSite.response.status, 403);
  const anonymous = await request('/api/users');
  assert.equal(anonymous.response.status, 401);
  const meta = await request('/api/meta');
  assert.deepEqual(meta.payload, { hasAccounts: false });
});
