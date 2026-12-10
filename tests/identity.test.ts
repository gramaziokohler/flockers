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
