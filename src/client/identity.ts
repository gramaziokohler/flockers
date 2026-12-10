function encode(bytes: ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function decode(encoded: string) {
  return Uint8Array.from(atob(encoded.replaceAll('-', '+').replaceAll('_', '/')), character => character.charCodeAt(0));
}

const keyOptions = { name: 'ECDSA', namedCurve: 'P-256' };
const signOptions = { name: 'ECDSA', hash: 'SHA-256' };

export async function createIdentity() {
  const keys = await crypto.subtle.generateKey(keyOptions, true, ['sign', 'verify']);
  const [publicKey, privateKey] = await Promise.all([
    crypto.subtle.exportKey('raw', keys.publicKey),
    crypto.subtle.exportKey('pkcs8', keys.privateKey),
  ]);
  return { publicKey: encode(publicKey), privateKey: encode(privateKey) };
}

export const importPublicKey = (key: string) => crypto.subtle.importKey('raw', decode(key), keyOptions, false, ['verify']);
export const importPrivateKey = (key: string) => crypto.subtle.importKey('pkcs8', decode(key), keyOptions, false, ['sign']);
export const challenge = (room: string, guest: string, host: string, nonce: string) =>
  new TextEncoder().encode(JSON.stringify(['flockers-v1', room, guest, host, nonce]));

export async function sign(key: CryptoKey, message: Uint8Array<ArrayBuffer>) {
  return encode(await crypto.subtle.sign(signOptions, key, message));
}

export async function verify(key: CryptoKey, proof: string, message: Uint8Array<ArrayBuffer>) {
  if (!/^[a-z0-9_-]{86}$/i.test(proof)) return false;
  return crypto.subtle.verify(signOptions, key, decode(proof), message);
}
