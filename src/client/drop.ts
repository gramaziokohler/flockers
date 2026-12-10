import '@fontsource/league-gothic/latin-400.css';
import '@fontsource/saira-extra-condensed/latin-400.css';
import '@fontsource/saira-extra-condensed/latin-600.css';
import './home.css';
import { encodePhoto, loadFile } from './camera.ts';
import { code, publicKey, session } from './connection.ts';
import { PeerConnection } from './peers.ts';
import { errorText, inside } from './ui.ts';

const photoLimit = 2 * 1024 * 1024;

// Shrink until the photograph fits what the controller accepts.
async function prepare(file: File) {
  for (const [edge, quality] of [[1800, .84], [1400, .78], [1100, .72]] as const) {
    const blob = await encodePhoto(await loadFile(file, edge), quality);
    if (blob.size <= photoLimit) return blob;
  }
  throw Error('This photograph is too large to send. Try another one.');
}

export function dropPage(root: HTMLElement) {
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', '#efe4cc');
  root.innerHTML = `<div class="noir noir-drop">
    <section class="noir-wall">
      <h1 class="noir-title">Photo drop</h1>
      <p class="noir-tagline">Put a picture on the table.</p>
      <figure class="drop-print" hidden></figure>
    </section>
    <section class="noir-table">
      <div class="billing">
        <p class="billing-stars" data-status role="status">Finding the table…</p>
        <div class="drop-actions">
          <label class="drop-take">
            <input type="file" accept="image/*" capture="environment" disabled>
            <span>Take a photo</span>
            <svg viewBox="0 0 40 16" aria-hidden="true"><path d="M0 8h36M29 1l7 7-7 7" /></svg>
          </label>
          <label class="drop-choose"><input type="file" accept="image/*" disabled><span>Choose from your photos</span></label>
        </div>
        <p class="billing-error" role="alert" hidden></p>
        <p class="billing-hint">The organizer decides when your photo goes on the table. Only send photos of people who are happy to be on it.</p>
        <p class="billing-fine">Your photo goes straight to the organizer’s phone <span aria-hidden="true">·</span> nothing is uploaded or kept</p>
      </div>
    </section>
  </div>`;

  const status = inside(root, '[data-status]');
  const error = inside(root, '.billing-error');
  const inputs = [...root.querySelectorAll<HTMLInputElement>('input[type=file]')];
  const print = inside(root, '.drop-print');
  const connection = new PeerConnection({
    session: session!, publicKey: publicKey ?? undefined, code: code ?? undefined, identity: crypto.randomUUID(), role: 'drop',
  });
  let sending = false;
  let sent = 0;

  function ready() {
    const linked = connection.connected && !sending;
    for (const input of inputs) input.disabled = !linked;
  }

  connection.on('connect', () => {
    status.textContent = sent ? 'Back at the table. Send another?' : 'Connected to the table';
    ready();
  });
  connection.on('session:error', message => {
    error.textContent = message;
    error.hidden = false;
    ready();
  });

  for (const input of inputs) {
    input.onchange = async () => {
      const file = input.files?.[0];
      input.value = '';
      if (!file || sending) return;
      sending = true;
      error.hidden = true;
      ready();
      status.textContent = 'Sending…';
      try {
        const blob = await prepare(file);
        await connection.dropPhoto(blob);
        sent++;
        const url = URL.createObjectURL(blob);
        const preview = new Image();
        preview.alt = 'The photograph you sent';
        preview.onload = () => URL.revokeObjectURL(url);
        preview.src = url;
        print.replaceChildren(preview);
        print.hidden = false;
        status.textContent = sent === 1 ? 'Sent. It’s with the organizer.' : `Sent ${sent} photos. Keep them coming.`;
      } catch (failure) {
        status.textContent = connection.connected ? 'Connected to the table' : 'Finding the table…';
        error.textContent = errorText(failure);
        error.hidden = false;
      } finally {
        sending = false;
        ready();
      }
    };
  }

  void connection.connect();
}
