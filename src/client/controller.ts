import QRCode from 'qrcode';
import type { Scan, SessionState } from '../shared/protocol.ts';
import { Broadcast, Camera, encodePhoto, loadFile } from './camera.ts';
import { calibrate, drawOverlay, type Calibration } from './calibration.ts';
import { backend, connect, control, fetchResult, request, session, sessionUrl } from './connection.ts';
import { copyLink, errorText, inside } from './ui.ts';

export function controller(root: HTMLElement) {
  const api = backend();
  const token = control!;
  root.innerHTML = `<div class="shell">
    <header class="topbar"><a class="wordmark" href="./">FLOCKERS</a><span class="connection" data-status>Connecting</span></header>
    <div class="control-layout">
      <section class="main-column" aria-labelledby="layout-title">
        <h1 id="layout-title">Arrange the table.</h1>
        <p class="lede">Place the screens face up. Hold your camera above the table and keep every marker in the frame.</p>
        <div class="card capture-card">
          <div class="card-top"><h2>Calibration</h2><span data-count>0 displays</span></div>
          <div class="stage-preview">
            <div class="preview-empty" data-empty><div class="finder" aria-hidden="true"><i></i><i></i><i></i><i></i><b></b></div><span data-preview-label>Camera idle</span></div>
            <video playsinline muted autoplay hidden></video>
            <div class="frozen" hidden><canvas></canvas><svg aria-hidden="true"></svg></div>
            <span class="live-indicator" hidden>Broadcasting</span>
          </div>
          <div class="actions capture-actions">
            <button class="primary" data-camera>Open camera</button>
            <button class="primary" data-scan hidden>Scan frame</button>
            <button data-reset hidden>Back to camera</button>
            <label class="button upload" data-calibration-file>Scan from photo<input type="file" accept="image/*" aria-label="Scan from photo"></label>
            <button class="primary" data-apply hidden>Apply layout</button>
            <button class="primary" data-rescan hidden>Recalibrate</button>
          </div>
          <div class="capture-meta" data-scan-status hidden></div>
          <div class="detected" data-detections hidden></div>
        </div>
        <div class="notice" data-message role="status" hidden></div>
        <section class="card scene-card" aria-labelledby="scene-title">
          <div class="card-top"><h2 id="scene-title">Scene</h2><button class="quiet" data-pause disabled>Pause</button></div>
          <div class="scene-buttons" aria-label="Scene modes">
            <button data-mode="ambient">Contours</button><button data-mode="grid">Test grid</button>
            <button data-mode="physics">Particles</button><button data-mode="image" disabled>Photograph</button>
          </div>
          <div class="scene-tools">
            <label>Palette<select data-palette><option value="0">Tide</option><option value="1">Ember</option></select></label>
            <label>Photo fit<select data-fit><option value="cover">Fill</option><option value="contain">Fit</option></select></label>
          </div>
          <div class="actions media-actions">
            <label class="button upload">Choose photograph<input type="file" accept="image/*" aria-label="Choose photograph"></label>
            <label class="button upload">Take photograph<input type="file" accept="image/*" capture="environment" aria-label="Take photograph"></label>
            <button data-clear disabled>Clear photo</button>
          </div>
          <details class="broadcast-tools">
            <summary>Live camera <small>Experimental</small></summary>
            <p>Broadcast this camera to the table. Ask anyone in view before starting.</p>
            <div class="actions"><label>Camera<select data-facing><option value="environment">Rear</option><option value="user">Front</option></select></label><button data-live disabled>Start broadcast</button></div>
          </details>
        </section>
      </section>
      <aside class="side-column">
        <section class="card join-card">
          <div class="card-top"><h2>Join the table</h2></div>
          <canvas class="join-qr" role="img" aria-label="Join link QR code"></canvas>
          <p>Scan with your phone or open the join link on a display.</p>
          <input class="join-link" data-link readonly aria-label="Join link"><button class="copy" data-copy>Copy join link</button>
        </section>
        <section class="card display-list" aria-labelledby="displays-title">
          <div class="card-top"><h2 id="displays-title">Displays</h2></div><ul data-displays><li>Waiting for the first display</li></ul>
        </section>
        <button class="quiet danger end" data-end>End session</button>
      </aside>
    </div>
  </div>`;
  const el = <T extends HTMLElement = HTMLElement>(selector: string) => inside<T>(root, selector);
  const button = (name: string) => el<HTMLButtonElement>(`[data-${name}]`);
  const socket = connect(api, { session, control: token });
  const camera = new Camera(el('video'));
  const broadcast = new Broadcast();
  const frozen = el('.frozen');
  const frame = el<HTMLCanvasElement>('.frozen canvas');
  const overlay = root.querySelector<SVGSVGElement>('.frozen svg')!;
  const url = sessionUrl(session!, api);
  const link = el<HTMLInputElement>('[data-link]');
  link.value = url;
  const qr = el<HTMLCanvasElement>('.join-qr');
  void QRCode.toCanvas(qr, url, { width: 208, margin: 4, errorCorrectionLevel: 'M' }).then(() => {
    // The QR library sets inline dimensions. Keep CSS in charge of its size.
    qr.style.removeProperty('width');
    qr.style.removeProperty('height');
  }).catch(() => { qr.hidden = true; });
  let state: SessionState | null = null;
  let scan: Calibration | null = null;
  let excluded = new Set<number>();
  let busy = false;
  let goingLive = false;
  let streaming = false;
  let ended = false;
  let message = '';

  function matches() {
    return scan?.detections.filter(item => item.revision !== null && !excluded.has(item.marker) && state?.displays.some(display =>
      display.marker === item.marker && display.connected && display.visible && display.viewport?.revision === item.revision)) ?? [];
  }

  function showMessage(value: string) {
    message = value;
    const target = el('[data-message]');
    target.textContent = message;
    target.hidden = !message;
  }

  function refresh() {
    const active = state?.displays.filter(item => item.connected && item.visible) ?? [];
    const calibrating = state?.status === 'calibrating';
    const linked = Boolean(socket.connected && state && !ended);
    el('[data-status]').textContent = ended ? 'Session ended' : socket.connected ? 'Session online' : 'Reconnecting';
    el('[data-status]').classList.toggle('online', linked);
    el('[data-count]').textContent = `${active.length} ${active.length === 1 ? 'display' : 'displays'}`;
    const list = el('[data-displays]');
    list.innerHTML = state?.displays.map(item => {
      const text = !item.connected ? 'Offline' : !item.visible ? 'Tab hidden' : item.h ? 'Calibrated' : !item.viewport ? 'Connecting' : 'Ready to scan';
      return `<li><span>Display ${item.marker + 1}</span><span class="display-state${item.h && item.connected && item.visible ? ' ready' : ''}">${text}</span></li>`;
    }).join('') || '<li>Waiting for the first display</li>';
    const accepted = matches();
    const preview = Boolean(scan);
    camera.video.hidden = !camera.active || preview;
    frozen.hidden = !preview;
    el('[data-empty]').hidden = camera.active || preview;
    el('[data-preview-label]').textContent = ended ? 'Session ended' : calibrating ? 'Camera idle' : state?.world ? 'Layout applied' : 'Camera idle';
    el('.live-indicator').hidden = !streaming;
    button('camera').hidden = camera.active || preview || !calibrating;
    button('scan').hidden = !camera.active || preview || !calibrating;
    button('reset').hidden = !preview;
    el('[data-calibration-file]').hidden = !calibrating || preview;
    button('rescan').hidden = Boolean(calibrating || ended || !state);
    button('apply').hidden = !preview;
    button('apply').disabled = busy || !linked || !accepted.length;
    button('apply').textContent = accepted.length < active.length ? `Apply to ${accepted.length} of ${active.length}` : 'Apply layout';
    button('camera').disabled = button('scan').disabled = button('reset').disabled = button('rescan').disabled = busy || !linked;
    const details = el('[data-scan-status]');
    details.hidden = !scan;
    details.textContent = scan ? `${accepted.length} of ${active.length} displays ready.${accepted.length < active.length ? ' Missing displays stay on their markers.' : ''}` : '';
    const detections = el('[data-detections]');
    detections.hidden = !scan?.detections.length;
    detections.innerHTML = scan?.detections.map((item, i) => `<label><input type="checkbox" data-detection="${i}" ${item.revision !== null && !excluded.has(item.marker) ? 'checked' : ''} ${item.revision === null || busy ? 'disabled' : ''}> Display ${item.marker + 1}${item.reason ? ` · ${item.reason}` : ''}</label>`).join('') ?? '';
    if (scan) drawOverlay(overlay, scan, excluded);
    button('pause').textContent = state?.status === 'paused' ? 'Resume' : 'Pause';
    button('pause').disabled = busy || !linked || Boolean(calibrating);
    button('clear').disabled = busy || !linked || !state?.photo;
    button('live').disabled = busy || !linked || state?.status !== 'playing';
    button('live').textContent = streaming ? 'Stop broadcast' : 'Start broadcast';
    button('end').disabled = busy || !linked;
    root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(item => {
      item.setAttribute('aria-pressed', String(item.dataset.mode === state?.scene.mode));
      item.disabled = busy || !linked || (item.dataset.mode === 'image' && !state?.photo);
    });
    root.querySelectorAll<HTMLInputElement>('input[type=file]').forEach(item => { item.disabled = busy || !linked; });
    for (const name of ['palette', 'fit', 'facing']) el<HTMLSelectElement>(`[data-${name}]`).disabled = busy || !linked || (name === 'facing' && streaming);
    if (state) {
      el<HTMLSelectElement>('[data-palette]').value = String(state.scene.palette);
      el<HTMLSelectElement>('[data-fit]').value = state.scene.fit;
    }
  }

  async function act(action: () => Promise<unknown>) {
    if (busy) return;
    busy = true;
    showMessage('');
    refresh();
    try { await action(); }
    catch (error) { showMessage(errorText(error)); }
    finally { busy = false; refresh(); }
  }
  function stopVideo() {
    broadcast.stop();
    camera.stop();
    streaming = false;
  }
  function clearScan() {
    scan = null;
    excluded = new Set();
    overlay.replaceChildren();
    frame.width = frame.height = 1;
  }
  async function readScan(snapshot: SessionState, read: () => Promise<HTMLCanvasElement> | HTMLCanvasElement) {
    showMessage('Looking for markers…');
    await read();
    // Let the status paint before the one-shot computer vision pass.
    await new Promise(resolve => setTimeout(resolve, 35));
    scan = calibrate(frame, snapshot);
    excluded = new Set();
    showMessage(scan.detections.length ? '' : 'No markers found. Try getting closer and tilting slightly to avoid glare.');
  }
  async function sendPhoto(file: File) {
    const picture = await loadFile(file, 1800);
    const blob = await encodePhoto(picture);
    await fetchResult(`${api}/api/sessions/${session}/photo`, { method: 'PUT', body: blob, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/jpeg' } });
  }

  button('copy').onclick = async () => {
    await copyLink(url, link);
    button('copy').textContent = 'Copied';
    setTimeout(() => { button('copy').textContent = 'Copy join link'; }, 1300);
  };
  button('camera').onclick = () => void act(() => camera.start());
  button('scan').onclick = () => {
    if (state) { const snapshot = state; void act(() => readScan(snapshot, () => camera.capture(2600, frame))); }
  };
  button('reset').onclick = () => { clearScan(); refresh(); };
  button('apply').onclick = () => void act(async () => {
    if (!scan) return;
    const payload: Scan = {
      calibration: scan.calibration, image: scan.image,
      matches: matches().map(item => ({ marker: item.marker, revision: item.revision!, corners: item.corners })),
    };
    await request(socket, 'calibration:commit', payload);
    camera.stop();
    clearScan();
  });
  button('rescan').onclick = () => void act(async () => {
    await request(socket, 'calibration:begin');
    stopVideo();
    clearScan();
  });
  el('[data-detections]').onchange = event => {
    const target = event.target as HTMLInputElement;
    const item = scan?.detections[Number(target.dataset.detection)];
    if (!item) return;
    if (target.checked) excluded.delete(item.marker);
    else excluded.add(item.marker);
    refresh();
  };
  el<HTMLInputElement>('[data-calibration-file] input').onchange = event => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file && state) { const snapshot = state; void act(() => readScan(snapshot, () => loadFile(file, 2600, frame))); }
  };
  root.querySelectorAll<HTMLInputElement>('.media-actions input').forEach(input => {
    input.onchange = () => {
      const file = input.files?.[0];
      input.value = '';
      if (file) void act(() => sendPhoto(file));
    };
  });
  root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(item => {
    item.onclick = () => void act(() => request(socket, 'scene:set', { mode: item.dataset.mode }));
  });
  el<HTMLSelectElement>('[data-palette]').onchange = event => {
    const palette = Number((event.currentTarget as HTMLSelectElement).value);
    void act(() => request(socket, 'scene:set', { palette }));
  };
  el<HTMLSelectElement>('[data-fit]').onchange = event => {
    const fit = (event.currentTarget as HTMLSelectElement).value;
    void act(() => request(socket, 'scene:set', { fit }));
  };
  button('pause').onclick = () => void act(() => request(socket, 'scene:pause'));
  button('clear').onclick = () => void act(() => request(socket, 'photo:clear'));
  button('live').onclick = () => void act(async () => {
    if (streaming) {
      stopVideo();
      await request(socket, 'scene:set', { mode: 'ambient' });
      return;
    }
    goingLive = true;
    try {
      const facing = el<HTMLSelectElement>('[data-facing]').value === 'user' ? 'user' : 'environment';
      await camera.start(facing);
      await request(socket, 'scene:set', { mode: 'video' });
      streaming = true;
      broadcast.start(camera, socket);
    } catch (error) { stopVideo(); throw error; }
    finally { goingLive = false; }
  });
  button('end').onclick = () => {
    if (confirm('End the session for every display and clear its photograph?')) void act(() => request(socket, 'session:end'));
  };

  socket.on('connect', refresh);
  socket.on('connect_error', error => { if (!socket.active) showMessage(error.message); refresh(); });
  socket.on('disconnect', reason => {
    if (streaming || goingLive) stopVideo();
    if (reason === 'io server disconnect' && !ended) showMessage('This controller was disconnected. Reload to take control again.');
    refresh();
  });
  socket.on('session:state', (next: SessionState) => {
    if (state && next.version < state.version) return;
    state = next;
    ended = next.status === 'ended';
    if (scan && scan.calibration !== next.calibration) clearScan();
    if (ended || (streaming && (next.status !== 'playing' || next.scene.mode !== 'video'))) stopVideo();
    if (ended) showMessage('Session ended. Displays can close their tabs.');
    refresh();
  });
  window.addEventListener('pagehide', stopVideo);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || !streaming) return;
    stopVideo();
    void request(socket, 'scene:set', { mode: 'ambient' }).catch(() => undefined);
    refresh();
  });
  socket.connect();
  refresh();
}
