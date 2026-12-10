import type { Socket } from 'socket.io-client';

export class Camera {
  #stream: MediaStream | null = null;
  #attempt = 0;
  readonly video: HTMLVideoElement;

  constructor(video: HTMLVideoElement) { this.video = video; }

  get active() { return this.#stream?.getVideoTracks().some(track => track.readyState === 'live') ?? false; }
  get ready() { return this.active && this.video.readyState >= 2 && this.video.videoWidth > 0; }

  async start(facing: 'user' | 'environment' = 'environment') {
    this.stop();
    const attempt = this.#attempt;
    if (!navigator.mediaDevices?.getUserMedia) throw Error('Camera access requires HTTPS. You can scan from a photo instead.');
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'NotAllowedError') throw Error('Camera permission was denied. Allow it in Safari settings or scan from a photo.');
      throw Error('The camera could not start. Try a photo or close other camera apps.');
    }
    if (attempt !== this.#attempt) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    this.#stream = stream;
    this.video.srcObject = stream;
    try { await this.video.play(); }
    catch { this.stop(); throw Error('The camera preview could not start. Try again or scan from a photo.'); }
  }

  stop() {
    this.#attempt++;
    this.#stream?.getTracks().forEach(track => track.stop());
    this.#stream = null;
    this.video.srcObject = null;
  }

  capture(maxEdge = 2600, target?: HTMLCanvasElement) {
    if (!this.ready) throw Error('Wait for the camera preview, then try again.');
    return drawFrame(this.video, this.video.videoWidth, this.video.videoHeight, maxEdge, target);
  }
}

function drawFrame(source: CanvasImageSource, width: number, height: number, maxEdge: number, target = document.createElement('canvas')) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  target.width = Math.max(1, Math.round(width * scale));
  target.height = Math.max(1, Math.round(height * scale));
  const ctx = target.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw Error('This browser could not read the camera image.');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, target.width, target.height);
  ctx.drawImage(source, 0, 0, target.width, target.height);
  return target;
}

export async function loadFile(file: File, maxEdge: number, target?: HTMLCanvasElement) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return drawFrame(image, image.naturalWidth, image.naturalHeight, maxEdge, target);
  } catch { throw Error('This image could not be opened. Try a JPEG or PNG.'); }
  finally { URL.revokeObjectURL(url); }
}

export function encodePhoto(canvas: HTMLCanvasElement, quality = .84) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('Could not encode the photograph.')), 'image/jpeg', quality);
  });
}

export class Broadcast {
  #timer: ReturnType<typeof setInterval> | null = null;
  #encoding = false;
  #canvas: HTMLCanvasElement | null = null;

  start(camera: Camera, socket: Socket) {
    this.stop();
    const target = document.createElement('canvas');
    this.#canvas = target;
    this.#timer = setInterval(async () => {
      if (this.#encoding || !camera.ready || !socket.connected || document.hidden) return;
      this.#encoding = true;
      try {
        const blob = await encodePhoto(camera.capture(480, target), .59);
        if (this.#canvas !== target || blob.size > 40 * 1024) return;
        const bytes = await blob.arrayBuffer();
        if (this.#canvas === target) socket.volatile.emit('video:frame', bytes);
      } catch { /* The next frame can recover from a transient encoding error. */ }
      finally { this.#encoding = false; }
    }, 220);
  }

  stop() {
    if (this.#timer) clearInterval(this.#timer);
    this.#timer = null;
    this.#canvas = null;
  }
}
