const enc = new TextEncoder();
const PBKDF2_ITERATIONS = 310_000;

function toBase64Url(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  const chunk = 0x8000;
  for (let offset = 0; offset < data.length; offset += chunk) binary += String.fromCharCode(...data.subarray(offset, offset + chunk));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
function fromBase64Url(value) {
  const normalized = String(value).replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(normalized + '='.repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function privateKeyFromJwk(jwk) {
  return crypto.subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
}
async function importPeerKey(jwk) {
  return crypto.subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
}
async function deriveConversationKey(privateKey, peerPublicKey, userId, peerId) {
  if (!privateKey || !peerPublicKey || !userId || !peerId) throw new Error('Не найден ключ собеседника для этого диалога.');
  const publicKey = await importPeerKey(peerPublicKey);
  const sharedSecret = await crypto.subtle.deriveBits({ name: 'ECDH', public: publicKey }, privateKey, 256);
  const hkdfKey = await crypto.subtle.importKey('raw', sharedSecret, 'HKDF', false, ['deriveKey']);
  const identity = [userId, peerId].sort().join(':');
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: enc.encode('pulse-e2ee-v1'), info: enc.encode(`conversation:${identity}`) },
    hkdfKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function wrapPrivateKey(privateJwk, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const passwordKey = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  const wrappingKey = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS },
    passwordKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, wrappingKey, enc.encode(JSON.stringify(privateJwk)));
  return {
    algorithm: 'PBKDF2-AES-GCM', salt: toBase64Url(salt), iv: toBase64Url(iv),
    ciphertext: toBase64Url(new Uint8Array(ciphertext)), iterations: PBKDF2_ITERATIONS
  };
}

export async function createIdentity(password) {
  if (!globalThis.crypto?.subtle) throw new Error('Нужен безопасный контекст HTTPS или localhost для Web Crypto.');
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const publicKey = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const privateJwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const privateKey = await privateKeyFromJwk(privateJwk);
  const keyBackup = await wrapPrivateKey(privateJwk, password);
  return { publicKey, privateKey, keyBackup };
}

async function unwrapPrivateKey(password, backup) {
  if (!backup || backup.algorithm !== 'PBKDF2-AES-GCM') throw new Error('Не найдена зашифрованная копия ключа.');
  const salt = fromBase64Url(backup.salt);
  const iv = fromBase64Url(backup.iv);
  const passwordKey = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  const wrappingKey = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: backup.iterations },
    passwordKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, wrappingKey, fromBase64Url(backup.ciphertext));
  return JSON.parse(new TextDecoder().decode(plain));
}

export async function unlockIdentity(password, backup) {
  if (!globalThis.crypto?.subtle) throw new Error('Web Crypto недоступен в этом браузере.');
  return privateKeyFromJwk(await unwrapPrivateKey(password, backup));
}

export async function rewrapIdentityBackup(currentPassword, newPassword, backup) {
  if (!globalThis.crypto?.subtle) throw new Error('Web Crypto недоступен в этом браузере.');
  const privateJwk = await unwrapPrivateKey(currentPassword, backup);
  return wrapPrivateKey(privateJwk, newPassword);
}

export async function encryptPayload(privateKey, peerPublicKey, userId, peerId, payload) {
  const key = await deriveConversationKey(privateKey, peerPublicKey, userId, peerId);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = enc.encode(JSON.stringify(payload));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
  return { iv: toBase64Url(iv), ciphertext: toBase64Url(new Uint8Array(encrypted)) };
}

export async function decryptPayload(privateKey, peerPublicKey, userId, peerId, iv, ciphertext) {
  const key = await deriveConversationKey(privateKey, peerPublicKey, userId, peerId);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64Url(iv) }, key, fromBase64Url(ciphertext));
  return JSON.parse(new TextDecoder().decode(plain));
}

export async function encryptAttachment(privateKey, peerPublicKey, userId, peerId, bytes) {
  const key = await deriveConversationKey(privateKey, peerPublicKey, userId, peerId);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
  return { iv: toBase64Url(iv), ciphertext: new Uint8Array(ciphertext) };
}

export async function decryptAttachment(privateKey, peerPublicKey, userId, peerId, iv, ciphertext) {
  const key = await deriveConversationKey(privateKey, peerPublicKey, userId, peerId);
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64Url(iv) }, key, ciphertext);
}
