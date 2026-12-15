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
  birthDate: '1992-06-14',
  gender: 'female'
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
  const clientMessageId = crypto.randomUUID();
  const messageBody = { recipientId: b.payload.user.id, iv, ciphertext, clientMessageId };
  const sent = await request('/api/messages', { cookie: cookieA, method: 'POST', body: messageBody });
  assert.equal(sent.response.status, 201);
  assert.equal(sent.payload.message.ciphertext, ciphertext);
  const retried = await request('/api/messages', { cookie: cookieA, method: 'POST', body: messageBody });
  assert.equal(retried.response.status, 200);
  assert.equal(retried.payload.duplicate, true);
  assert.equal(retried.payload.message.id, sent.payload.message.id);
  const reusedId = await request('/api/messages', {
    cookie: cookieA, method: 'POST',
    body: { ...messageBody, ciphertext: `${ciphertext.slice(0, -1)}${ciphertext.endsWith('A') ? 'B' : 'A'}` }
  });
  assert.equal(reusedId.response.status, 400);
  assert.equal(reusedId.payload.error.code, 'INVALID_MESSAGE');
  assert.equal(application.store.db.prepare('SELECT COUNT(*) AS count FROM messages').get().count, 1);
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
  const invalidReceipt = await request(`/api/messages/${a.payload.user.id}/delivered`, {
    cookie: cookieB, method: 'POST', body: { messageIds: [] }
  });
  assert.equal(invalidReceipt.response.status, 400);
  const wrongDirection = await request(`/api/messages/${b.payload.user.id}/read`, {
    cookie: cookieA, method: 'POST', body: { messageIds: inboxAfterAttachment.payload.messages.map((message) => message.id) }
  });
  assert.deepEqual(wrongDirection.payload.messageIds, []);
  const delivered = await request(`/api/messages/${a.payload.user.id}/delivered`, {
    cookie: cookieB, method: 'POST', body: { messageIds: inboxAfterAttachment.payload.messages.map((message) => message.id) }
  });
  assert.equal(delivered.response.status, 200);
  assert.equal(delivered.payload.messageIds.length, 2);
  assert.ok(delivered.payload.deliveredAt);
  const unreadChats = await request('/api/chats', { cookie: cookieA });
  assert.ok(unreadChats.payload.chats[0].lastMessage.deliveredAt);
  assert.equal(unreadChats.payload.chats[0].lastMessage.readAt, null);
  const read = await request(`/api/messages/${a.payload.user.id}/read`, {
    cookie: cookieB, method: 'POST', body: { messageIds: inboxAfterAttachment.payload.messages.map((message) => message.id) }
  });
  assert.equal(read.response.status, 200);
  assert.equal(read.payload.messageIds.length, 2);
  assert.ok(read.payload.readAt);
  const readChats = await request('/api/chats', { cookie: cookieA });
  assert.ok(readChats.payload.chats[0].lastMessage.readAt);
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

test('global search covers people, posts, music and clips without leaking private profiles or auto-posting media', async (t) => {
  const { request } = await createTestApplication(t);
  const owner = await request('/api/auth/register', { method: 'POST', body: registration('Aurora Creator', 'aurora_creator', 'aurora-owner@example.test', 61) });
  const viewer = await request('/api/auth/register', { method: 'POST', body: registration('Search Viewer', 'search_viewer', 'search-viewer@example.test', 62) });
  const hidden = await request('/api/auth/register', {
    method: 'POST', body: { ...registration('Aurora Hidden', 'aurora_hidden', 'aurora-hidden@example.test', 63), profileVisibility: 'private' }
  });
  const ownerCookie = cookieFrom(owner.response); const viewerCookie = cookieFrom(viewer.response); const hiddenCookie = cookieFrom(hidden.response);

  const audioUpload = await request('/api/media', {
    cookie: ownerCookie, method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', 'X-Media-Kind': 'audio', 'X-File-Name': 'aurora.mp3' },
    body: Buffer.concat([Buffer.from('ID3'), Buffer.alloc(12)])
  });
  const track = await request('/api/tracks', {
    cookie: ownerCookie, method: 'POST', body: { title: 'Aurora signal', artist: 'Pulse Ensemble', mediaId: audioUpload.payload.media.id }
  });
  assert.equal(track.response.status, 201);

  const videoUpload = await request('/api/media', {
    cookie: ownerCookie, method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', 'X-Media-Kind': 'video', 'X-File-Name': 'aurora.mp4' },
    body: Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(16)])
  });
  const clip = await request('/api/clips', {
    cookie: ownerCookie, method: 'POST', body: { caption: 'Aurora short film', mediaId: videoUpload.payload.media.id }
  });
  assert.equal(clip.response.status, 201);

  const hiddenAudioUpload = await request('/api/media', {
    cookie: hiddenCookie, method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', 'X-Media-Kind': 'audio', 'X-File-Name': 'aurora-private.mp3' },
    body: Buffer.concat([Buffer.from('ID3'), Buffer.alloc(12)])
  });
  const hiddenTrack = await request('/api/tracks', {
    cookie: hiddenCookie, method: 'POST', body: { title: 'Aurora private melody', artist: 'Hidden Artist', mediaId: hiddenAudioUpload.payload.media.id }
  });
  assert.equal(hiddenTrack.response.status, 201);
  const hiddenVideoUpload = await request('/api/media', {
    cookie: hiddenCookie, method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', 'X-Media-Kind': 'video', 'X-File-Name': 'aurora-private.mp4' },
    body: Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(16)])
  });
  const hiddenClip = await request('/api/clips', {
    cookie: hiddenCookie, method: 'POST', body: { caption: 'Aurora private short film', mediaId: hiddenVideoUpload.payload.media.id }
  });
  assert.equal(hiddenClip.response.status, 201);
  assert.deepEqual((await request('/api/posts?mine=1', { cookie: ownerCookie })).payload.posts, [], 'track and clip uploads must not create feed posts');

  const publicPost = await request('/api/posts', { cookie: ownerCookie, method: 'POST', body: { content: 'A quiet Aurora night.' } });
  const privatePost = await request('/api/posts', { cookie: hiddenCookie, method: 'POST', body: { content: 'Aurora secret note.' } });
  assert.equal(publicPost.response.status, 201); assert.equal(privatePost.response.status, 201);
  const search = await request('/api/search?q=aurora', { cookie: viewerCookie });
  assert.equal(search.response.status, 200);
  assert.deepEqual(search.payload.results.people.map((user) => user.id), [owner.payload.user.id]);
  assert.deepEqual(search.payload.results.posts.map((post) => post.id), [publicPost.payload.post.id]);
  assert.deepEqual(search.payload.results.music.map((item) => item.id), [track.payload.track.id]);
  assert.deepEqual(search.payload.results.clips.map((item) => item.id), [clip.payload.clip.id]);
  assert.deepEqual((await request('/api/tracks', { cookie: viewerCookie })).payload.tracks.map((item) => item.id), [track.payload.track.id], 'media filters only receive tracks visible to the viewer');
  assert.deepEqual((await request('/api/clips', { cookie: viewerCookie })).payload.clips.map((item) => item.id), [clip.payload.clip.id], 'media filters only receive clips visible to the viewer');
  assert.deepEqual(search.payload.results.people.map((user) => user.id).includes(hidden.payload.user.id), false);
  const empty = await request('/api/search?q=not-a-match', { cookie: viewerCookie });
  assert.deepEqual(empty.payload.results, { people: [], posts: [], music: [], clips: [] });
});

