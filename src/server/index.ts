import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { Server } from 'socket.io';
import type { Result } from '../shared/protocol.ts';
import { record, Room } from './sessions.ts';

const rooms = new Map<string, Room>();
const site = resolve('dist');
const configuredOrigin = process.env.FRONTEND_ORIGIN;
const lifetime = 6 * 60 * 60 * 1000;
const photoLimit = 2 * 1024 * 1024;
const videoLimit = 40 * 1024;
const contentTypes: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const allowed = (origin?: string) => !origin || !configuredOrigin || origin === configuredOrigin;
const jpeg = (bytes: Buffer) => bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9;
const fail = (error: unknown) => ({ ok: false as const, error: error instanceof Error ? error.message : 'Request failed.' });
const ok = <T>(value: T) => ({ ok: true as const, value });

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function http(req: IncomingMessage, res: ServerResponse) {
  const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
  if (pathname.startsWith('/api/')) {
    if (!allowed(req.headers.origin)) return json(res, 403, fail(Error('This origin is not allowed.')));
    if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    if (req.method === 'OPTIONS') return res.writeHead(204).end();
    if (pathname === '/api/health' && req.method === 'GET') return json(res, 200, ok('flockers'));
    if (pathname === '/api/sessions' && req.method === 'POST') {
      if (rooms.size >= 80) return json(res, 503, fail(Error('Session capacity reached. Try again later.')));
      const room = new Room();
      rooms.set(room.id, room);
      return json(res, 201, ok({ id: room.id, control: room.control }));
    }
    const match = /^\/api\/sessions\/([a-f0-9]{12})\/photo(?:\/([a-f0-9]{20}))?$/.exec(pathname);
    const room = match && rooms.get(match[1]);
    if (!room || room.ended) return json(res, 404, fail(Error('Session not found.')));
    if (req.method === 'GET' && match[2] && room.media?.id === match[2]) {
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      return res.end(room.media.bytes);
    }
    if (req.method === 'PUT' && !match[2]) {
      if (req.headers.authorization !== `Bearer ${room.control}`) return json(res, 403, fail(Error('Controller access required.')));
      if (req.headers['content-type'] !== 'image/jpeg') return json(res, 415, fail(Error('Expected a JPEG photo.')));
      if (Number(req.headers['content-length']) > photoLimit) return json(res, 413, fail(Error('Photo is too large.')));
      const chunks: Buffer[] = [];
      let length = 0;
      for await (const raw of req.iterator({ destroyOnReturn: false })) {
        const chunk = raw as Buffer;
        length += chunk.length;
        if (length > photoLimit) {
          json(res, 413, fail(Error('Photo is too large.')));
          req.resume();
          return;
        }
        chunks.push(chunk);
      }
      const bytes = Buffer.concat(chunks);
      if (!jpeg(bytes)) return json(res, 400, fail(Error('Could not read the JPEG photo.')));
      if (room.ended) return json(res, 409, fail(Error('This session has ended.')));
      const id = randomPhotoId();
      room.media = { id, bytes };
      room.state.photo = id;
      room.scene({ mode: 'image' });
      publish(room);
      return json(res, 200, ok(id));
    }
    return json(res, 404, fail(Error('Photo not found.')));
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, fail(Error('Method not allowed.')));
  const path = resolve(site, `.${pathname === '/' ? '/index.html' : decodeURIComponent(pathname)}`);
  if (!path.startsWith(site + sep)) return json(res, 404, fail(Error('Not found.')));
  const metadata = await stat(path).catch(() => null);
  if (!metadata?.isFile()) return json(res, 404, fail(Error('Run npm run build to serve the FLOCKERS app.')));
  res.writeHead(200, { 'Content-Type': contentTypes[extname(path)] ?? 'application/octet-stream', 'Content-Length': metadata.size, 'X-Content-Type-Options': 'nosniff' });
  if (req.method === 'HEAD') return res.end();
  createReadStream(path).on('error', () => res.destroy()).pipe(res);
}

function randomPhotoId() {
  return crypto.randomUUID().replaceAll('-', '').slice(0, 20);
}

const server = createServer((req, res) => {
  void http(req, res).catch(() => {
    if (!res.headersSent) json(res, 500, fail(Error('Request failed.')));
    else res.destroy();
  });
});
const io = new Server(server, {
  cors: { origin: (origin, callback) => callback(null, allowed(origin)) },
  allowRequest: (req, callback) => callback(null, allowed(req.headers.origin)),
  maxHttpBufferSize: 64 * 1024,
  transports: ['websocket', 'polling'],
});
function publish(room: Room) {
  room.state.version++;
  room.updated = Date.now();
  io.to(room.id).emit('session:state', room.snapshot());
}

