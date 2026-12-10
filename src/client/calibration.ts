import { screenGeometry } from '../shared/geometry.ts';
import type { Quad } from '../shared/geometry.ts';
import type { Scan, SessionState } from '../shared/protocol.ts';
import { detectMarkers } from './markers.ts';

type Detection = { marker: number; corners: Quad; quad: Quad | null; revision: number | null; reason: string };
export type Calibration = { image: Scan['image']; calibration: number; detections: Detection[] };

export function calibrate(frame: HTMLCanvasElement, state: SessionState): Calibration {
  const image = { width: frame.width, height: frame.height };
  const ctx = frame.getContext('2d', { willReadFrequently: true })!;
  const source = ctx.getImageData(0, 0, image.width, image.height);
  const markers = detectMarkers(source);
  const count = new Map<number, number>();
  for (const { id } of markers) count.set(id, (count.get(id) ?? 0) + 1);
  const detections = markers.map(({ id, corners }) => {
    const target = state.displays.find(item => item.marker === id && item.connected && item.visible);
    const geometry = target?.viewport ? screenGeometry(target.viewport, corners, image) : null;
    const reason = count.get(id)! > 1 ? 'Seen twice' : !target?.viewport ? 'Unknown or inactive' : !geometry ? 'Invalid outline' : '';
    return { marker: id, corners, quad: reason ? null : geometry!.quad, revision: reason ? null : target!.viewport!.revision, reason };
  });
  return { image, calibration: state.calibration, detections };
}

export function drawOverlay(svg: SVGSVGElement, scan: Calibration, excluded: Set<number>) {
  svg.setAttribute('viewBox', `0 0 ${scan.image.width} ${scan.image.height}`);
  const points = (quad: Quad) => quad.map(p => `${p.x},${p.y}`).join(' ');
  const textSize = Math.min(scan.image.width, scan.image.height) * .045;
  svg.innerHTML = scan.detections.map(detection => {
    const { marker, quad, corners } = detection;
    const active = quad && !excluded.has(marker);
    const x = corners.reduce((sum, p) => sum + p.x, 0) / 4;
    const y = corners.reduce((sum, p) => sum + p.y, 0) / 4;
    return `<g class="${active ? 'accepted' : 'excluded'}">
      ${quad ? `<polygon class="outline" points="${points(quad)}"/>` : ''}
      <polygon class="fiducial" points="${points(corners)}"/>
      <text x="${x}" y="${y}" font-size="${textSize}" dominant-baseline="central" text-anchor="middle">${marker + 1}</text>
    </g>`;
  }).join('');
}