test('registration validates required profile fields and 32-character name limits', async (t) => {
  const { request } = await createTestApplication(t);
  for (const body of [
    { ...registration('Город пропущен', 'no_city', 'no-city@example.test', 81), city: '' },
    { ...registration('Дата пропущена', 'no_birth', 'no-birth@example.test', 82), birthDate: '' },
    { ...registration('Дата некорректна', 'bad_birth', 'bad-birth@example.test', 83), birthDate: '1992-02-30' },
    { ...registration('Пол пропущен', 'no_gender', 'no-gender@example.test', 85), gender: '' },
    { ...registration('Имя превышает лимит', 'long_first', 'long-first@example.test', 86), firstName: 'А'.repeat(33), lastName: 'Петрова' },
    { ...registration('Фамилия превышает лимит', 'long_last', 'long-last@example.test', 87), firstName: 'Анна', lastName: 'Б'.repeat(33) },
    registration(`${'А'.repeat(33)} Петрова`, 'legacy_long_name', 'legacy-long@example.test', 88)
  ]) {
    const response = await request('/api/auth/register', { method: 'POST', body });
    assert.equal(response.response.status, 400);
    assert.equal(response.payload.error.code, 'INVALID_REGISTRATION');
    assert.match(response.payload.error.message, /город|дату рождения|пол|имя|фамилия/i);
  }
  const nameBoundary = await request('/api/auth/register', {
    method: 'POST', body: {
      ...registration('Граничное Имя', 'name_boundary', 'name-boundary@example.test', 89),
      firstName: 'А'.repeat(32), lastName: 'Б'.repeat(32)
    }
  });
  assert.equal(nameBoundary.response.status, 201);
  assert.equal(nameBoundary.payload.user.fullName, `${'А'.repeat(32)} ${'Б'.repeat(32)}`);
  const valid = await request('/api/auth/register', {
    method: 'POST', body: registration('Анна Обязательная', 'anna_required', 'anna-required@example.test', 84)
  });
  assert.equal(valid.response.status, 201);
  assert.equal(valid.payload.user.city, 'Ростов-на-Дону');
  assert.equal(valid.payload.user.birthDate, '1992-06-14');
  assert.equal(valid.payload.user.gender, 'female');
  assert.equal(valid.payload.user.messagePrivacy, 'everyone');
  assert.equal(valid.payload.user.profileVisibility, 'public');
});

test('profile fields are validated, searchable and editable; post actions enforce ownership', async (t) => {
  const { application, request } = await createTestApplication(t);
  const author = await request('/api/auth/register', {
    method: 'POST', body: {
      ...registration('Мария Ковалева', 'maria_k', 'maria@example.test', 61),
      bio: 'Люблю прогулки и книги', city: 'Ростов-на-Дону', birthDate: '1992-06-14',
      gender: 'female', school: 'МБОУ СОШ № 12', education: 'Южный федеральный университет',
      work: 'Инженер', interests: 'Книги, музыка'
    }
  });
  assert.equal(author.response.status, 201);
  const authorCookie = cookieFrom(author.response);
  assert.equal(author.payload.user.city, 'Ростов-на-Дону');
  assert.equal(author.payload.user.birthDate, '1992-06-14');
  assert.equal(author.payload.user.gender, 'female');
  assert.equal(author.payload.user.school, 'МБОУ СОШ № 12');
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
    ['gender', 'female'], ['school', 'СОШ № 12'], ['education', 'ФЕДЕРАЛЬНЫЙ'], ['work', 'ИНЖЕНЕР']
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
      bio: '<b>текст, а не HTML</b>', city: 'Казань', birthDate: '1992-06-14', gender: 'male',
      school: 'Лицей № 3', education: 'КФУ', work: 'Архитектор', interests: 'Бег и театр', status: 'На связи',
      messagePrivacy: 'friends', profileVisibility: 'public'
    }
  });
  assert.equal(updated.response.status, 200);
  assert.equal(updated.payload.user.bio, '<b>текст, а не HTML</b>');
  assert.equal(updated.payload.user.city, 'Казань');
  assert.equal(updated.payload.user.gender, 'male');
  assert.equal(updated.payload.user.school, 'Лицей № 3');
  assert.equal(updated.payload.user.messagePrivacy, 'friends');
  assert.equal(updated.payload.user.status, 'На связи');
  const statusBoundary = await request('/api/profile', { cookie: authorCookie, method: 'PATCH', body: { status: 'п'.repeat(50) } });
  assert.equal(statusBoundary.response.status, 200);
  assert.equal(statusBoundary.payload.user.status.length, 50);
  const statusTooLong = await request('/api/profile', { cookie: authorCookie, method: 'PATCH', body: { status: 'п'.repeat(51) } });
  assert.equal(statusTooLong.response.status, 400);
  assert.equal(statusTooLong.payload.error.code, 'INVALID_PROFILE');
  assert.equal((await request('/api/session', { cookie: authorCookie })).payload.user.status.length, 50);
  assert.equal((await request('/api/users?q=%D0%9A%D0%B0%D0%B7%D0%B0%D0%BD%D1%8C', { cookie: viewerCookie })).payload.users[0].city, 'Казань');
  assert.equal((await request('/api/users?q=%D0%9B%D0%B8%D1%86%D0%B5%D0%B9', { cookie: viewerCookie })).payload.users[0].school, 'Лицей № 3');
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

