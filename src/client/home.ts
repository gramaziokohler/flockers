import '@fontsource/league-gothic/latin-400.css';
import '@fontsource/saira-extra-condensed/latin-400.css';
import '@fontsource/saira-extra-condensed/latin-600.css';
import './home.css';
import { createSession, joinUrl } from './connection.ts';
import { CODE_LENGTH, normalizeCode } from './identity.ts';
import { errorText, inside } from './ui.ts';

// Two inks on cream stock.
const INK = '#16130f';
const AMBER = '#e2a72e';
const CREAM = '#efe4cc';

type Phone = { dx: number; w: number; h: number; tilt: number; depth: number };

// Offsets and sizes in scene units; depth is how much the wall magnifies the shadow.
const PHONES: Phone[] = [
  { dx: -28, w: 7, h: 15, tilt: -5, depth: 2.3 },
  { dx: -17.5, w: 6, h: 13, tilt: 4, depth: 2.9 },
  { dx: -5.5, w: 11.5, h: 17, tilt: -1.5, depth: 2.1 },
  { dx: 8.5, w: 6.5, h: 14.5, tilt: 6, depth: 2.6 },
  { dx: 18, w: 6, h: 12, tilt: -7, depth: 3.1 },
  { dx: 28.5, w: 9.5, h: 7.5, tilt: 2.5, depth: 2.4 },
];

type Point = { x: number; y: number };

export function home(root: HTMLElement) {
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', CREAM);
  root.innerHTML = `<div class="noir">
    <section class="noir-wall">
      <h1 class="noir-title">Flockers</h1>
      <p class="noir-tagline">Bring your own pixels.</p>
    </section>
    <canvas class="noir-shadows" aria-hidden="true"></canvas>
    <div class="noir-wall noir-lit" aria-hidden="true">
      <p class="noir-title">Flockers</p>
      <p class="noir-tagline">Bring your own pixels.</p>
    </div>
    <canvas class="noir-scene" aria-hidden="true"></canvas>
    <section class="noir-table">
      <div class="billing">
        <p class="billing-stars"><small>Starring</small> your phone <small>and</small> everyone else’s</p>
        <p class="billing-plot">Lay them on the table <span aria-hidden="true">·</span> scan them from above <span aria-hidden="true">·</span> the gaps are part of the picture</p>
        <form class="billing-action">
          <button type="submit">
            <span data-label aria-live="polite">Create a session</span>
            <svg viewBox="0 0 40 16" aria-hidden="true"><path d="M0 8h36M29 1l7 7-7 7" /></svg>
          </button>
          <p class="billing-hint">Open this on the phone that will hold the camera. Guests join with the code or QR it gives you.</p>
          <p class="billing-error" role="alert" hidden></p>
        </form>
        <form class="billing-join">
          <label for="join-code">Got a code?</label>
          <input id="join-code" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" inputmode="text" maxlength="9" placeholder="K7Q 4M2" aria-describedby="join-error">
          <button type="submit">Join</button>
          <button type="submit" class="billing-drop" data-drop>Or drop a photo with this code</button>
          <p class="billing-error" id="join-error" role="alert" hidden></p>
        </form>
        <p class="billing-fine">No app <span aria-hidden="true">·</span> no accounts <span aria-hidden="true">·</span> now showing on a table near you this Christmas</p>
      </div>
      <dl class="credits">
        <div><dt>Directed by</dt><dd>Whoever holds the camera</dd></div>
        <div><dt>Cast</dt><dd>Up to 25 phones, any size</dd></div>
        <div><dt>Shot on</dt><dd>One photo from above</dd></div>
        <div><dt>Running time</dt><dd>Until the batteries give out</dd></div>
      </dl>
    </section>
  </div>`;

  const form = inside<HTMLFormElement>(root, 'form');
  const button = inside<HTMLButtonElement>(form, 'button');
  const label = inside(button, '[data-label]');
  const error = inside(form, '.billing-error');
  form.onsubmit = async event => {
    event.preventDefault();
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    label.textContent = 'Rolling the film…';
    error.hidden = true;
    try {
      location.assign(await createSession());
    } catch (failure) {
      error.textContent = errorText(failure);
      error.hidden = false;
      button.disabled = false;
      button.removeAttribute('aria-busy');
      label.textContent = 'Create a session';
    }
  };

  const join = inside<HTMLFormElement>(root, '.billing-join');
  const field = inside<HTMLInputElement>(join, 'input');
  const joinError = inside(join, '.billing-error');
  field.oninput = () => { joinError.hidden = true; field.removeAttribute('aria-invalid'); };
  join.onsubmit = event => {
    event.preventDefault();
    const code = normalizeCode(field.value);
    const dropping = (event.submitter as HTMLElement | null)?.hasAttribute('data-drop');
    if (code) {
      location.assign(joinUrl(code, dropping ? 'drop' : undefined));
      return;
    }
    joinError.textContent = field.value.trim()
      ? `A code has ${CODE_LENGTH} letters and numbers. Check it with the organizer.`
      : 'Type the code from the organizer’s screen.';
    joinError.hidden = false;
    field.setAttribute('aria-invalid', 'true');
    field.focus();
  };

  stage(inside(root, '.noir'));
}

