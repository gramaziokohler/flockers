import './style.css';
import { code, control, drop, publicKey, resolveCode, session } from './connection.ts';
import { errorText, inside } from './ui.ts';

const root = document.querySelector<HTMLElement>('#app')!;

try {
  await resolveCode();
  const validKey = Boolean(publicKey && /^[a-z0-9_-]{87}$/i.test(publicKey));
  if (session && (!/^[a-f0-9]{24}$/.test(session) || (!validKey && (!code || control)))) throw Error('This session link is incomplete. Ask the organizer for the join link.');
  if (session && control) await (await import('./controller.ts')).controller(root);
  else if (session && drop) (await import('./drop.ts')).dropPage(root);
  else if (session) (await import('./display.ts')).display(root);
  else (await import('./home.ts')).home(root);
} catch (error) {
  root.innerHTML = '<div class="shell"><p class="wordmark">FLOCKERS</p><p class="notice" role="alert"></p><a class="button" href="./">Back to FLOCKERS</a></div>';
  inside(root, '.notice').textContent = errorText(error);
}