test('friend requests, mutual acceptance and friendship removal persist in SQLite', async (t) => {
  const { application, request } = await createTestApplication(t);
  const alice = await request('/api/auth/register', { method: 'POST', body: registration('Анна Другова', 'anna_friend', 'friend-a@example.test', 91) });
  const bob = await request('/api/auth/register', { method: 'POST', body: registration('Борис Другов', 'boris_friend', 'friend-b@example.test', 92) });
  const carol = await request('/api/auth/register', { method: 'POST', body: registration('Вера Другова', 'vera_friend', 'friend-c@example.test', 93) });
  const cookieAlice = cookieFrom(alice.response); const cookieBob = cookieFrom(bob.response); const cookieCarol = cookieFrom(carol.response);

  const first = await request(`/api/friends/${bob.payload.user.id}/request`, { cookie: cookieAlice, method: 'POST', body: {} });
  assert.equal(first.response.status, 201);
  assert.equal(first.payload.status, 'pending-outgoing');
  const duplicate = await request(`/api/friends/${bob.payload.user.id}/request`, { cookie: cookieAlice, method: 'POST', body: {} });
  assert.equal(duplicate.response.status, 200);
  assert.equal(application.store.db.prepare('SELECT COUNT(*) AS count FROM friendships').get().count, 1);

  const bobFriendsBeforeAccepting = await request('/api/friends', { cookie: cookieBob });
  assert.deepEqual(bobFriendsBeforeAccepting.payload.incomingRequests.map((user) => user.id), [alice.payload.user.id]);
  assert.equal(bobFriendsBeforeAccepting.payload.users.find((user) => user.id === alice.payload.user.id).friendshipStatus, 'pending-incoming');
  const mutual = await request(`/api/friends/${alice.payload.user.id}/request`, { cookie: cookieBob, method: 'POST', body: {} });
  assert.equal(mutual.response.status, 200);
  assert.equal(mutual.payload.status, 'accepted');
  assert.equal((await request('/api/friends', { cookie: cookieAlice })).payload.friends[0].id, bob.payload.user.id);

  const declinedRequest = await request(`/api/friends/${carol.payload.user.id}/request`, { cookie: cookieBob, method: 'POST', body: {} });
  assert.equal(declinedRequest.payload.status, 'pending-outgoing');
  const declined = await request(`/api/friends/${bob.payload.user.id}`, { cookie: cookieCarol, method: 'DELETE' });
  assert.equal(declined.response.status, 200);
  assert.deepEqual((await request('/api/friends', { cookie: cookieCarol })).payload.incomingRequests, []);

  const carolRequest = await request(`/api/friends/${carol.payload.user.id}/request`, { cookie: cookieAlice, method: 'POST', body: {} });
  assert.equal(carolRequest.payload.status, 'pending-outgoing');
  const accepted = await request(`/api/friends/${alice.payload.user.id}/accept`, { cookie: cookieCarol, method: 'POST', body: {} });
  assert.equal(accepted.response.status, 200);
  assert.equal(accepted.payload.status, 'accepted');
  assert.equal(application.store.db.prepare("SELECT COUNT(*) AS count FROM friendships WHERE status='accepted'").get().count, 2);

  const removed = await request(`/api/friends/${bob.payload.user.id}`, { cookie: cookieAlice, method: 'DELETE' });
  assert.equal(removed.response.status, 200);
  assert.equal((await request('/api/friends', { cookie: cookieAlice })).payload.friends.map((user) => user.id).includes(bob.payload.user.id), false);
  assert.equal(application.store.db.prepare('SELECT 1 FROM friendships WHERE user_a_id=? OR user_b_id=?').get(bob.payload.user.id, bob.payload.user.id), undefined);
});

