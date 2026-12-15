'use strict';

const express = require('express');
const http = require('node:http');
const path = require('node:path');
const crypto = require('node:crypto');
const { Server } = require('socket.io');
const { createStore } = require('./server/store');
const {
  hashPassword, hashPasswordAsync, verifyPasswordAsync, sha256, createSessionToken, parseCookies,
  normalizeLogin, validateProfileFields, validatePrivacySettings, validateUserSettings, validateKeyBackup,
  validateRegistration, validateMessageEnvelope, SESSION_TTL_MS
} = require('./server/security');

const PORT = Number(process.env.PORT) || 3000;
const COOKIE_NAME = 'pulse_session';
const PUBLIC_DIR = path.join(__dirname, 'public');
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self' ws: wss:",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'"
].join('; ');
const DUMMY_PASSWORD_RECORD = (() => {
  const record = hashPassword('pulse-invalid-login-constant-time');
  return { password_salt: record.salt, password_hash: record.hash, password_iterations: record.iterations };
})();

function jsonError(res, status, message, code) {
  return res.status(status).json({ error: { message, ...(code ? { code } : {}) } });
}

function makeRateLimiter({ windowMs, max, message }) {
  const clients = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = `${req.ip || req.socket.remoteAddress || 'unknown'}:${req.baseUrl}${req.path}`;
    let item = clients.get(key);
    if (!item || item.resetAt <= now) item = { count: 0, resetAt: now + windowMs };
    item.count += 1;
    clients.set(key, item);
    if (clients.size > 10_000) {
      for (const [client, state] of clients) if (state.resetAt <= now) clients.delete(client);
    }
    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, max - item.count)));
    res.setHeader('RateLimit-Reset', String(Math.ceil(item.resetAt / 1000)));
    if (item.count > max) return jsonError(res, 429, message, 'RATE_LIMITED');
    next();
  };
}

function guardSameOrigin(req, res, next) {
  const fetchSite = req.get('sec-fetch-site');
  if (fetchSite === 'cross-site') return jsonError(res, 403, 'Запрос отклонён политикой безопасности.', 'ORIGIN_REJECTED');
  const origin = req.get('origin');
  if (!origin) return next(); // Non-browser clients can authenticate without a browser Origin header.
  try {
    const originUrl = new URL(origin);
    const forwardedHost = process.env.TRUST_PROXY === '1' ? String(req.get('x-forwarded-host') || '').split(',')[0].trim() : '';
    const requestHost = String(forwardedHost || req.get('host') || '').toLowerCase();
    if (!['http:', 'https:'].includes(originUrl.protocol) || originUrl.host.toLowerCase() !== requestHost || (req.secure && originUrl.protocol !== 'https:')) {
      return jsonError(res, 403, 'Запрос отклонён политикой безопасности.', 'ORIGIN_REJECTED');
    }
  } catch { return jsonError(res, 403, 'Некорректный источник запроса.', 'ORIGIN_REJECTED'); }
  next();
}

function setSessionCookie(res, token) {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`);
}
function clearSessionCookie(res) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure}`);
}
function extractAvatar(input) {
  if (!input) return null;
  if (typeof input !== 'string' || input.length > 1_000_000) throw new Error('Аватар должен быть изображением до 700 КБ.');
  const match = input.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) throw new Error('Поддерживаются изображения JPEG, PNG и WebP.');
  const data = Buffer.from(match[2], 'base64');
  if (data.length > 700 * 1024) throw new Error('Аватар должен быть не больше 700 КБ.');
  const mime = sniffMime(data, 'image');
  if (!mime || mime !== `image/${match[1] === 'jpeg' ? 'jpeg' : match[1]}`) throw new Error('Файл не похож на изображение заявленного типа.');
  return { data, mime };
}
function sniffMime(buffer, kind) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 8) return null;
  if (kind === 'image') {
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
    if (buffer.subarray(0, 8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]))) return 'image/png';
    if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
    return null;
  }
  if (kind === 'audio') {
    if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WAVE') return 'audio/wav';
    if (buffer.toString('ascii', 0, 3) === 'ID3' || (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)) return 'audio/mpeg';
    if (buffer.toString('ascii', 0, 4) === 'OggS') return 'audio/ogg';
    if (buffer.subarray(0, 4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]))) return 'audio/webm';
    if (buffer.toString('ascii', 4, 8) === 'ftyp') return 'audio/mp4';
    return null;
  }
  if (kind === 'video') {
    if (buffer.subarray(0, 4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]))) return 'video/webm';
    if (buffer.toString('ascii', 4, 8) === 'ftyp') return 'video/mp4';
    return null;
  }
  return null;
}
function sanitizeFilename(value) {
  let name = String(value || 'media');
  try { name = decodeURIComponent(name); } catch { /* Keep raw filenames that were not URI-encoded. */ }
  return name.replace(/[\r\n\0]/g, '').split(/[\\/]/).pop().slice(0, 180) || 'media';
}
function serializeMediaHeaders(res, media) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', media.is_encrypted ? 'application/octet-stream' : media.mime);
  res.setHeader('Content-Length', String(media.data.length));
  res.setHeader('Cache-Control', media.is_encrypted ? 'private, no-store' : 'private, max-age=900');
  res.setHeader('Content-Disposition', 'inline');
  res.send(Buffer.from(media.data));
}

