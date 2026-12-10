import './style.css';
import { control, createSession, publicKey, session } from './connection.ts';
import { errorText, inside } from './ui.ts';

const root = document.querySelector<HTMLElement>('#app')!;

function home() {
  root.innerHTML = `<div class="shell home-shell">
    <header class="topbar"><span class="wordmark">FLOCKERS</span></header>
    <section class="hero">
      <div class="hero-copy">
        <h1>Bring your own pixels</h1>
        <p>Arrange phones on a table, scan them with a camera, and turn the gaps between them into part of the artwork.</p>
        <form>
          <button class="primary" type="submit">Create a session</button>
          <p class="notice" role="status" hidden></p>
        </form>
      </div>
      <div class="hero-art" aria-hidden="true"><div class="art-field"><i></i><i></i><i></i><i></i></div></div>
    </section>
  </div>`;
  const form = inside<HTMLFormElement>(root, 'form');
  const button = inside<HTMLButtonElement>(form, 'button');
  const status = inside(form, '.notice');
  form.onsubmit = async event => {
    event.preventDefault();
    button.disabled = true;
    status.hidden = true;
    try {
      location.assign(await createSession());
    } catch (error) {
      status.textContent = errorText(error);
      status.hidden = false;
      button.disabled = false;
    }
  };
}

try {
  if (session && (!/^[a-f0-9]{24}$/.test(session) || !publicKey || !/^[a-z0-9_-]{87}$/i.test(publicKey))) throw Error('This session link is incomplete. Ask the organizer for the join link.');
  if (session && control) (await import('./controller.ts')).controller(root);
  else if (session) (await import('./display.ts')).display(root);
  else home();
} catch (error) {
  root.innerHTML = '<div class="shell"><p class="wordmark">FLOCKERS</p><p class="notice" role="alert"></p><a class="button" href="./">Back to FLOCKERS</a></div>';
  inside(root, '.notice').textContent = errorText(error);
}