test('profile privacy is persisted, hides private profiles and blocks messages server-side', async (t) => {
  const { application, request } = await createTestApplication(t);
  const sender = await request('/api/auth/register', { method: 'POST', body: registration('Ирина Сообщаева', 'irina_sender', 'privacy-a@example.test', 101) });
  const recipient = await request('/api/auth/register', { method: 'POST', body: { ...registration('Павел Закрытый', 'pavel_private', 'privacy-b@example.test', 102), bio: 'Личная анкета', school: 'Школа № 8' } });
  const senderCookie = cookieFrom(sender.response); const recipientCookie = cookieFrom(recipient.response);

  const privateSettings = await request('/api/profile', {
    cookie: recipientCookie, method: 'PATCH', body: { messagePrivacy: 'friends', profileVisibility: 'friends' }
  });
  assert.equal(privateSettings.response.status, 200);
  assert.equal(privateSettings.payload.user.messagePrivacy, 'friends');
  assert.equal(privateSettings.payload.user.profileVisibility, 'friends');
  const privatePost = await request('/api/posts', {
    cookie: recipientCookie, method: 'POST', body: { content: 'Публикация только для друзей.' }
  });
  assert.equal(privatePost.response.status, 201);
  assert.deepEqual((await request('/api/posts', { cookie: senderCookie })).payload.posts, []);
  assert.equal((await request('/api/posts?mine=1', { cookie: recipientCookie })).payload.posts[0].id, privatePost.payload.post.id);
  assert.deepEqual((await request('/api/users', { cookie: senderCookie })).payload.users, []);
  const hiddenProfile = await request(`/api/users/${recipient.payload.user.id}`, { cookie: senderCookie });
  assert.equal(hiddenProfile.response.status, 404);

  const envelope = { iv: 'AAAAAAAAAAAAAAAA', ciphertext: 'AAAAAAAAAAAAAAAAAAAAAA' };
  const blocked = await request('/api/messages', {
    cookie: senderCookie, method: 'POST', body: { recipientId: recipient.payload.user.id, ...envelope }
  });
  assert.equal(blocked.response.status, 403);
  assert.equal(blocked.payload.error.code, 'MESSAGING_RESTRICTED');
  const redactedConversation = await request(`/api/messages/${recipient.payload.user.id}`, { cookie: senderCookie });
  assert.equal(redactedConversation.payload.canSend, false);
  assert.equal(redactedConversation.payload.peer.bio, '');

  const incoming = await request(`/api/friends/${recipient.payload.user.id}/request`, { cookie: senderCookie, method: 'POST', body: {} });
  assert.equal(incoming.payload.status, 'pending-outgoing');
  const friendRequest = await request('/api/friends', { cookie: recipientCookie });
  assert.equal(friendRequest.payload.incomingRequests[0].id, sender.payload.user.id);
  assert.equal(friendRequest.payload.incomingRequests[0].bio, '');
  const accepted = await request(`/api/friends/${sender.payload.user.id}/accept`, { cookie: recipientCookie, method: 'POST', body: {} });
  assert.equal(accepted.response.status, 200);

  const visibleProfile = await request(`/api/users/${recipient.payload.user.id}`, { cookie: senderCookie });
  assert.equal(visibleProfile.response.status, 200);
  assert.equal(visibleProfile.payload.user.bio, 'Личная анкета');
  assert.equal(visibleProfile.payload.user.school, 'Школа № 8');
  assert.equal(visibleProfile.payload.user.canMessage, true);
  assert.deepEqual((await request('/api/posts', { cookie: senderCookie })).payload.posts.map((post) => post.id), [privatePost.payload.post.id]);
  const allowed = await request('/api/messages', {
    cookie: senderCookie, method: 'POST', body: { recipientId: recipient.payload.user.id, ...envelope, clientMessageId: crypto.randomUUID() }
  });
  assert.equal(allowed.response.status, 201);

  const nobody = await request('/api/profile', { cookie: recipientCookie, method: 'PATCH', body: { messagePrivacy: 'nobody' } });
  assert.equal(nobody.response.status, 200);
  assert.equal((await request('/api/session', { cookie: recipientCookie })).payload.user.messagePrivacy, 'nobody');
  const blockedAfterPrivacyChange = await request('/api/messages', {
    cookie: senderCookie, method: 'POST', body: { recipientId: recipient.payload.user.id, ...envelope, clientMessageId: crypto.randomUUID() }
  });
  assert.equal(blockedAfterPrivacyChange.response.status, 403);
  assert.equal((await request(`/api/messages/${recipient.payload.user.id}`, { cookie: senderCookie })).payload.canSend, false);
  const invalidPrivacy = await request('/api/profile', { cookie: recipientCookie, method: 'PATCH', body: { messagePrivacy: 'anyone' } });
  assert.equal(invalidPrivacy.response.status, 400);
  const friendshipRemoved = await request(`/api/friends/${recipient.payload.user.id}`, { cookie: senderCookie, method: 'DELETE' });
  assert.equal(friendshipRemoved.response.status, 200);
  assert.deepEqual((await request('/api/posts', { cookie: senderCookie })).payload.posts, []);
  assert.equal((await request(`/api/users/${recipient.payload.user.id}`, { cookie: senderCookie })).response.status, 404);
  assert.equal(application.store.db.prepare('SELECT COUNT(*) AS count FROM messages').get().count, 1);
});

test('local autocomplete references include Russian cities, regions, abbreviations and DGTU branches', async () => {
  const cities = JSON.parse(await readFile(path.join(__dirname, '..', 'public', 'data', 'russian-cities.json'), 'utf8'));
  const institutions = JSON.parse(await readFile(path.join(__dirname, '..', 'public', 'data', 'institutions.json'), 'utf8'));
  assert.ok(cities.length > 1_000);
  assert.ok(cities.every((item) => item.name && item.region));
  assert.ok(cities.some((item) => item.name === 'Ростов-на-Дону' && item.region === 'Ростовская область'));
  const dgtu = institutions.filter((item) => /ДГТУ/.test(`${item.name} ${(item.aliases || []).join(' ')}`));
  assert.ok(dgtu.some((item) => item.aliases.includes('ДГТУ')));
  assert.ok(dgtu.some((item) => item.name.includes('Азов')));
  assert.ok(dgtu.some((item) => item.name.includes('Шахтин')));
  assert.ok(institutions.some((item) => item.type === 'school' && item.aliases.includes('МБОУ СОШ')));
});