io.use((socket, next) => {
  const { session, control, identity } = socket.handshake.auth;
  const room = typeof session === 'string' && rooms.get(session);
  if (!room || room.state.status === 'ended') return next(Error('This session is unavailable.'));
  if (control !== undefined && control !== room.control) return next(Error('This controller link is invalid.'));
  if (!control && (typeof identity !== 'string' || !/^[a-z0-9-]{36}$/i.test(identity))) return next(Error('Invalid display identity.'));
  socket.data.room = room;
  socket.data.control = control === room.control;
  socket.data.identity = identity;
  next();
});

io.on('connection', socket => {
  const room: Room = socket.data.room;
  const controller: boolean = socket.data.control;
  const identity: string = socket.data.identity;
  let display: ReturnType<Room['join']> = null;
  if (controller) {
    const previous = room.controllerSocket;
    room.controllerSocket = socket.id;
    if (previous) {
      io.sockets.sockets.get(previous)?.disconnect(true);
      if (room.state.scene.mode === 'video') room.scene({ mode: 'ambient' });
    }
  }
  try {
    if (!controller) {
      display = room.join(identity, socket.id);
      if (!display) {
        socket.emit('display:duplicate');
        socket.disconnect();
        return;
      }
    }
  } catch (error) {
    socket.emit('session:error', fail(error).error);
    socket.disconnect();
    return;
  }
  void socket.join(room.id);
  if (display) socket.emit('display:assigned', { id: display.id, marker: display.marker });
  publish(room);

  let lastCommand = 0;
  function request<T>(name: string, action: (body: unknown) => T) {
    socket.on(name, (body: unknown, ack: (result: Result<T>) => void) => {
      if (typeof ack !== 'function') return;
      try {
        if (room.state.status === 'ended') throw Error('This session has ended.');
        ack(ok(action(body)));
      } catch (error) {
        ack(fail(error));
      }
    });
  }
  function control(name: string, action: (body: unknown) => void) {
    request(name, body => {
      if (!controller || room.controllerSocket !== socket.id) throw Error('Controller access required.');
      if (Date.now() - lastCommand < 150) throw Error('Please retry in a moment.');
      lastCommand = Date.now();
      action(body);
      publish(room);
    });
  }
  request('clock:ping', () => Date.now());
  request('display:viewport', body => {
    if (!display) throw Error('Display access required.');
    const result = room.report(display, body);
    if (result.changed) publish(room);
    return result.revision;
  });
  control('calibration:begin', () => room.begin());
  control('calibration:commit', body => room.commit(body));
  control('scene:set', body => room.scene(body));
  control('scene:pause', () => room.pause());
  control('photo:clear', () => room.clearPhoto());
  control('session:end', () => room.end());

  socket.on('input:touch', (body: unknown) => {
    const now = Date.now();
    if (!display || now - display.touched < 120) return;
    display.touched = now;
    try { room.touch(display, body, now); } catch { /* Ignore malformed transient input. */ }
  });
  socket.on('video:frame', (bytes: unknown) => {
    const now = Date.now();
    if (!controller || room.controllerSocket !== socket.id || room.state.scene.mode !== 'video' || room.state.status !== 'playing' || now - room.videoAt < 180 ||
      !Buffer.isBuffer(bytes) || bytes.length > videoLimit || !jpeg(bytes)) return;
    room.videoAt = now;
    socket.to(room.id).volatile.emit('video:frame', { time: now, scene: room.state.scene.revision, bytes });
  });
  socket.on('disconnect', () => {
    if (display?.socket === socket.id) {
      display.socket = null;
      display.connected = false;
      display.visible = false;
      display.seen = Date.now();
      publish(room);
    }
    if (controller && room.controllerSocket === socket.id) {
      room.controllerSocket = null;
      if (room.state.scene.mode === 'video') {
        room.scene({ mode: 'ambient' });
        publish(room);
      }
    }
  });
});

setInterval(() => {
  const now = Date.now();
  for (const [id, room] of rooms) {
    if ((room.state.status === 'ended' && now - room.updated > 60_000) || now - room.updated > lifetime) {
      room.end();
      publish(room);
      io.in(id).disconnectSockets();
      rooms.delete(id);
      continue;
    }
    const snapshot = room.particles(now);
    if (snapshot) io.to(id).volatile.emit('physics:state', snapshot);
  }
}, 50).unref();

const port = Number(process.env.PORT ?? 4100);
server.listen(port, process.env.HOST ?? '0.0.0.0', () => console.log(`FLOCKERS ready on port ${port}`));
