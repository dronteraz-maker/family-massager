'use strict';

const crypto = require('node:crypto');

const PASSWORD_ITERATIONS = 310_000;
const PASSWORD_KEY_LENGTH = 32;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function passwordRecord(salt, derived, iterations = PASSWORD_ITERATIONS) {
  return { salt: salt.toString('hex'), hash: derived.toString('hex'), iterations };
}
function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = crypto.pbkdf2Sync(password, salt, PASSWORD_ITERATIONS, PASSWORD_KEY_LENGTH, 'sha256');
  return passwordRecord(salt, derived);
}
function hashPasswordAsync(password) {
  const salt = crypto.randomBytes(16);
  return new Promise((resolve, reject) => {
    crypto.pbkdf2(password, salt, PASSWORD_ITERATIONS, PASSWORD_KEY_LENGTH, 'sha256', (error, derived) => {
      if (error) reject(error); else resolve(passwordRecord(salt, derived));
    });
  });
}
function validatePasswordRecord(user) {
  const iterations = Number(user.password_iterations);
  const salt = Buffer.from(String(user.password_salt || ''), 'hex');
  const expected = Buffer.from(String(user.password_hash || ''), 'hex');
  if (!Number.isInteger(iterations) || iterations < 100_000 || iterations > 1_000_000 || salt.length !== 16 || expected.length !== PASSWORD_KEY_LENGTH) {
    throw new Error('Некорректная запись пароля.');
  }
  return { iterations, salt, expected };
}
function verifyPassword(password, user) {
  const { iterations, salt, expected } = validatePasswordRecord(user);
  const derived = crypto.pbkdf2Sync(password, salt, iterations, expected.length, 'sha256');
  return crypto.timingSafeEqual(expected, derived);
}
function verifyPasswordAsync(password, user) {
  const { iterations, salt, expected } = validatePasswordRecord(user);
  return new Promise((resolve, reject) => {
    crypto.pbkdf2(password, salt, iterations, expected.length, 'sha256', (error, derived) => {
      if (error) reject(error); else resolve(crypto.timingSafeEqual(expected, derived));
    });
  });
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function createSessionToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function parseCookies(header = '') {
  const output = Object.create(null);
  for (const item of header.split(';')) {
    const separator = item.indexOf('=');
    if (separator < 1) continue;
    const name = item.slice(0, separator).trim();
    const value = item.slice(separator + 1).trim();
    try { output[name] = decodeURIComponent(value); } catch { /* Ignore malformed cookie values. */ }
  }
  return output;
}

function normalizeLogin(value) {
  return String(value || '').trim().toLocaleLowerCase('en-US');
}

const PROFILE_FIELD_LIMITS = Object.freeze({
  bio: 600, city: 100, birthDate: 10, education: 160, work: 160, interests: 240
});
function validateProfileFields(input = {}, { partial = false } = {}) {
  const fields = {};
  for (const [key, maxLength] of Object.entries(PROFILE_FIELD_LIMITS)) {
    if (partial && !Object.hasOwn(input, key)) continue;
    const raw = input[key];
    if (raw !== undefined && typeof raw !== 'string') throw new Error('Поля анкеты должны быть текстовыми.');
    const value = (raw ?? '').normalize('NFC').replace(/\r\n?/g, '\n').trim();
    if (value.length > maxLength) throw new Error(`Поле «${key}» должно содержать не более ${maxLength} символов.`);
    if (key === 'birthDate' && value) {
      const parsed = new Date(`${value}T00:00:00.000Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value || value > new Date().toISOString().slice(0, 10)) {
        throw new Error('Укажите корректную дату рождения не позднее сегодняшнего дня.');
      }
    }
    fields[key] = value;
  }
  return fields;
}

function validateRegistration(input = {}) {
  const fullName = String(input.fullName || '').trim().replace(/\s+/g, ' ');
  const username = String(input.username || '').trim().replace(/^@/, '').toLocaleLowerCase('en-US');
  const login = normalizeLogin(input.login);
  const password = String(input.password || '');

  if (fullName.length < 2 || fullName.length > 80) throw new Error('Укажите имя и фамилию (от 2 до 80 символов).');
  if (!/^[a-z0-9_]{3,24}$/.test(username)) throw new Error('Никнейм: 3–24 латинских символа, цифры или подчёркивание.');
  if (login.length < 3 || login.length > 254 || /\s/.test(login)) throw new Error('Введите корректный email или логин.');
  if (password.length < 10 || password.length > 128) throw new Error('Пароль должен содержать от 10 до 128 символов.');

  const publicKey = validatePublicKey(input.publicKey);
  const keyBackup = validateKeyBackup(input.keyBackup);
  const profile = validateProfileFields(input);
  if (!profile.city) throw new Error('Укажите город — это поле обязательно для регистрации.');
  if (!profile.birthDate) throw new Error('Укажите дату рождения — это поле обязательно для регистрации.');
  return { fullName, username, login, password, publicKey, keyBackup, ...profile };
}

function validatePublicKey(value) {
  let key = value;
  if (typeof value === 'string') {
    try { key = JSON.parse(value); } catch { throw new Error('Не удалось проверить ключ шифрования.'); }
  }
  if (!key || key.kty !== 'EC' || key.crv !== 'P-256' || !/^[A-Za-z0-9_-]{30,64}$/.test(key.x || '') || !/^[A-Za-z0-9_-]{30,64}$/.test(key.y || '')) {
    throw new Error('Некорректный публичный ключ ECDH.');
  }
  return JSON.stringify({ kty: 'EC', crv: 'P-256', x: key.x, y: key.y, ext: true, key_ops: [] });
}

function validateKeyBackup(value) {
  let backup = value;
  if (typeof value === 'string') {
    try { backup = JSON.parse(value); } catch { throw new Error('Не удалось сохранить резервную копию ключа.'); }
  }
  if (!backup || backup.algorithm !== 'PBKDF2-AES-GCM' || !/^[A-Za-z0-9_-]{20,32}$/.test(backup.salt || '') || !/^[A-Za-z0-9_-]{14,24}$/.test(backup.iv || '') || !/^[A-Za-z0-9_-]{100,8192}$/.test(backup.ciphertext || '') || !Number.isInteger(backup.iterations) || backup.iterations < 150_000 || backup.iterations > 1_000_000) {
    throw new Error('Некорректная резервная копия приватного ключа.');
  }
  return JSON.stringify({ algorithm: backup.algorithm, salt: backup.salt, iv: backup.iv, ciphertext: backup.ciphertext, iterations: backup.iterations });
}

function validateMessageEnvelope(input = {}) {
  const iv = String(input.iv || '');
  const ciphertext = String(input.ciphertext || '');
  if (!/^[A-Za-z0-9_-]{16}$/.test(iv)) throw new Error('Некорректный IV сообщения.');
  if (!/^[A-Za-z0-9_-]{20,65536}$/.test(ciphertext)) throw new Error('Сообщение пустое или слишком большое.');
  return { iv, ciphertext };
}

module.exports = {
  PASSWORD_ITERATIONS,
  PASSWORD_KEY_LENGTH,
  SESSION_TTL_MS,
  hashPassword,
  hashPasswordAsync,
  verifyPassword,
  verifyPasswordAsync,
  sha256,
  createSessionToken,
  parseCookies,
  normalizeLogin,
  validateProfileFields,
  validateRegistration,
  validatePublicKey,
  validateKeyBackup,
  validateMessageEnvelope
};
