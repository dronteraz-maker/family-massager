'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { readFile } = require('node:fs/promises');

globalThis.crypto ||= crypto.webcrypto;
let secure;

test.before(async () => {
  const source = await readFile(require('node:path').join(__dirname, '..', 'public', 'secure.js'), 'utf8');
  secure = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
});

test('ECDH conversation encryption is interoperable and private keys require the account password', async () => {
  const alice = await secure.createIdentity('A-strong-password-482!');
  const bob = await secure.createIdentity('Another-strong-password-638!');
  const message = { type: 'text', text: 'Привет, сообщение хранится только в шифротексте.' };
  const envelope = await secure.encryptPayload(alice.privateKey, bob.publicKey, 'alice', 'bob', message);
  assert.match(envelope.iv, /^[A-Za-z0-9_-]{16}$/);
  assert.notEqual(envelope.ciphertext, Buffer.from(JSON.stringify(message)).toString('base64url'));
  assert.deepEqual(
    await secure.decryptPayload(bob.privateKey, alice.publicKey, 'bob', 'alice', envelope.iv, envelope.ciphertext),
    message
  );

  const plainAttachment = new TextEncoder().encode('binary voice/photo attachment');
  const encryptedAttachment = await secure.encryptAttachment(alice.privateKey, bob.publicKey, 'alice', 'bob', plainAttachment);
  const decryptedAttachment = await secure.decryptAttachment(
    bob.privateKey, alice.publicKey, 'bob', 'alice', encryptedAttachment.iv, encryptedAttachment.ciphertext
  );
  assert.deepEqual(new Uint8Array(decryptedAttachment), plainAttachment);

  const restored = await secure.unlockIdentity('A-strong-password-482!', alice.keyBackup);
  assert.deepEqual(
    await secure.decryptPayload(restored, bob.publicKey, 'alice', 'bob', envelope.iv, envelope.ciphertext),
    message
  );
  await assert.rejects(secure.unlockIdentity('incorrect password', alice.keyBackup));
  await assert.rejects(secure.decryptPayload(bob.privateKey, alice.publicKey, 'wrong-user', 'alice', envelope.iv, envelope.ciphertext));
});
