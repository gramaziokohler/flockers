import { Clock, code, publicKey, session } from './connection.ts';
import { PeerConnection } from './peers.ts';
import { markerSvg } from './markers.ts';
import { Renderer } from './renderer.ts';
import type { Particles, Scene, SessionState } from '../shared/protocol.ts';
import { errorText, inside, lockScreen } from './ui.ts';

export function display(root: HTMLElement) {
  root.innerHTML = `<section class="display-stage">
    <div class="display-intro">
      <p class="wordmark">FLOCKERS</p>
      <h1>Join the table.</h1>
      <p>Turn up your brightness, then lay your screen face up and keep it still.</p>
      <button class="primary" data-join>Join as a display</button>
    </div>
    <div class="marker-layer" hidden><div class="marker-picture" role="img" aria-label="Calibration marker"></div></div>
    <canvas class="display-canvas" aria-label="Shared scene" hidden></canvas>
    <div class="display-notice" role="status" hidden></div>
  </section>`;
  const stage = inside(root, '.display-stage');
  const intro = inside(root, '.display-intro');
  const marker = inside(root, '.marker-layer');
  const picture = inside(root, '.marker-picture');
  const canvas = inside<HTMLCanvasElement>(root, 'canvas');
  const status = inside(root, '.display-notice');
  const storageKey = `flockers:display:${session}`;
  let identity = sessionStorage.getItem(storageKey) || crypto.randomUUID();
  sessionStorage.setItem(storageKey, identity);
  const connection = new PeerConnection({ session: session!, publicKey: publicKey ?? undefined, code: code ?? undefined, identity });
  const clock = new Clock(connection);
  let assigned: string | null = null;
  let state: SessionState | null = null;
  let scene: Scene | null = null;
  let renderer: Renderer | null = null;
  let renderError = '';
  let viewport = { width: 0, height: 0 };
  let generation = Number(sessionStorage.getItem(`${storageKey}:generation`) || 1);
  let revision: number | null = null;
  let viewportRequest = 0;
  let connectionError = '';
  let registered = false;
  let photo: { id: string; image: HTMLImageElement; error: boolean } | null = null;
  let frames: Particles[] = [];
  let video: { scene: number; image: HTMLImageElement } | null = null;
  let latestVideo: { scene: number; sequence: number; bytes: ArrayBuffer } | null = null;
  let decoding = false;
  let lastVideo = 0;

  function notice(message: string) {
    status.hidden = !message;
    if (status.textContent !== message) status.textContent = message;
  }

  function show(layer: 'marker' | 'scene' | 'status') {
    marker.hidden = layer !== 'marker';
    canvas.hidden = layer !== 'scene';
  }

  function measure() {
    const { width, height } = stage.getBoundingClientRect();
    if (Math.abs(viewport.width - width) <= .5 && Math.abs(viewport.height - height) <= .5) return false;
    if (viewport.width) {
      generation++;
      sessionStorage.setItem(`${storageKey}:generation`, String(generation));
    }
    viewport = { width, height };
    const side = Math.min(width, height) * .84;
    picture.style.width = picture.style.height = `${side}px`;
    revision = null;
    return true;
  }

  async function report() {
    if (!connection.connected || !assigned || viewport.width < 40 || viewport.height < 40) return;
    const call = ++viewportRequest;
    try {
      const accepted = await connection.request('display:viewport', { ...viewport, visible: !document.hidden, generation });
      if (call === viewportRequest) revision = accepted ?? null;
    } catch { /* Reconnect and the visibility/viewport events report the current state. */ }
  }

  function resize() {
    if (measure()) void report();
  }

  new ResizeObserver(resize).observe(stage);
  window.visualViewport?.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => { measure(); void report(); });
  setInterval(() => { if (registered && revision === null) { measure(); void report(); } }, 1500);

  connection.on('display:assigned', ({ id, marker: markerId }) => {
    if (assigned !== id) {
      state = scene = null;
      revision = null;
      photo = null;
      video = latestVideo = null;
      lastVideo = 0;
    }
    assigned = id;
    connectionError = '';
    picture.innerHTML = markerSvg(markerId);
    measure();
    void report();
  });
  connection.on('display:duplicate', () => {
    identity = crypto.randomUUID();
    sessionStorage.setItem(storageKey, identity);
    connection.retryIdentity(identity);
  });
  connection.on('connect', () => {
    connectionError = '';
    if (photo?.error) photo = null;
  });
  connection.on('session:error', message => { connectionError = message; });
  connection.on('session:state', (next: SessionState) => {
    if (state && next.version < state.version) return;
    if (state?.layout !== next.layout || next.status === 'calibrating') {
      scene = null;
      frames = [];
    }
    state = next;
    if (next.scene.mode === 'image' && next.scene.media && photo?.id !== next.scene.media) {
      const image = new Image();
      const loading = { id: next.scene.media, image, error: false };
      photo = loading;
      void connection.photo(next.scene.media).then(blob => {
        if (photo !== loading) return;
        const url = URL.createObjectURL(blob);
        const release = () => URL.revokeObjectURL(url);
        image.onload = release;
        image.onerror = () => { loading.error = true; release(); };
        image.src = url;
      }).catch(() => { loading.error = true; });
    }
    if (!next.photo) photo = null;
    if (next.scene.mode !== 'video') {
      video = latestVideo = null;
      lastVideo = 0;
    }
    try { renderer?.prepare(next.scene.mode); }
    catch (error) { renderError = errorText(error); }
  });
  connection.on('physics:state', (frame: Particles) => {
    const last = frames.at(-1);
    if (frame.layout !== state?.layout || frame.scene !== state.scene.revision) return;
    if (last?.scene !== frame.scene) frames = [];
    if (frames.length === 6) frames.shift();
    frames.push(frame);
  });

  async function decodeVideo() {
    const frame = latestVideo;
    if (decoding || !frame) return;
    decoding = true;
    latestVideo = null;
    const url = URL.createObjectURL(new Blob([frame.bytes], { type: 'image/jpeg' }));
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (state?.scene.mode === 'video' && state.scene.revision === frame.scene) video = { scene: frame.scene, image };
    } catch { /* An undecodable frame is dropped. */ }
    finally {
      URL.revokeObjectURL(url);
      decoding = false;
      void decodeVideo();
    }
  }
  connection.on('video:frame', (frame: NonNullable<typeof latestVideo>) => {
    if (frame.scene !== state?.scene.revision || frame.sequence <= lastVideo) return;
    lastVideo = frame.sequence;
    latestVideo = frame;
    void decodeVideo();
  });

  inside<HTMLButtonElement>(root, '[data-join]').onclick = () => {
    intro.hidden = true;
    registered = true;
    notice('Looking for the controller…');
    lockScreen();
    void connection.connect();
  };
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    renderer = null;
    renderError = 'Graphics paused. Waiting for the browser to restore the canvas.';
  });
  canvas.addEventListener('webglcontextrestored', () => { renderer = null; renderError = ''; });
  canvas.addEventListener('pointerdown', event => {
    if (scene?.mode !== 'physics' || state?.status !== 'playing') return;
    const rect = canvas.getBoundingClientRect();
    connection.touch({ x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height, layout: state.layout });
  });

  function interpolated(now: number) {
    const time = now - 100;
    const nextIndex = frames.findIndex(frame => frame.time >= time);
    const next = frames[nextIndex];
    const previous = frames[nextIndex - 1];
    if (!next || !previous) return (next ?? frames.at(-1))?.particles ?? [];
    const progress = Math.min(1, (time - previous.time) / Math.max(1, next.time - previous.time));
    return next.particles.map(p => {
      const old = previous.particles.find(item => item.id === p.id);
      return old ? { ...p, x: old.x + (p.x - old.x) * progress, y: old.y + (p.y - old.y) * progress } : p;
    });
  }

  function render() {
    requestAnimationFrame(render);
    if (!registered || document.hidden) return;
    if (state?.status === 'ended') {
      show('status');
      notice('This session has ended. You can close this tab.');
      return;
    }
    const current = state?.displays.find(item => item.id === assigned);
    const now = clock.now();
    if (!state || !current || !assigned || (connectionError && !connection.active)) {
      show('status');
      notice(connectionError || 'Looking for the controller…');
      return;
    }
    if (!current.h || revision === null || current.viewport?.revision !== revision || !state.world || !clock.ready || now < state.revealAt) {
      show('marker');
      const waiting = state.status !== 'calibrating' && !current.h;
      notice(!connection.connected ? 'Reconnecting to the controller…' : waiting ? 'Waiting for the next scan' : 'Keep this screen still');
      return;
    }
    if (renderError) {
      show('status');
      notice(renderError);
      return;
    }
    const time = state.pausedAt ?? now;
    if (!scene || time >= state.scene.startTime || scene.revision === state.scene.revision) scene = state.scene;
    let media: HTMLImageElement | null = null;
    if (scene.mode === 'image') {
      if (photo?.id === scene.media && photo?.image.naturalWidth) media = photo.image;
      else if (scene.revision === state.scene.revision) {
        notice(photo?.error ? 'Photo could not load. Ask the organizer to send it again.' : 'Loading photograph…');
        if (canvas.hidden) show('status');
        return;
      } else return;
    }
    if (scene.mode === 'video') {
      if (video?.scene === scene.revision) media = video.image;
      else { notice('Waiting for live camera…'); return; }
    }
    show('scene');
    notice(connection.connected ? '' : 'Reconnecting to the controller…');
    try {
      renderer ??= new Renderer(canvas);
      renderer.draw(current.h, state.world, viewport, scene, time, media, scene.mode === 'physics' ? interpolated(time) : []);
    } catch (error) {
      console.error(error);
      renderError = 'This browser could not draw the shared scene. Try reopening in Safari or Chrome.';
    }
  }
  requestAnimationFrame(render);
}