test('Pulse badge is assigned server-side only to registrations one through one hundred', async (t) => {
  const { application, request } = await createTestApplication(t);
  for (let index = 1; index <= 99; index++) {
    const seed = index % 200;
    application.store.createAccount({
      fullName: `Участник ${index}`, username: `seed_user_${index}`, login: `seed-${index}@example.test`,
      passwordSalt: 'salt', passwordHash: 'hash', passwordIterations: 310_000,
      publicKey: JSON.stringify(makePublicKey(seed)), keyBackup: JSON.stringify(makeKeyBackup(seed))
    });
  }

  const hundredth = await request('/api/auth/register', {
    method: 'POST', body: { ...registration('Юлия Десятая', 'user_100', 'user-100@example.test', 121), pulseVerified: false }
  });
  assert.equal(hundredth.response.status, 201);
  assert.equal(hundredth.payload.user.pulseVerified, true);
  const hundredthId = hundredth.payload.user.id;

  const hundredAndFirst = await request('/api/auth/register', {
    method: 'POST', body: { ...registration('Ирина Следующая', 'user_101', 'user-101@example.test', 131), pulseVerified: true }
  });
  assert.equal(hundredAndFirst.response.status, 201);
  assert.equal(hundredAndFirst.payload.user.pulseVerified, false);
  const cookie = cookieFrom(hundredAndFirst.response);
  const tamper = await request('/api/profile', {
    cookie, method: 'PATCH', body: { status: 'Проверяю защиту', pulseVerified: true }
  });
  assert.equal(tamper.response.status, 200);
  assert.equal(tamper.payload.user.pulseVerified, false);
  assert.equal(application.store.db.prepare('SELECT COUNT(*) AS count FROM users WHERE pulse_verified=1').get().count, 100);
  assert.equal(application.store.getProfile(hundredthId).pulseVerified, true);
  const search = await request('/api/users?q=user_100', { cookie });
  assert.equal(search.payload.users[0].pulseVerified, true);
  const friends = application.store.listFriends(hundredAndFirst.payload.user.id, new Set());
  assert.equal(friends.users.find((user) => user.id === hundredthId).pulseVerified, true);

  const post = application.store.createPost({ authorId: hundredthId, content: 'Запись с отметкой Pulse' });
  assert.equal(post.author.pulseVerified, true);
  application.store.addComment(post.id, hundredAndFirst.payload.user.id, 'Комментарий без отметки');
  assert.equal(application.store.listComments(post.id, hundredthId)[0].author.pulseVerified, false);

  const audioId = application.store.addMedia({ ownerId: hundredthId, kind: 'audio', mime: 'audio/mpeg', originalName: 'track.mp3', isPublic: true, data: Buffer.from('ID3') });
  application.store.createTrack({ ownerId: hundredthId, title: 'Первый ритм', artist: '', mediaId: audioId });
  assert.equal(application.store.listTracks(hundredAndFirst.payload.user.id)[0].ownerVerified, true);
  const videoId = application.store.addMedia({ ownerId: hundredthId, kind: 'video', mime: 'video/mp4', originalName: 'clip.mp4', isPublic: true, data: Buffer.from([0, 0, 0, 12]) });
  const clipId = application.store.createClip({ ownerId: hundredthId, caption: 'Ритм', mediaId: videoId });
  assert.equal(application.store.listClips(hundredAndFirst.payload.user.id).find((clip) => clip.id === clipId).author.pulseVerified, true);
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
    CREATE TABLE messages (
      id TEXT PRIMARY KEY, sender_id TEXT NOT NULL, recipient_id TEXT NOT NULL,
      iv TEXT NOT NULL, ciphertext TEXT NOT NULL, attachment_id TEXT, created_at INTEGER NOT NULL
    );
    INSERT INTO users(id,full_name,username,login,password_salt,password_hash,password_iterations,public_key,key_backup,status,created_at)
      VALUES('legacy-id','Legacy Person','legacy_user','legacy@example.test','salt','hash',310000,'{}','{}','Старый статусСтарый статусСтарый статусСтарый статусСтарый статус',1);
  `);
  const insertLegacyUser = legacy.prepare(`INSERT INTO users(id,full_name,username,login,password_salt,password_hash,password_iterations,public_key,key_backup,status,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,'',?)`);
  for (let index = 2; index <= 101; index++) {
    insertLegacyUser.run(`legacy-${index}`, `Older Member ${index}`, `older_${index}`, `older-${index}@example.test`, 'salt', 'hash', 310_000, '{}', '{}', index);
  }
  legacy.close();

  let store;
  try {
    store = createStore(filename);
    const expectedColumns = ['search_text', 'bio', 'city', 'birth_date', 'gender', 'school', 'education', 'work', 'interests', 'message_privacy', 'profile_visibility', 'pulse_verified'];
    const columns = store.db.prepare('PRAGMA table_info(users)').all().map((column) => column.name);
    for (const column of expectedColumns) assert.ok(columns.includes(column), `missing migrated column ${column}`);
    const messageColumns = store.db.prepare('PRAGMA table_info(messages)').all().map((column) => column.name);
    assert.ok(messageColumns.includes('client_message_id'));
    assert.ok(messageColumns.includes('delivered_at'));
    assert.ok(messageColumns.includes('read_at'));
    assert.ok(store.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='friendships'").get());
    const profile = store.getProfile('legacy-id');
    assert.equal(profile.bio, '');
    assert.equal(profile.city, '');
    assert.equal(profile.gender, '');
    assert.equal(profile.school, '');
    assert.equal(profile.messagePrivacy, 'everyone');
    assert.equal(profile.profileVisibility, 'public');
    assert.equal(profile.status, 'Старый статусСтарый статусСтарый статусСтарый статусСтарый статус'.slice(0, 50));
    assert.equal(profile.pulseVerified, true);
    assert.equal(store.getProfile('legacy-100').pulseVerified, true);
    assert.equal(store.getProfile('legacy-101').pulseVerified, false);
    assert.equal(store.db.prepare('SELECT COUNT(*) AS count FROM users WHERE pulse_verified=1').get().count, 100);
    assert.equal(store.db.prepare('SELECT next_number FROM registration_counter WHERE id=1').get().next_number, 102);
    assert.deepEqual(store.searchUsers('legacy_user', 'someone-else', new Set()).map((user) => user.username), ['legacy_user']);
    const next = store.createAccount({
      fullName: 'New Member', username: 'new_member', login: 'new-member@example.test',
      passwordSalt: 'salt', passwordHash: 'hash', passwordIterations: 310_000,
      publicKey: '{}', keyBackup: '{}'
    });
    assert.equal(next.pulseVerified, false);
    store.close(); store = null;

    const reopened = createStore(filename);
    try {
      assert.equal(reopened.getProfile('legacy-id').interests, '');
      assert.equal(reopened.getProfile(next.id).pulseVerified, false);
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

test('user settings enforce field privacy for profile, search, posts, and protected media', async (t) => {
  const { request } = await createTestApplication(t);
  const owner = await request('/api/auth/register', { method: 'POST', body: {
    ...registration('Ростовский Профиль', 'rostov_profile', 'settings-owner@example.test', 111),
    bio: 'Секретная биография', school: 'Школа № 8', interests: 'Музыка', status: 'На связи'
  } });
  const viewer = await request('/api/auth/register', { method: 'POST', body: registration('Елена Читатель', 'elena_reader', 'settings-viewer@example.test', 112) });
  const ownerCookie = cookieFrom(owner.response); const viewerCookie = cookieFrom(viewer.response);
  const image = Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);
  const uploaded = await request('/api/media', { cookie: ownerCookie, method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Media-Kind': 'image' }, body: image });
  assert.equal(uploaded.response.status, 201);
  const post = await request('/api/posts', { cookie: ownerCookie, method: 'POST', body: { content: 'Открытая публикация', mediaId: uploaded.payload.media.id } });
  assert.equal(post.response.status, 201);
  await request(`/api/posts/${post.payload.post.id}/comments`, { cookie: ownerCookie, method: 'POST', body: { content: 'Комментарий автора' } });
  const videoBytes = Buffer.concat([Buffer.from([0,0,0,24]), Buffer.from('ftypisom'), Buffer.alloc(16)]);
  const uploadedVideo = await request('/api/media', { cookie: ownerCookie, method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Media-Kind': 'video' }, body: videoBytes });
  assert.equal(uploadedVideo.response.status, 201);
  const clip = await request('/api/clips', { cookie: ownerCookie, method: 'POST', body: { caption: 'Публичный клип', mediaId: uploadedVideo.payload.media.id } });
  assert.equal(clip.response.status, 201);

  const saved = await request('/api/settings', { cookie: ownerCookie, method: 'PATCH', body: {
    profileVisibility: 'public', messagePrivacy: 'everyone', hideOnline: true,
    fieldVisibility: { city: 'nobody', birthDate: 'nobody', school: 'friends', bio: 'friends', interests: 'nobody', status: 'nobody' },
    preferences: { notifyMessages: false, sounds: true, pulseBrightness: 0.4 }
  } });
  assert.equal(saved.response.status, 200);
  assert.equal(saved.payload.settings.hideOnline, true);
  assert.equal(saved.payload.settings.preferences.notifyMessages, false);
  const settings = await request('/api/settings', { cookie: ownerCookie });
  assert.equal(settings.payload.privacy.profileVisibility, 'public');
  assert.equal(settings.payload.settings.fieldVisibility.city, 'nobody');
  assert.equal(settings.payload.blockedUsers.length, 0);

  const directory = await request('/api/users', { cookie: viewerCookie });
  const listed = directory.payload.users.find((user) => user.id === owner.payload.user.id);
  assert.ok(listed);
  assert.equal(listed.city, ''); assert.equal(listed.birthDate, ''); assert.equal(listed.school, '');
  assert.equal(listed.bio, ''); assert.equal(listed.interests, ''); assert.equal(listed.status, '');
  assert.deepEqual((await request(`/api/users?city=${encodeURIComponent('Ростов-на-Дону')}`, { cookie: viewerCookie })).payload.users, []);
  assert.deepEqual((await request(`/api/users?q=${encodeURIComponent('Музыка')}`, { cookie: viewerCookie })).payload.users, []);

  const content = await request(`/api/users/${owner.payload.user.id}/profile`, { cookie: viewerCookie });
  assert.equal(content.response.status, 200);
  assert.equal(content.payload.user.city, ''); assert.equal(content.payload.user.bio, '');
  assert.equal(content.payload.posts[0].id, post.payload.post.id);
  assert.equal(content.payload.posts[0].author.status, '');
  assert.equal(content.payload.posts[0].comments[0].author.status, '');
  assert.equal(content.payload.clips[0].author.status, '');
  assert.equal((await request('/api/clips', { cookie: viewerCookie })).payload.clips[0].author.status, '');
  assert.equal((await request(`/api/media/${uploaded.payload.media.id}`, { cookie: viewerCookie })).response.status, 200);

  const closeProfile = await request('/api/settings', { cookie: ownerCookie, method: 'PATCH', body: { profileVisibility: 'private' } });
  assert.equal(closeProfile.response.status, 200);
  assert.equal((await request(`/api/users/${owner.payload.user.id}/profile`, { cookie: viewerCookie })).response.status, 404);
  assert.deepEqual((await request('/api/posts?filter=all', { cookie: viewerCookie })).payload.posts, []);
  assert.equal((await request(`/api/media/${uploaded.payload.media.id}`, { cookie: viewerCookie })).response.status, 404);

  const invalid = await request('/api/settings', { cookie: ownerCookie, method: 'PATCH', body: { fieldVisibility: { city: 'anyone' } } });
  assert.equal(invalid.response.status, 400);
  assert.equal(invalid.payload.error.code, 'INVALID_SETTINGS');
});

test('feed filters apply friendship and profile visibility rules on the server', async (t) => {
  const { request } = await createTestApplication(t);
  const alice = await request('/api/auth/register', { method: 'POST', body: registration('Алиса Лента', 'alice_feed', 'feed-a@example.test', 121) });
  const bob = await request('/api/auth/register', { method: 'POST', body: registration('Борис Друг', 'boris_friend', 'feed-b@example.test', 122) });
  const carol = await request('/api/auth/register', { method: 'POST', body: registration('Карина Знакомая', 'karina_user', 'feed-c@example.test', 123) });
  const dmitry = await request('/api/auth/register', { method: 'POST', body: registration('Дмитрий Закрытый', 'dmitry_closed', 'feed-d@example.test', 124) });
  const cookies = [alice, bob, carol, dmitry].map((account) => cookieFrom(account.response));
  await request('/api/profile', { cookie: cookies[2], method: 'PATCH', body: { profileVisibility: 'friends' } });
  await request('/api/profile', { cookie: cookies[3], method: 'PATCH', body: { profileVisibility: 'private' } });
  const posts = [];
  for (const [index, cookie] of cookies.entries()) {
    const created = await request('/api/posts', { cookie, method: 'POST', body: { content: `Запись автора ${index}` } });
    assert.equal(created.response.status, 201); posts.push(created.payload.post.id);
  }
  await request(`/api/friends/${bob.payload.user.id}/request`, { cookie: cookies[0], method: 'POST', body: {} });
  await request(`/api/friends/${alice.payload.user.id}/accept`, { cookie: cookies[1], method: 'POST', body: {} });

  const friendsOnly = await request('/api/posts?filter=friends', { cookie: cookies[0] });
  assert.deepEqual(friendsOnly.payload.posts.map((post) => post.id).sort(), [posts[0], posts[1]].sort());
  const allPeople = await request('/api/posts?filter=all', { cookie: cookies[0] });
  assert.deepEqual(allPeople.payload.posts.map((post) => post.id).sort(), [posts[0], posts[1]].sort());
  const recommendations = await request('/api/posts?filter=recommendations', { cookie: cookies[0] });
  assert.deepEqual(recommendations.payload.posts.map((post) => post.id), [posts[1]]);

  await request(`/api/friends/${carol.payload.user.id}/request`, { cookie: cookies[0], method: 'POST', body: {} });
  await request(`/api/friends/${alice.payload.user.id}/accept`, { cookie: cookies[2], method: 'POST', body: {} });
  const friendsAfterAccept = await request('/api/posts?filter=friends', { cookie: cookies[0] });
  assert.deepEqual(friendsAfterAccept.payload.posts.map((post) => post.id).sort(), [posts[0], posts[1], posts[2]].sort());
  const stillNoPrivate = await request('/api/posts?filter=all', { cookie: cookies[0] });
  assert.equal(stillNoPrivate.payload.posts.some((post) => post.id === posts[3]), false);
});

test('posts support multiple attachments, 100 MB audio policy, safe files and private polls', async (t) => {
  const { application, request } = await createTestApplication(t);
  const author = await request('/api/auth/register', { method: 'POST', body: registration('Пётр Вложенный', 'petr_attach', 'attach-author@example.test', 131) });
  const viewer = await request('/api/auth/register', { method: 'POST', body: registration('Софья Просмотр', 'sofia_viewer', 'attach-viewer@example.test', 132) });
  const authorCookie = cookieFrom(author.response); const viewerCookie = cookieFrom(viewer.response);
  const photo = Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);
  const imageA = await request('/api/media', { cookie: authorCookie, method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Media-Kind': 'image' }, body: photo });
  const imageB = await request('/api/media', { cookie: authorCookie, method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Media-Kind': 'image' }, body: photo });
  const audioBytes = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(24)]);
  const audio = await request('/api/media', { cookie: authorCookie, method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Media-Kind': 'audio' }, body: audioBytes });
  const videoBytes = Buffer.concat([Buffer.from([0,0,0,24]), Buffer.from('ftypisom'), Buffer.alloc(16)]);
  const video = await request('/api/media', { cookie: authorCookie, method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Media-Kind': 'video' }, body: videoBytes });
  const file = await request('/api/post-files', { cookie: authorCookie, method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent('план.txt'), 'X-File-Mime': 'text/plain' }, body: Buffer.from('приватный файл') });
  for (const result of [imageA, imageB, audio, video, file]) assert.equal(result.response.status, 201);

  const post = await request('/api/posts', { cookie: authorCookie, method: 'POST', body: {
    content: 'Вложения, место и настроение', location: 'Ростов-на-Дону', mood: 'Вдохновение',
    attachments: [
      { kind: 'photo', mediaId: imageA.payload.media.id }, { kind: 'photo', mediaId: imageB.payload.media.id },
      { kind: 'music', mediaId: audio.payload.media.id, label: 'Звуки города' },
      { kind: 'video', mediaId: video.payload.media.id }, { kind: 'file', fileId: file.payload.file.id }
    ],
    poll: { question: 'Какой вариант?', options: ['Первый', 'Второй', 'Третий'], anonymous: true, multiple: true }
  } });
  assert.equal(post.response.status, 201);
  assert.equal(post.payload.post.attachments.length, 5);
  assert.equal(post.payload.post.location, 'Ростов-на-Дону');
  assert.equal(post.payload.post.mood, 'Вдохновение');
  assert.equal(post.payload.post.poll.anonymous, true);
  assert.equal(post.payload.post.poll.options.length, 3);
  const fileUrl = post.payload.post.attachments.find((attachment) => attachment.kind === 'file').fileUrl;
  const download = await request(fileUrl, { cookie: viewerCookie });
  assert.equal(download.response.status, 200);
  assert.match(download.response.headers.get('content-disposition'), /attachment/);
  const vote = await request(`/api/posts/${post.payload.post.id}/vote`, { cookie: viewerCookie, method: 'POST', body: { optionIndexes: [0, 2] } });
  assert.equal(vote.response.status, 200);
  assert.deepEqual(vote.payload.poll.myVotes, [0, 2]);
  assert.equal(vote.payload.poll.options[0].votes, 1);
  assert.equal(Object.hasOwn(vote.payload.poll, 'voters'), false);
  const invalidPoll = await request('/api/posts', { cookie: authorCookie, method: 'POST', body: { poll: { question: 'Недостаточно', options: ['Только один'], anonymous: false, multiple: false } } });
  assert.equal(invalidPoll.response.status, 400);
  assert.equal(invalidPoll.payload.error.code, 'INVALID_POLL');
  const stolenFile = await request('/api/posts', { cookie: viewerCookie, method: 'POST', body: { attachments: [{ kind: 'file', fileId: file.payload.file.id }] } });
  assert.equal(stolenFile.response.status, 400);

  const largeAudio = Buffer.alloc(20 * 1024 * 1024 + 1); largeAudio.write('ID3');
  const largeUpload = await request('/api/media', { cookie: authorCookie, method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Media-Kind': 'audio' }, body: largeAudio });
  assert.equal(largeUpload.response.status, 201);
  assert.ok(largeUpload.payload.media.size > 20 * 1024 * 1024);

  const removedPost = await request(`/api/posts/${post.payload.post.id}`, { cookie: authorCookie, method: 'DELETE' });
  assert.equal(removedPost.response.status, 200);
  for (const mediaId of [imageA.payload.media.id, imageB.payload.media.id, audio.payload.media.id, video.payload.media.id]) {
    assert.equal(application.store.db.prepare('SELECT 1 FROM media WHERE id=?').get(mediaId), undefined);
  }
  assert.equal(application.store.db.prepare('SELECT 1 FROM post_files WHERE id=?').get(file.payload.file.id), undefined);
  assert.ok(application.store.db.prepare('SELECT 1 FROM media WHERE id=?').get(largeUpload.payload.media.id));
});

test('sessions, password changes, account export, deactivation and deletion are protected', async (t) => {
  const { application, request } = await createTestApplication(t);
  const registered = await request('/api/auth/register', { method: 'POST', body: registration('Артём Безопасный', 'artem_secure', 'secure-account@example.test', 141) });
  const firstCookie = cookieFrom(registered.response);
  const secondLogin = await request('/api/auth/login', { method: 'POST', body: { login: 'artem_secure', password: 'A-strong-password-482!' } });
  const secondCookie = cookieFrom(secondLogin.response);
  const sessions = await request('/api/sessions', { cookie: firstCookie });
  assert.equal(sessions.response.status, 200);
  assert.equal(sessions.payload.sessions.length, 2);
  assert.equal(sessions.payload.sessions.filter((session) => session.current).length, 1);

  const changed = await request('/api/account/password', { cookie: firstCookie, method: 'POST', body: {
    currentPassword: 'A-strong-password-482!', newPassword: 'A-new-strong-password-849!', keyBackup: makeKeyBackup(142)
  } });
  assert.equal(changed.response.status, 200);
  assert.equal((await request('/api/settings', { cookie: secondCookie })).response.status, 401);
  assert.equal((await request('/api/auth/login', { method: 'POST', body: { login: 'artem_secure', password: 'A-strong-password-482!' } })).response.status, 401);
  const newLogin = await request('/api/auth/login', { method: 'POST', body: { login: 'artem_secure', password: 'A-new-strong-password-849!' } });
  assert.equal(newLogin.response.status, 200);
  const currentCookie = cookieFrom(newLogin.response);
  const backupUpdate = await request('/api/account/key-backup', { cookie: currentCookie, method: 'PATCH', body: { currentPassword: 'A-new-strong-password-849!', keyBackup: makeKeyBackup(143) } });
  assert.equal(backupUpdate.response.status, 200);
  const exported = await request('/api/account/export', { cookie: currentCookie });
  assert.equal(exported.response.status, 200);
  assert.ok(exported.payload.profile);
  assert.ok(Array.isArray(exported.payload.posts));

  const deactivated = await request('/api/account/deactivate', { cookie: currentCookie, method: 'POST', body: { confirm: 'DEACTIVATE' } });
  assert.equal(deactivated.response.status, 200);
  assert.equal((await request('/api/posts', { cookie: currentCookie })).response.status, 403);
  assert.equal((await request('/api/session', { cookie: currentCookie })).payload.user.deactivated, true);
  const reactivated = await request('/api/account/reactivate', { cookie: currentCookie, method: 'POST', body: {} });
  assert.equal(reactivated.response.status, 200);
  assert.equal((await request('/api/posts', { cookie: currentCookie })).response.status, 200);

  const wrongDelete = await request('/api/account', { cookie: currentCookie, method: 'DELETE', body: { confirm: 'DELETE', password: 'incorrect' } });
  assert.equal(wrongDelete.response.status, 401);
  const deleted = await request('/api/account', { cookie: currentCookie, method: 'DELETE', body: { confirm: 'DELETE', password: 'A-new-strong-password-849!' } });
  assert.equal(deleted.response.status, 200);
  assert.equal(application.store.countUsers(), 0);
  assert.equal((await request('/api/settings', { cookie: currentCookie })).response.status, 401);
});

test('blocking removes existing friend/content access and can be reversed', async (t) => {
  const { request } = await createTestApplication(t);
  const first = await request('/api/auth/register', { method: 'POST', body: registration('Юлия Блок', 'yulia_block', 'block-a@example.test', 151) });
  const second = await request('/api/auth/register', { method: 'POST', body: registration('Илья Блок', 'ilya_block', 'block-b@example.test', 152) });
  const aCookie = cookieFrom(first.response); const bCookie = cookieFrom(second.response);
  const post = await request('/api/posts', { cookie: bCookie, method: 'POST', body: { content: 'Видно до блокировки' } });
  await request(`/api/friends/${second.payload.user.id}/request`, { cookie: aCookie, method: 'POST', body: {} });
  await request(`/api/friends/${first.payload.user.id}/accept`, { cookie: bCookie, method: 'POST', body: {} });
  const blocked = await request(`/api/blocks/${second.payload.user.id}`, { cookie: aCookie, method: 'POST', body: {} });
  assert.equal(blocked.response.status, 200);
  assert.deepEqual((await request('/api/friends', { cookie: aCookie })).payload.friends, []);
  assert.deepEqual((await request('/api/posts?filter=all', { cookie: aCookie })).payload.posts, []);
  assert.equal((await request(`/api/users/${second.payload.user.id}`, { cookie: aCookie })).response.status, 404);
  assert.equal((await request(`/api/friends/${second.payload.user.id}/request`, { cookie: aCookie, method: 'POST', body: {} })).response.status, 403);
  assert.equal((await request('/api/blocks', { cookie: aCookie })).payload.blockedUsers[0].id, second.payload.user.id);
  const unblocked = await request(`/api/blocks/${second.payload.user.id}`, { cookie: aCookie, method: 'DELETE' });
  assert.equal(unblocked.response.status, 200);
  assert.equal((await request('/api/posts?filter=all', { cookie: aCookie })).payload.posts[0].id, post.payload.post.id);
});
