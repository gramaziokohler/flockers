import './style.css';
import { backend, control, fetchResult, session, sessionUrl } from './connection.ts';
import { errorText, inside } from './ui.ts';

const root = document.querySelector<HTMLElement>('#app')!;

function home() {
  const needsBackend = location.hostname.endsWith('.github.io') && !import.meta.env.VITE_API_URL;
  root.innerHTML = `<div class="shell home-shell">
    <header class="topbar"><span class="wordmark">FLOCKERS</span></header>
    <section class="hero">
      <div class="hero-copy">
        <h1>Many screens.<br>One scene.</h1>
        <p>Arrange phones on a table, scan them with a camera, and turn the gaps between them into part of the artwork.</p>
        <form>
          <details ${needsBackend ? 'open' : ''}><summary>Session service</summary><label>HTTPS service address<input name="api" type="url" placeholder="https://" autocomplete="url" spellcheck="false"></label></details>
          <button class="primary" type="submit">Create a session</button>
          <p class="notice" role="status" hidden></p>
        </form>
      </div>
      <div class="hero-art" aria-hidden="true"><div class="art-field"><i></i><i></i><i></i><i></i></div></div>
    </section>
  </div>`;
  const form = inside<HTMLFormElement>(root, 'form');
  const address = inside<HTMLInputElement>(form, '[name=api]');
  const button = inside<HTMLButtonElement>(form, 'button');
  const status = inside(form, '.notice');
  address.value = localStorage.getItem('flockers:api') || '';
  form.onsubmit = async event => {
    event.preventDefault();
    button.disabled = true;
    status.hidden = true;
    const value = address.value.trim();
    try {
      if (!value && needsBackend) throw Error('Enter the HTTPS address of your FLOCKERS session service.');
      const api = value ? backend(value) : backend();
      let created: { id: string; control: string };
      try { created = await fetchResult(`${api}/api/sessions`, { method: 'POST' }); }
      catch (error) {
        if (error instanceof SyntaxError || error instanceof TypeError) throw Error('Could not reach the FLOCKERS session service. Check its address and try again.');
        throw error;
      }
      if (value) localStorage.setItem('flockers:api', api);
      else localStorage.removeItem('flockers:api');
      location.assign(sessionUrl(created.id, api, created.control));
    } catch (error) {
      status.textContent = errorText(error);
      status.hidden = false;
      button.disabled = false;
    }
  };
}

try {
  if (session && !/^[a-f0-9]{12}$/.test(session)) throw Error('This session link is incomplete. Ask the organizer for the join link.');
  if (session && control) (await import('./controller.ts')).controller(root);
  else if (session) (await import('./display.ts')).display(root);
  else home();
} catch (error) {
  root.innerHTML = '<div class="shell"><p class="wordmark">FLOCKERS</p><p class="notice" role="alert"></p><a class="button" href="./">Back to FLOCKERS</a></div>';
  inside(root, '.notice').textContent = errorText(error);
}
