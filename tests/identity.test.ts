import assert from 'node:assert/strict';
import test from 'node:test';
import { challenge, createIdentity, importPrivateKey, importPublicKey, sign, verify } from '../src/client/identity.ts';

test('controller authentication binds a proof to the room, peers, and current challenge', async () => {
  const identity = await createIdentity();
  const impostor = await createIdentity();
  const publicKey = await importPublicKey(identity.publicKey);
  const privateKey = await importPrivateKey(identity.privateKey);
  const message = challenge('room', 'display', 'controller', 'nonce');
  const proof = await sign(privateKey, message);
  assert.equal(await verify(publicKey, proof, message), true);
  assert.equal(await verify(publicKey, proof, challenge('room', 'display', 'impostor', 'nonce')), false);
  assert.equal(await verify(publicKey, proof, challenge('room', 'display', 'controller', 'new nonce')), false);
  assert.equal(await verify(await importPublicKey(impostor.publicKey), proof, message), false);
});

test('join codes are derived from the controller key and resolve to one session', async () => {
  const { sessionCode, codeSession, normalizeCode, formatCode } = await import('../src/client/identity.ts');
  const identity = await createIdentity();
  const other = await createIdentity();
  const code = await sessionCode(identity.publicKey);
  assert.match(code, /^[0-9A-HJKMNP-TV-Z]{6}$/);
  assert.equal(await sessionCode(identity.publicKey), code);
  assert.notEqual(await sessionCode(other.publicKey), code);
  assert.match(await codeSession(code), /^[a-f0-9]{24}$/);
  assert.equal(await codeSession(code), await codeSession(code));
  assert.equal(normalizeCode(` ${formatCode(code).toLowerCase()} `), code);
  assert.equal(normalizeCode('k7q-4m2'), 'K7Q4M2');
  assert.equal(normalizeCode('OIL 123'), '011123');
  assert.equal(normalizeCode('ABC12'), null);
  assert.equal(normalizeCode('ABCU12'), null);
});