function createApplication(options = {}) {
  const store = options.store || createStore(options.dbPath || process.env.PULSE_DB_PATH);
  store.deleteExpiredSessions?.();
  const sessionCleanup = setInterval(() => store.deleteExpiredSessions?.(), 60 * 60 * 1000);
  sessionCleanup.unref?.();
  const onlineCounts = new Map();
  const onlineSet = { has: (id) => (onlineCounts.get(id) || 0) > 0 };
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, { serveClient: true, maxHttpBufferSize: 1_000_000 });

  app.disable('x-powered-by');
  if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
  app.use((req, res, next) => {
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
    if (process.env.NODE_ENV === 'production') res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    next();
  });
  app.use(guardSameOrigin);
  app.use(express.json({ limit: '1mb', strict: true }));

  const authLimit = makeRateLimiter({ windowMs: 15 * 60 * 1000, max: 12, message: 'Слишком много попыток. Попробуйте позже.' });
  const messageLimit = makeRateLimiter({ windowMs: 60 * 1000, max: 90, message: 'Слишком много сообщений. Подождите немного.' });
  const uploadLimit = makeRateLimiter({ windowMs: 60 * 1000, max: 20, message: 'Лимит загрузок на минуту исчерпан.' });

  function requireAuth(req, res, next) {
    const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
    const account = store.getSessionAccount(token);
    if (!account) {
      if (token) store.deleteSession(token);
      clearSessionCookie(res);
      return jsonError(res, 401, 'Войдите в Пульс, чтобы продолжить.', 'AUTH_REQUIRED');
    }
    if (account.deactivated_at && !req.path.startsWith('/api/account/') && req.path !== '/api/settings' && req.path !== '/api/auth/logout') {
      return jsonError(res, 403, 'Аккаунт деактивирован. Откройте настройки, чтобы восстановить его.', 'ACCOUNT_DEACTIVATED');
    }
    req.sessionToken = token;
    req.account = account;
    req.user = store.getProfile(account.id, onlineSet.has(account.id));
    next();
  }
  function ensurePublicMedia(req, res, mediaId, kind) {
    if (!store.userOwnsMedia(req.user.id, mediaId, kind)) {
      jsonError(res, 400, 'Файл не найден или принадлежит другому пользователю.', 'INVALID_MEDIA');
      return false;
    }
    return true;
  }

  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  app.get('/api/meta', (req, res) => res.json({ hasAccounts: store.countUsers() > 0 }));
  app.get('/api/session', (req, res) => {
    const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
    const account = store.getSessionAccount(token);
    if (!account) return res.json({ user: null });
    return res.json({ user: store.getProfile(account.id, onlineSet.has(account.id)), keyBackup: JSON.parse(account.key_backup) });
  });

  app.post('/api/auth/register', authLimit, async (req, res) => {
    let input; let avatar;
    try {
      input = validateRegistration(req.body);
      avatar = extractAvatar(req.body.avatarData);
    } catch (error) {
      return jsonError(res, 400, error.message || 'Проверьте данные регистрации.', 'INVALID_REGISTRATION');
    }
    try {
      const passwordRecord = await hashPasswordAsync(input.password);
      const user = store.createAccount({
        fullName: input.fullName, username: input.username, login: input.login,
        passwordSalt: passwordRecord.salt, passwordHash: passwordRecord.hash, passwordIterations: passwordRecord.iterations,
        publicKey: input.publicKey, keyBackup: input.keyBackup, avatar,
        bio: input.bio, city: input.city, birthDate: input.birthDate, gender: input.gender, school: input.school,
        education: input.education, work: input.work, interests: input.interests,
        messagePrivacy: input.messagePrivacy, profileVisibility: input.profileVisibility
      });
      const token = createSessionToken();
      store.createSession(user.id, token);
      setSessionCookie(res, token);
      return res.status(201).json({ user: store.getProfile(user.id, true), keyBackup: input.keyBackup ? JSON.parse(input.keyBackup) : null });
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE' || error.code === 'ACCOUNT_IDENTIFIER_CONFLICT' || /UNIQUE constraint failed/.test(error.message)) return jsonError(res, 409, 'Этот никнейм или логин уже занят.', 'ACCOUNT_EXISTS');
      console.error('Account registration error:', error.message);
      return jsonError(res, 500, 'Не удалось создать аккаунт. Попробуйте позже.', 'REGISTRATION_FAILED');
    }
  });

  app.post('/api/auth/login', authLimit, async (req, res) => {
    const login = normalizeLogin(req.body?.login);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (login.length < 3 || login.length > 254 || password.length > 128) return jsonError(res, 400, 'Проверьте логин и пароль.', 'INVALID_LOGIN');
    try {
      const account = store.findAccountByLogin(login);
      const verified = await verifyPasswordAsync(password, account || DUMMY_PASSWORD_RECORD);
      if (!account || !verified) return jsonError(res, 401, 'Неверный логин или пароль.', 'LOGIN_FAILED');
      const token = createSessionToken();
      store.createSession(account.id, token);
      setSessionCookie(res, token);
      return res.json({ user: store.getProfile(account.id, onlineSet.has(account.id)), keyBackup: JSON.parse(account.key_backup) });
    } catch (error) {
      console.error('Password verification error:', error.message);
      return jsonError(res, 500, 'Не удалось выполнить вход. Попробуйте позже.', 'LOGIN_FAILED_INTERNAL');
    }
  });

  app.post('/api/auth/logout', requireAuth, (req, res) => {
    store.deleteSession(req.sessionToken);
    io.in(`session:${sha256(req.sessionToken)}`).disconnectSockets(true);
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/search', requireAuth, (req, res) => {
    const query = String(req.query.q || '').normalize('NFKC').trim().slice(0, 80);
    const results = { people: [], posts: [], music: [], clips: [] };
    if (!query) return res.json({ query, results });
    const needle = query.toLocaleLowerCase('ru-RU');
    const includes = (value) => String(value || '').normalize('NFKC').toLocaleLowerCase('ru-RU').includes(needle);
    results.people = store.searchUsers(query, req.user.id, onlineSet).slice(0, 4);
    results.posts = store.listPosts(req.user.id, false, 'all')
      .filter((post) => includes(`${post.content} ${post.author.fullName} @${post.author.username}`)).slice(0, 4);
    results.music = store.listTracks(req.user.id)
      .filter((track) => includes(`${track.title} ${track.artist} ${track.ownerName}`)).slice(0, 4);
    results.clips = store.listClips(req.user.id)
      .filter((clip) => includes(`${clip.caption} ${clip.author.fullName} @${clip.author.username}`)).slice(0, 4);
    res.json({ query, results });
  });
  app.get('/api/users', requireAuth, (req, res) => {
    const filters = {};
    for (const key of ['firstName', 'lastName', 'username', 'city', 'gender', 'school', 'education', 'work']) {
      if (typeof req.query[key] === 'string') filters[key] = req.query[key];
    }
    const criteria = Object.values(filters).some((value) => value.trim()) ? filters : String(req.query.q || '');
    res.json({ users: store.searchUsers(criteria, req.user.id, onlineSet) });
  });
  app.get('/api/friends', requireAuth, (req, res) => {
    res.json(store.listFriends(req.user.id, onlineSet));
  });
  app.get('/api/users/:id/profile', requireAuth, (req, res) => {
    const profile = store.getUserProfileContent(req.user.id, req.params.id, onlineSet);
    if (!profile) return jsonError(res, 404, 'Пользователь не найден или закрыл профиль.', 'USER_NOT_FOUND');
    for (const post of profile.posts) post.comments = store.listComments(post.id, req.user.id);
    res.json(profile);
  });
  app.get('/api/users/:id', requireAuth, (req, res) => {
    const user = store.getProfileForViewer(req.user.id, req.params.id, onlineSet.has(req.params.id));
    if (!user || user.id === req.user.id) return jsonError(res, 404, 'Пользователь не найден или закрыл профиль.', 'USER_NOT_FOUND');
    res.json({ user });
  });
  app.post('/api/friends/:userId/request', requireAuth, (req, res) => {
    const peerId = String(req.params.userId || '');
    const previous = store.getFriendshipStatus(req.user.id, peerId);
    const status = store.requestFriend(req.user.id, peerId);
    if (status === 'invalid') return jsonError(res, 404, 'Пользователь не найден.', 'USER_NOT_FOUND');
    if (status === 'blocked') return jsonError(res, 403, 'Нельзя отправить заявку этому пользователю.', 'USER_BLOCKED');
    const created = previous === 'none' && status === 'pending-outgoing';
    if (created) {
      const requester = store.getProfileForViewer(peerId, req.user.id, onlineSet.has(req.user.id), { allowPrivateIdentity: true });
      io.to(`user:${peerId}`).emit('friend-request:new', { user: requester && {
        id: requester.id, fullName: requester.fullName, username: requester.username, avatarUrl: requester.avatarUrl, status: requester.status, pulseVerified: requester.pulseVerified
      } });
    } else if (status === 'accepted' && previous !== 'accepted') {
      io.to(`user:${req.user.id}`).to(`user:${peerId}`).emit('friendship:update', { status: 'accepted' });
    }
    return res.status(created ? 201 : 200).json({ status });
  });
  app.post('/api/friends/:userId/accept', requireAuth, (req, res) => {
    const peerId = String(req.params.userId || '');
    if (!store.getAccount(peerId) || peerId === req.user.id) return jsonError(res, 404, 'Заявка не найдена.', 'FRIEND_REQUEST_NOT_FOUND');
    if (!store.acceptFriendRequest(req.user.id, peerId)) return jsonError(res, 409, 'Входящая заявка не найдена или уже обработана.', 'FRIEND_REQUEST_NOT_FOUND');
    io.to(`user:${req.user.id}`).to(`user:${peerId}`).emit('friendship:update', { status: 'accepted' });
    res.json({ status: 'accepted' });
  });
  app.delete('/api/friends/:userId', requireAuth, (req, res) => {
    const peerId = String(req.params.userId || '');
    if (!store.getAccount(peerId) || peerId === req.user.id) return jsonError(res, 404, 'Связь не найдена.', 'FRIENDSHIP_NOT_FOUND');
    const removed = store.removeFriendship(req.user.id, peerId);
    if (!removed) return jsonError(res, 404, 'Заявка или дружба не найдена.', 'FRIENDSHIP_NOT_FOUND');
    io.to(`user:${req.user.id}`).to(`user:${peerId}`).emit('friendship:update', { status: 'removed' });
    res.json({ removed: true });
  });
  app.patch('/api/profile', requireAuth, (req, res) => {
    let updates;
    try {
      updates = validateProfileFields(req.body || {}, { partial: true });
      Object.assign(updates, validatePrivacySettings(req.body || {}, { partial: true }));
    }
    catch (error) { return jsonError(res, 400, error.message, 'INVALID_PROFILE'); }
    if (Object.hasOwn(req.body || {}, 'avatarMediaId')) {
      const id = String(req.body.avatarMediaId || '');
      if (id && !ensurePublicMedia(req, res, id, 'image')) return;
      updates.avatarMediaId = id || null;
    }
    if (!Object.keys(updates).length) return jsonError(res, 400, 'Нет изменений профиля.', 'EMPTY_UPDATE');
    const user = store.updateProfile(req.user.id, updates);
    if (user) user.online = onlineSet.has(req.user.id);
    res.json({ user });
  });

  app.get('/api/settings', requireAuth, (req, res) => {
    res.json({ settings: store.getSettings(req.user.id), privacy: { messagePrivacy: req.account.message_privacy || 'everyone', profileVisibility: req.account.profile_visibility || 'public' }, blockedUsers: store.listBlockedUsers(req.user.id) });
  });
  app.patch('/api/settings', requireAuth, (req, res) => {
    let settings; let privacy;
    try { settings = validateUserSettings(req.body || {}); privacy = validatePrivacySettings(req.body || {}, { partial: true }); }
    catch (error) { return jsonError(res, 400, error.message, 'INVALID_SETTINGS'); }
    if (!Object.keys(settings).length && !Object.keys(privacy).length) return jsonError(res, 400, 'Нет настроек для сохранения.', 'EMPTY_UPDATE');
    const saved = Object.keys(settings).length ? store.updateSettings(req.user.id, settings) : store.getSettings(req.user.id);
    const user = Object.keys(privacy).length ? store.updateProfile(req.user.id, privacy) : store.getProfile(req.user.id, onlineSet.has(req.user.id));
    if (Object.hasOwn(settings, 'hideOnline')) io.emit('presence:update', { userId: req.user.id, online: store.isOnlineVisible(req.user.id) && onlineSet.has(req.user.id) });
    res.json({ settings: saved, user });
  });
  app.get('/api/blocks', requireAuth, (req, res) => res.json({ blockedUsers: store.listBlockedUsers(req.user.id) }));
  app.post('/api/blocks/:userId', requireAuth, (req, res) => {
    const blocked = store.blockUser(req.user.id, req.params.userId);
    if (!blocked) return jsonError(res, 404, 'Пользователь не найден или уже заблокирован.', 'BLOCK_FAILED');
    res.json({ blocked: true, blockedUsers: store.listBlockedUsers(req.user.id) });
  });
  app.delete('/api/blocks/:userId', requireAuth, (req, res) => {
    const removed = store.unblockUser(req.user.id, req.params.userId);
    if (!removed) return jsonError(res, 404, 'Пользователь не найден в чёрном списке.', 'BLOCK_NOT_FOUND');
    res.json({ removed: true });
  });
  app.get('/api/sessions', requireAuth, (req, res) => res.json({ sessions: store.listSessions(req.user.id, req.sessionToken) }));
  app.delete('/api/sessions/:sessionId', requireAuth, (req, res) => {
    const sessionId = String(req.params.sessionId || '').toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(sessionId)) return jsonError(res, 400, 'Некорректный идентификатор сессии.', 'INVALID_SESSION');
    if (sessionId === sha256(req.sessionToken)) return jsonError(res, 400, 'Текущую сессию нельзя завершить отсюда.', 'CURRENT_SESSION');
    if (!store.deleteSessionByHash(req.user.id, sessionId)) return jsonError(res, 404, 'Сессия не найдена.', 'SESSION_NOT_FOUND');
    io.in(`session:${sessionId}`).disconnectSockets(true);
    res.json({ removed: true });
  });
  app.post('/api/account/password', requireAuth, async (req, res) => {
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (newPassword.length < 10 || newPassword.length > 128) return jsonError(res, 400, 'Новый пароль должен содержать от 10 до 128 символов.', 'INVALID_PASSWORD');
    let keyBackup;
    try { keyBackup = validateKeyBackup(req.body?.keyBackup); }
    catch (error) { return jsonError(res, 400, error.message, 'INVALID_KEY_BACKUP'); }
    try {
      if (!await verifyPasswordAsync(currentPassword, req.account)) return jsonError(res, 401, 'Текущий пароль неверен.', 'CURRENT_PASSWORD_INVALID');
      const record = await hashPasswordAsync(newPassword);
      const sessions = store.listSessions(req.user.id, req.sessionToken);
      store.updatePassword(req.user.id, record, keyBackup);
      for (const session of sessions) if (!session.current) {
        store.deleteSessionByHash(req.user.id, session.id); io.in(`session:${session.id}`).disconnectSockets(true);
      }
      res.json({ changed: true });
    } catch (error) { return jsonError(res, 500, 'Не удалось изменить пароль.', 'PASSWORD_CHANGE_FAILED'); }
  });
  app.patch('/api/account/key-backup', requireAuth, async (req, res) => {
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    let backup;
    try { backup = validateKeyBackup(req.body?.keyBackup); }
    catch (error) { return jsonError(res, 400, error.message, 'INVALID_KEY_BACKUP'); }
    try {
      if (!await verifyPasswordAsync(currentPassword, req.account)) return jsonError(res, 401, 'Пароль неверен.', 'CURRENT_PASSWORD_INVALID');
      store.updateKeyBackup(req.user.id, backup); res.json({ saved: true });
    } catch { res.status(500).json({ error: { message: 'Не удалось обновить резервную копию ключа.', code: 'KEY_BACKUP_FAILED' } }); }
  });
  app.get('/api/account/export', requireAuth, (req, res) => {
    const data = store.exportUserData(req.user.id);
    res.setHeader('Content-Disposition', 'attachment; filename="pulse-account-export.json"');
    res.json(data);
  });
  app.post('/api/account/deactivate', requireAuth, (req, res) => {
    if (req.body?.confirm !== 'DEACTIVATE') return jsonError(res, 400, 'Для подтверждения введите DEACTIVATE.', 'CONFIRMATION_REQUIRED');
    store.setDeactivated(req.user.id, true);
    io.in(`user:${req.user.id}`).disconnectSockets(true);
    io.emit('presence:update', { userId: req.user.id, online: false });
    res.json({ deactivated: true });
  });
  app.post('/api/account/reactivate', requireAuth, (req, res) => {
    store.setDeactivated(req.user.id, false);
    io.emit('presence:update', { userId: req.user.id, online: onlineSet.has(req.user.id) && store.isOnlineVisible(req.user.id) });
    res.json({ deactivated: false });
  });
  app.delete('/api/account', requireAuth, async (req, res) => {
    if (req.body?.confirm !== 'DELETE') return jsonError(res, 400, 'Для подтверждения введите DELETE.', 'CONFIRMATION_REQUIRED');
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    try {
      if (!await verifyPasswordAsync(password, req.account)) return jsonError(res, 401, 'Пароль неверен.', 'CURRENT_PASSWORD_INVALID');
      const userId = req.user.id;
      store.deleteAccount(userId); io.in(`user:${userId}`).disconnectSockets(true); clearSessionCookie(res);
      return res.json({ deleted: true });
    } catch { return jsonError(res, 500, 'Не удалось удалить аккаунт.', 'ACCOUNT_DELETE_FAILED'); }
  });

  app.get('/api/chats', requireAuth, (req, res) => res.json({ chats: store.listChats(req.user.id, onlineSet) }));
  app.get('/api/messages/:peerId', requireAuth, (req, res) => {
    const peer = store.getProfileForViewer(req.user.id, req.params.peerId, onlineSet.has(req.params.peerId), { allowPrivateIdentity: true });
    if (!peer || peer.id === req.user.id) return jsonError(res, 404, 'Диалог не найден.', 'PEER_NOT_FOUND');
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 100));
    res.json({ peer, canSend: store.canMessage(req.user.id, peer.id), messages: store.listMessages(req.user.id, peer.id, limit) });
  });
  app.post('/api/messages/:peerId/delivered', requireAuth, messageLimit, (req, res) => {
    const peerId = String(req.params.peerId || '');
    if (!peerId || peerId === req.user.id || !store.getAccount(peerId)) return jsonError(res, 404, 'Диалог не найден.', 'PEER_NOT_FOUND');
    const messageIds = req.body?.messageIds;
    if (!Array.isArray(messageIds) || !messageIds.length || messageIds.length > 200
      || messageIds.some((id) => typeof id !== 'string' || id.length < 1 || id.length > 100)) {
      return jsonError(res, 400, 'Укажите корректные сообщения для подтверждения доставки.', 'INVALID_RECEIPT');
    }
    const receipt = store.markMessagesDelivered(req.user.id, peerId, messageIds);
    if (receipt.messageIds.length) io.to(`user:${peerId}`).emit('message:delivered', { recipientId: req.user.id, ...receipt });
    res.json(receipt);
  });
  app.post('/api/messages/:peerId/read', requireAuth, messageLimit, (req, res) => {
    const peerId = String(req.params.peerId || '');
    if (!peerId || peerId === req.user.id || !store.getAccount(peerId)) return jsonError(res, 404, 'Диалог не найден.', 'PEER_NOT_FOUND');
    const messageIds = req.body?.messageIds;
    if (!Array.isArray(messageIds) || !messageIds.length || messageIds.length > 200
      || messageIds.some((id) => typeof id !== 'string' || id.length < 1 || id.length > 100)) {
      return jsonError(res, 400, 'Укажите корректные сообщения для отметки о прочтении.', 'INVALID_RECEIPT');
    }
    const receipt = store.markMessagesRead(req.user.id, peerId, messageIds);
    if (receipt.messageIds.length) io.to(`user:${peerId}`).emit('message:read', { readerId: req.user.id, ...receipt });
    res.json(receipt);
  });
  app.post('/api/messages', requireAuth, messageLimit, (req, res) => {
    try {
      const recipientId = String(req.body?.recipientId || '');
      if (!recipientId || recipientId === req.user.id || !store.getAccount(recipientId)) return jsonError(res, 404, 'Получатель не найден.', 'RECIPIENT_NOT_FOUND');
      if (!store.canMessage(req.user.id, recipientId)) return jsonError(res, 403, 'Этот пользователь ограничил, кто может ему писать.', 'MESSAGING_RESTRICTED');
      const envelope = validateMessageEnvelope(req.body);
      const attachmentId = req.body.attachmentId ? String(req.body.attachmentId) : null;
      if (attachmentId && !store.userOwnsMedia(req.user.id, attachmentId, 'encrypted', true)) return jsonError(res, 400, 'Зашифрованное вложение не найдено.', 'INVALID_ATTACHMENT');
      const result = store.createMessage({ id: crypto.randomUUID(), senderId: req.user.id, recipientId, ...envelope, attachmentId });
      if (result.created) io.to(`user:${req.user.id}`).to(`user:${recipientId}`).emit('message:new', result.message);
      return res.status(result.created ? 201 : 200).json({ message: result.message, duplicate: !result.created });
    } catch (error) {
      return jsonError(res, 400, error.message || 'Не удалось отправить сообщение.', 'INVALID_MESSAGE');
    }
  });

  app.post('/api/media', requireAuth, uploadLimit, express.raw({ type: 'application/octet-stream', limit: '102mb' }), (req, res) => {
    if (!Buffer.isBuffer(req.body) || !req.body.length) return jsonError(res, 400, 'Файл пустой.', 'EMPTY_FILE');
    const kind = String(req.get('x-media-kind') || '');
    if (!['image', 'audio', 'video'].includes(kind)) return jsonError(res, 400, 'Неизвестный тип файла.', 'INVALID_MEDIA_KIND');
    const maxSize = { image: 10, audio: 100, video: 50 }[kind] * 1024 * 1024;
    if (req.body.length > maxSize) return jsonError(res, 413, `Файл превышает лимит ${maxSize / 1024 / 1024} МБ.`, 'FILE_TOO_LARGE');
    const mime = sniffMime(req.body, kind);
    if (!mime) return jsonError(res, 415, 'Содержимое файла не соответствует допустимому типу.', 'INVALID_FILE_SIGNATURE');
    try {
      const id = store.addMedia({ ownerId: req.user.id, kind, mime, originalName: sanitizeFilename(req.get('x-file-name')), isPublic: true, data: req.body });
      res.status(201).json({ media: { id, url: `/api/media/${id}`, kind, mime, size: req.body.length } });
    } catch { jsonError(res, 500, 'Не удалось сохранить файл.', 'MEDIA_SAVE_FAILED'); }
  });
  app.post('/api/post-files', requireAuth, uploadLimit, express.raw({ type: 'application/octet-stream', limit: '21mb' }), (req, res) => {
    if (!Buffer.isBuffer(req.body) || !req.body.length) return jsonError(res, 400, 'Файл пустой.', 'EMPTY_FILE');
    const maxSize = 20 * 1024 * 1024;
    if (req.body.length > maxSize) return jsonError(res, 413, 'Файл публикации превышает лимит 20 МБ.', 'FILE_TOO_LARGE');
    const name = sanitizeFilename(req.get('x-file-name'));
    const requestedMime = String(req.get('x-file-mime') || '').slice(0, 120);
    const mime = /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/i.test(requestedMime) ? requestedMime : 'application/octet-stream';
    try {
      const id = store.addPostFile({ ownerId: req.user.id, name, mime, data: req.body });
      res.status(201).json({ file: { id, name, mime, size: req.body.length } });
    } catch { jsonError(res, 500, 'Не удалось сохранить файл публикации.', 'FILE_SAVE_FAILED'); }
  });
  app.get('/api/post-files/:id', requireAuth, (req, res) => {
    const file = store.getPostFile(req.params.id, req.user.id);
    if (!file) return jsonError(res, 404, 'Файл не найден или недоступен.', 'POST_FILE_NOT_FOUND');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', file.mime || 'application/octet-stream');
    res.setHeader('Content-Length', String(file.data.length));
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`);
    res.setHeader('Cache-Control', 'private, no-store');
    return res.send(Buffer.from(file.data));
  });
  app.post('/api/media/encrypted', requireAuth, uploadLimit, express.raw({ type: 'application/octet-stream', limit: '101mb' }), (req, res) => {
    const maxCiphertextSize = 100 * 1024 * 1024 + 16;
    if (!Buffer.isBuffer(req.body) || req.body.length < 16) return jsonError(res, 400, 'Зашифрованное вложение повреждено.', 'INVALID_CIPHERTEXT');
    if (req.body.length > maxCiphertextSize) return jsonError(res, 413, 'Зашифрованное вложение превышает лимит 100 МБ.', 'FILE_TOO_LARGE');
    try {
      const id = store.addMedia({ ownerId: req.user.id, kind: 'encrypted', mime: 'application/octet-stream', originalName: 'encrypted.bin', encrypted: true, data: req.body });
      res.status(201).json({ media: { id, size: req.body.length } });
    } catch { jsonError(res, 500, 'Не удалось сохранить зашифрованное вложение.', 'MEDIA_SAVE_FAILED'); }
  });
  app.get('/api/media/:id', requireAuth, (req, res) => {
    const media = store.getMedia(req.params.id, req.user.id);
    if (!media) return jsonError(res, 404, 'Файл не найден.', 'MEDIA_NOT_FOUND');
    serializeMediaHeaders(res, media);
  });

  app.get('/api/posts', requireAuth, (req, res) => {
    const filter = ['friends', 'recommendations', 'all'].includes(req.query.filter) ? req.query.filter : 'all';
    const posts = store.listPosts(req.user.id, req.query.mine === '1', filter);
    for (const post of posts) post.comments = store.listComments(post.id, req.user.id);
    res.json({ posts, filter });
  });
  app.post('/api/posts', requireAuth, (req, res) => {
    const content = String(req.body?.content || '').trim();
    let attachments = req.body?.attachments ?? [];
    const rawMediaId = req.body?.mediaId ? String(req.body.mediaId) : null;
    if (!Array.isArray(attachments) || attachments.length > 12) return jsonError(res, 400, 'К записи можно прикрепить не более 12 вложений.', 'INVALID_ATTACHMENTS');
    attachments = attachments.map((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
      const kind = String(item.kind || '');
      if (!['photo', 'music', 'video', 'file'].includes(kind)) return null;
      const mediaId = item.mediaId ? String(item.mediaId) : null;
      const fileId = item.fileId ? String(item.fileId) : null;
      const trackId = item.trackId ? String(item.trackId) : null;
      const expected = { photo: 'image', music: 'audio', video: 'video' }[kind];
      if (expected && (!mediaId || !store.userOwnsMedia(req.user.id, mediaId, expected))) return null;
      if (kind === 'file' && (!fileId || !store.userOwnsPostFile(req.user.id, fileId))) return null;
      if (kind === 'music' && trackId) return null;
      if (kind === 'file' && (mediaId || trackId)) return null;
      if (kind !== 'file' && fileId) return null;
      return { kind, mediaId, fileId, trackId, label: String(item.label || '').slice(0, 180) };
    });
    if (attachments.some((item) => !item)) return jsonError(res, 400, 'Одно из вложений не найдено или имеет неверный тип.', 'INVALID_ATTACHMENT');
    if (rawMediaId && !attachments.some((item) => item.kind === 'photo' && item.mediaId === rawMediaId)) {
      if (!store.userOwnsMedia(req.user.id, rawMediaId, 'image')) return jsonError(res, 400, 'Фотография не найдена или принадлежит другому пользователю.', 'INVALID_MEDIA');
      attachments.unshift({ kind: 'photo', mediaId: rawMediaId, fileId: null, trackId: null, label: '' });
    }
    if (attachments.length > 12) return jsonError(res, 400, 'К записи можно прикрепить не более 12 вложений.', 'INVALID_ATTACHMENTS');
    const pollInput = req.body?.poll;
    let poll = null;
    if (pollInput !== undefined && pollInput !== null) {
      if (!pollInput || typeof pollInput !== 'object' || Array.isArray(pollInput)) return jsonError(res, 400, 'Некорректный опрос.', 'INVALID_POLL');
      const question = typeof pollInput.question === 'string' ? pollInput.question.trim() : '';
      const options = Array.isArray(pollInput.options) ? pollInput.options.map((value) => typeof value === 'string' ? value.trim() : '') : [];
      if (!question || question.length > 200 || options.length < 2 || options.length > 6 || options.some((value) => !value || value.length > 100)) return jsonError(res, 400, 'Опрос должен содержать вопрос и от 2 до 6 вариантов.', 'INVALID_POLL');
      if (new Set(options.map((value) => value.toLocaleLowerCase('ru-RU'))).size !== options.length) return jsonError(res, 400, 'Варианты опроса должны отличаться.', 'INVALID_POLL');
      if (typeof pollInput.anonymous !== 'boolean' || typeof pollInput.multiple !== 'boolean') return jsonError(res, 400, 'Проверьте параметры опроса.', 'INVALID_POLL');
      poll = { question, options, anonymous: pollInput.anonymous, multiple: pollInput.multiple };
    }
    const location = String(req.body?.location || '').trim(); const mood = String(req.body?.mood || '').trim();
    if (content.length > 4000) return jsonError(res, 400, 'Запись должна быть короче 4000 символов.', 'POST_TOO_LONG');
    if (location.length > 120 || mood.length > 80) return jsonError(res, 400, 'Локация или настроение слишком длинные.', 'INVALID_POST_META');
    if (!content && !attachments.length && !poll) return jsonError(res, 400, 'Добавьте текст, вложение или опрос.', 'EMPTY_POST');
    const mediaId = attachments.find((item) => item.kind === 'photo')?.mediaId || null;
    const post = store.createPost({ authorId: req.user.id, content, mediaId, attachments, poll, location, mood });
    res.status(201).json({ post });
  });
  app.patch('/api/posts/:id', requireAuth, (req, res) => {
    const current = store.getPost(req.params.id, req.user.id);
    if (!current) return jsonError(res, 404, 'Запись не найдена.', 'POST_NOT_FOUND');
    if (current.author.id !== req.user.id) return jsonError(res, 403, 'Редактировать можно только свою запись.', 'POST_FORBIDDEN');
    if (typeof req.body?.content !== 'string') return jsonError(res, 400, 'Текст записи должен быть строкой.', 'INVALID_POST');
    const content = req.body.content.trim();
    if (content.length > 4000) return jsonError(res, 400, 'Запись должна быть короче 4000 символов.', 'POST_TOO_LONG');
    if (!content && !current.mediaUrl) return jsonError(res, 400, 'Добавьте текст или фотографию.', 'EMPTY_POST');
    const post = store.updatePost(req.params.id, req.user.id, content);
    if (!post) return jsonError(res, 404, 'Запись не найдена.', 'POST_NOT_FOUND');
    post.comments = store.listComments(post.id);
    res.json({ post });
  });
  app.delete('/api/posts/:id', requireAuth, (req, res) => {
    const post = store.getPost(req.params.id, req.user.id);
    if (!post) return jsonError(res, 404, 'Запись не найдена.', 'POST_NOT_FOUND');
    if (post.author.id !== req.user.id) return jsonError(res, 403, 'Удалить можно только свою запись.', 'POST_FORBIDDEN');
    if (!store.deletePost(req.params.id, req.user.id)) return jsonError(res, 404, 'Запись не найдена.', 'POST_NOT_FOUND');
    res.json({ deleted: true, id: req.params.id });
  });
  app.post('/api/posts/:id/hide', requireAuth, (req, res) => {
    const post = store.getPost(req.params.id, req.user.id);
    if (!post) return jsonError(res, 404, 'Запись не найдена.', 'POST_NOT_FOUND');
    if (post.author.id === req.user.id) return jsonError(res, 400, 'Свою запись нельзя скрыть из ленты.', 'CANNOT_HIDE_OWN_POST');
    store.hidePost(req.params.id, req.user.id);
    res.json({ hidden: true });
  });
  app.post('/api/posts/:id/report', requireAuth, (req, res) => {
    const post = store.getPost(req.params.id, req.user.id);
    if (!post) return jsonError(res, 404, 'Запись не найдена.', 'POST_NOT_FOUND');
    if (post.author.id === req.user.id) return jsonError(res, 400, 'Нельзя пожаловаться на свою запись.', 'CANNOT_REPORT_OWN_POST');
    const rawReason = req.body?.reason ?? '';
    if (typeof rawReason !== 'string' || rawReason.trim().length > 300) return jsonError(res, 400, 'Комментарий к жалобе должен быть короче 300 символов.', 'INVALID_REPORT');
    const reported = store.reportPost(req.params.id, req.user.id, rawReason.trim());
    res.status(reported ? 201 : 200).json({ reported: true, duplicate: !reported });
  });
  app.post('/api/posts/:id/like', requireAuth, (req, res) => {
    if (!store.getPost(req.params.id, req.user.id)) return jsonError(res, 404, 'Запись не найдена.', 'POST_NOT_FOUND');
    res.json(store.togglePostLike(req.params.id, req.user.id));
  });
  app.post('/api/posts/:id/vote', requireAuth, (req, res) => {
    if (!store.getPost(req.params.id, req.user.id)) return jsonError(res, 404, 'Запись не найдена.', 'POST_NOT_FOUND');
    const indexes = req.body?.optionIndexes;
    const poll = store.voteOnPoll(req.params.id, req.user.id, indexes);
    if (!poll) return jsonError(res, 400, 'Выберите допустимый вариант опроса.', 'INVALID_VOTE');
    res.json({ poll });
  });
  app.post('/api/posts/:id/comments', requireAuth, (req, res) => {
    if (!store.getPost(req.params.id, req.user.id)) return jsonError(res, 404, 'Запись не найдена.', 'POST_NOT_FOUND');
    const content = String(req.body?.content || '').trim();
    if (!content || content.length > 500) return jsonError(res, 400, 'Комментарий должен содержать от 1 до 500 символов.', 'INVALID_COMMENT');
    const comment = store.addComment(req.params.id, req.user.id, content);
    const author = store.getProfile(req.user.id, onlineSet.has(req.user.id));
    res.status(201).json({ comment: { id: comment.id, content: comment.content, createdAt: comment.created_at, author } });
  });

  app.get('/api/tracks', requireAuth, (req, res) => res.json({ tracks: store.listTracks(req.user.id) }));
  app.post('/api/tracks', requireAuth, (req, res) => {
    const title = String(req.body?.title || '').trim().slice(0, 120);
    const artist = String(req.body?.artist || '').trim().slice(0, 120);
    const mediaId = String(req.body?.mediaId || '');
    if (!title || !mediaId) return jsonError(res, 400, 'Укажите название трека и загрузите аудио.', 'INVALID_TRACK');
    if (!ensurePublicMedia(req, res, mediaId, 'audio')) return;
    const id = store.createTrack({ ownerId: req.user.id, title, artist, mediaId });
    res.status(201).json({ track: store.listTracks(req.user.id).find((track) => track.id === id) });
  });
  app.post('/api/tracks/:id/favorite', requireAuth, (req, res) => {
    try { res.json(store.toggleTrackFavorite(req.user.id, req.params.id)); }
    catch { jsonError(res, 404, 'Трек не найден.', 'TRACK_NOT_FOUND'); }
  });
  app.get('/api/clips', requireAuth, (req, res) => res.json({ clips: store.listClips(req.user.id) }));
  app.post('/api/clips', requireAuth, (req, res) => {
    const caption = String(req.body?.caption || '').trim().slice(0, 500);
    const mediaId = String(req.body?.mediaId || '');
    if (!mediaId || !ensurePublicMedia(req, res, mediaId, 'video')) return;
    const id = store.createClip({ ownerId: req.user.id, caption, mediaId });
    res.status(201).json({ clip: store.listClips(req.user.id).find((clip) => clip.id === id) });
  });
  app.post('/api/clips/:id/like', requireAuth, (req, res) => {
    try { res.json(store.toggleClipLike(req.params.id, req.user.id)); }
    catch { jsonError(res, 404, 'Ритм не найден.', 'CLIP_NOT_FOUND'); }
  });
  app.post('/api/clips/:id/comments', requireAuth, (req, res) => {
    if (!store.getClip(req.params.id, req.user.id)) return jsonError(res, 404, 'Ритм не найден или недоступен.', 'CLIP_NOT_FOUND');
    const content = String(req.body?.content || '').trim();
    if (!content || content.length > 500) return jsonError(res, 400, 'Комментарий должен содержать от 1 до 500 символов.', 'INVALID_COMMENT');
    const comment = store.addClipComment(req.params.id, req.user.id, content);
    const author = store.getProfile(req.user.id, onlineSet.has(req.user.id));
    res.status(201).json({ comment: { id: comment.id, content: comment.content, createdAt: comment.created_at, author } });
  });

  app.use('/api', (req, res) => jsonError(res, 404, 'Такого API-метода нет.', 'NOT_FOUND'));
  app.use(express.static(PUBLIC_DIR, { index: 'index.html', dotfiles: 'deny', maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));
  app.get('*', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'index.html')));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.type === 'entity.too.large') return jsonError(res, 413, 'Запрос слишком большой.', 'REQUEST_TOO_LARGE');
    console.error('HTTP error:', error.message);
    return jsonError(res, 500, 'Внутренняя ошибка сервера.', 'SERVER_ERROR');
  });

  io.use((socket, next) => {
    const token = parseCookies(socket.handshake.headers.cookie)[COOKIE_NAME];
    const account = store.getSessionAccount(token);
    if (!account || account.deactivated_at) return next(new Error('Требуется активный аккаунт'));
    socket.data.userId = account.id;
    socket.data.sessionHash = sha256(token);
    next();
  });
  io.on('connection', (socket) => {
    const userId = socket.data.userId;
    onlineCounts.set(userId, (onlineCounts.get(userId) || 0) + 1);
    socket.join(`user:${userId}`);
    socket.join(`session:${socket.data.sessionHash}`);
    io.emit('presence:update', { userId, online: store.isOnlineVisible(userId) && onlineSet.has(userId) });
    socket.on('chat:typing', (payload) => {
      const recipientId = typeof payload === 'string' ? payload : payload?.recipientId;
      const typing = typeof payload === 'object' && Boolean(payload?.typing);
      if (typeof recipientId === 'string' && recipientId !== userId && store.getAccount(recipientId) && store.canMessage(userId, recipientId)) {
        io.to(`user:${recipientId}`).emit('chat:typing', { userId, typing });
      }
    });
    socket.on('disconnect', () => {
      const count = Math.max(0, (onlineCounts.get(userId) || 1) - 1);
      if (count) onlineCounts.set(userId, count);
      else onlineCounts.delete(userId);
      if (!count) io.emit('presence:update', { userId, online: false });
    });
  });

  return {
    app, server, io, store,
    listen(port = 0, host = '127.0.0.1') { return new Promise((resolve) => server.listen(port, host, () => resolve(server.address()))); },
    close() {
      clearInterval(sessionCleanup);
      return new Promise((resolve, reject) => {
        io.close(() => { try { store.close(); resolve(); } catch (error) { reject(error); } });
      });
    }
  };
}

if (require.main === module) {
  const application = createApplication();
  application.server.listen(PORT, '0.0.0.0', () => {
    console.log(`ПУЛЬС запущен на порту ${PORT}`);
  });
  const shutdown = () => application.close().finally(() => process.exit(0));
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = { createApplication, sniffMime, CSP };