function stage(noir: HTMLElement) {
  const shadows = inside<HTMLCanvasElement>(noir, '.noir-shadows');
  const scene = inside<HTMLCanvasElement>(noir, '.noir-scene');
  const table = inside(noir, '.noir-table');
  const lit = inside(noir, '.noir-lit');
  const shadowContext = shadows.getContext('2d')!;
  const sceneContext = scene.getContext('2d')!;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let width = 0;
  let height = 0;
  let tableTop = 0;
  let unit = 1;
  let centre = 0;
  let lean = 0;
  let target = 0;
  let frame = 0;
  let throwFactor = 1;

  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    width = noir.clientWidth;
    height = noir.clientHeight;
    tableTop = table.offsetTop;
    const narrow = width < 720;
    unit = Math.min(width / (narrow ? 70 : 125), tableTop / 52);
    centre = width * (narrow ? 0.5 : 0.66);
    // Small phones on a narrow screen need a longer throw to reach the title.
    throwFactor = narrow ? 1.45 : 1;
    for (const canvas of [shadows, scene]) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      canvas.getContext('2d')!.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    draw(performance.now());
  }

  // A standing phone: a rectangle pivoting on the middle of its base.
  function body(phone: Phone, inset = 0, insetTop = inset): Point[] {
    const angle = phone.tilt * Math.PI / 180;
    const base = { x: centre + phone.dx * unit, y: tableTop };
    const half = phone.w * unit / 2 - inset;
    const bottom = -inset;
    const top = -phone.h * unit + insetTop;
    return [[-half, bottom], [half, bottom], [half, top], [-half, top]].map(([x, y]) => ({
      x: base.x + x * Math.cos(angle) - y * Math.sin(angle),
      y: base.y + x * Math.sin(angle) + y * Math.cos(angle),
    }));
  }

  function path(context: CanvasRenderingContext2D, points: Point[]) {
    context.beginPath();
    points.forEach(({ x, y }, index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
    context.closePath();
  }

  function draw(now: number) {
    const time = now / 1000;
    const moving = !still.matches;
    const flicker = moving ? Math.sin(time * 7.3) * 0.18 + Math.sin(time * 12.9) * 0.1 : 0;
    const sway = moving ? Math.sin(time * 0.45) * 1.3 : 0;
    const candle = { x: centre + 2 * unit, base: tableTop + 0.4 * unit, w: 3.2 * unit, h: 5.2 * unit };
    // The light that casts the shadows swings wider than the drawn flame leans.
    const swing = lean + sway + flicker;
    const flame: Point = { x: candle.x + swing * unit * 0.25, y: candle.base - candle.h - 1.4 * unit + Math.abs(flicker) * unit };
    const light: Point = { x: candle.x + swing * unit, y: flame.y };

    // Shadows: each phone projected from the flame onto the wall behind it.
    shadowContext.clearRect(0, 0, width, height);
    shadowContext.fillStyle = INK;
    let clip = '';
    for (const phone of PHONES) {
      const depth = phone.depth * throwFactor;
      const cast = body(phone).map(({ x, y }) => ({
        x: light.x + (x - light.x) * depth,
        y: light.y + (y - light.y) * depth,
      }));
      path(shadowContext, cast);
      shadowContext.fill();
      clip += `M${cast.map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;
    }
    // Where a shadow falls, a cream copy of the title shows through it.
    lit.style.clipPath = `path('${clip}')`;

    sceneContext.clearRect(0, 0, width, height);
    // One star shared by every screen, turning in sync.
    const star = { x: centre, y: tableTop - 10 * unit, r: 42 * unit, turn: moving ? time * 0.08 : 0.3 };
    for (const phone of PHONES) {
      path(sceneContext, body(phone));
      sceneContext.fillStyle = INK;
      sceneContext.fill();
      // A cream edge keeps each phone from dissolving into its own shadow.
      sceneContext.strokeStyle = CREAM;
      sceneContext.lineWidth = Math.max(1, unit * 0.14);
      sceneContext.stroke();
      const bezel = Math.min(phone.w, phone.h) * unit * 0.09;
      const screen = body(phone, bezel, bezel * 1.8);
      sceneContext.save();
      path(sceneContext, screen);
      sceneContext.fillStyle = AMBER;
      sceneContext.fill();
      sceneContext.clip();
      sceneContext.fillStyle = INK;
      for (let ray = 0; ray < 12; ray++) {
        const from = star.turn + ray * Math.PI / 6;
        sceneContext.beginPath();
        sceneContext.moveTo(star.x, star.y);
        sceneContext.arc(star.x, star.y, star.r, from, from + Math.PI / 14);
        sceneContext.closePath();
        sceneContext.fill();
      }
      sceneContext.beginPath();
      sceneContext.arc(star.x, star.y, 2.4 * unit, 0, Math.PI * 2);
      sceneContext.fill();
      sceneContext.restore();
    }

    // The candle stands in front of the phones in an ink holder on the tabletop.
    const outline = Math.max(1.2, unit * 0.22);
    sceneContext.fillStyle = CREAM;
    sceneContext.strokeStyle = INK;
    sceneContext.lineWidth = outline;
    sceneContext.beginPath();
    sceneContext.rect(candle.x - candle.w / 2, candle.base - candle.h, candle.w, candle.h);
    sceneContext.fill();
    sceneContext.stroke();
    sceneContext.fillStyle = INK;
    sceneContext.beginPath();
    sceneContext.ellipse(candle.x, candle.base, candle.w * 1.25, unit * 0.7, 0, 0, Math.PI * 2);
    sceneContext.fill();
    sceneContext.strokeStyle = CREAM;
    sceneContext.lineWidth = Math.max(1, unit * 0.14);
    sceneContext.stroke();
    sceneContext.fillStyle = INK;
    sceneContext.fillRect(candle.x - unit * 0.14, candle.base - candle.h - unit * 0.8, unit * 0.28, unit * 0.9);
    sceneContext.beginPath();
    const tip = { x: flame.x + (flame.x - candle.x) * 1.2, y: flame.y - 2.2 * unit };
    sceneContext.moveTo(candle.x - 1 * unit, candle.base - candle.h - 0.4 * unit);
    sceneContext.quadraticCurveTo(candle.x - 1.2 * unit, flame.y, tip.x, tip.y);
    sceneContext.quadraticCurveTo(candle.x + 1.2 * unit, flame.y, candle.x + 1 * unit, candle.base - candle.h - 0.4 * unit);
    sceneContext.closePath();
    sceneContext.fillStyle = AMBER;
    sceneContext.fill();
  }

  function loop(now: number) {
    lean += (target - lean) * 0.06;
    draw(now);
    frame = requestAnimationFrame(loop);
  }

  function start() {
    cancelAnimationFrame(frame);
    if (still.matches) draw(0);
    else frame = requestAnimationFrame(loop);
  }

  // The flame leans toward the pointer or finger, and every shadow swings with it.
  let release: ReturnType<typeof setTimeout> | undefined;
  const follow = (event: PointerEvent) => {
    clearTimeout(release);
    target = Math.max(-1, Math.min(1, (event.clientX - centre) / (width / 2))) * 7;
  };
  const settle = (delay: number) => {
    clearTimeout(release);
    release = setTimeout(() => { target = 0; }, delay);
  };
  noir.addEventListener('pointerdown', follow);
  noir.addEventListener('pointermove', follow);
  noir.addEventListener('pointerup', event => { if (event.pointerType !== 'mouse') settle(2000); });
  noir.addEventListener('pointercancel', () => settle(2000));
  noir.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') settle(0); });
  new ResizeObserver(resize).observe(noir);
  still.addEventListener('change', start);
  document.addEventListener('visibilitychange', () => document.hidden ? cancelAnimationFrame(frame) : start());
  void document.fonts.ready.then(resize);
  start();
}
