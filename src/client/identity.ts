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

// Short join codes. The code is a hash of the controller's public key, so a display that
// only knows the code can still check the key the controller hands it during the handshake.
// The session (and so the signalling room) is in turn derived from the code.
const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const CODE_LENGTH = 6;

async function digest(text: string) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

export async function sessionCode(publicKey: string) {
  const bytes = await digest(`flockers-code-v1:${publicKey}`);
  let bits = 0;
  for (const byte of bytes.subarray(0, 4)) bits = bits * 256 + byte;
  let code = '';
  for (let index = 0; index < CODE_LENGTH; index++) {
    code = CODE_ALPHABET[bits % 32] + code;
    bits = Math.floor(bits / 32);
  }
  return code;
}

export async function codeSession(code: string) {
  const bytes = await digest(`flockers-room-v1:${code}`);
  return [...bytes.subarray(0, 12)].map(value => value.toString(16).padStart(2, '0')).join('');
}

// Forgiving input: case, spaces and dashes are ignored; O, I and L read as 0, 1 and 1.
export function normalizeCode(input: string) {
  const code = input.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return code.length === CODE_LENGTH && [...code].every(character => CODE_ALPHABET.includes(character)) ? code : null;
}

export const formatCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;
