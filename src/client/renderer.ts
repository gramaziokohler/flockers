import { glMatrix } from '../shared/geometry.ts';
import type { Mat3, Size } from '../shared/geometry.ts';
import type { Mode, Particle, Scene } from '../shared/protocol.ts';
import { sceneShaders } from './scenes.ts';

type GL = WebGL2RenderingContext | WebGLRenderingContext;
const uniforms = ['h', 'world', 'time', 'seed', 'palette', 'texture', 'imageSize', 'contain', 'particles[0]', 'count'] as const;

type Pipeline = {
  program: WebGLProgram;
  position: number;
  u: Record<typeof uniforms[number], WebGLUniformLocation | null>;
};

export class Renderer {
  #gl: GL;
  #v2: boolean;
  #buffer: WebGLBuffer;
  #texture: WebGLTexture;
  #programs = new Map<Mode, Pipeline>();
  #media: TexImageSource | null = null;
  #mediaSize: Size = { width: 1, height: 1 };
  #particleUniform = new Float32Array(24 * 4);
  #matrix: { source: Mat3; values: Float32Array } | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const options: WebGLContextAttributes = { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' };
    const gl2 = this.canvas.getContext('webgl2', options);
    const gl = gl2 ?? this.canvas.getContext('webgl', options);
    if (!gl) throw Error('WebGL is unavailable. Open this link in Safari or Chrome with hardware acceleration enabled.');
    this.#gl = gl;
    this.#v2 = Boolean(gl2);
    this.#buffer = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.#texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.#texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([12, 16, 19, 255]));
  }

  private readonly canvas: HTMLCanvasElement;

  prepare(mode: Mode) {
    if (this.#programs.has(mode)) return;
    const gl = this.#gl;
    const prelude = this.#v2 ? '#version 300 es\n' : '';
    const vertex = `${prelude}
      ${this.#v2 ? 'in' : 'attribute'} vec2 a_position;
      ${this.#v2 ? 'out' : 'varying'} vec2 v_uv;
      void main() {
        gl_Position = vec4(a_position, 0.0, 1.0);
        v_uv = vec2(a_position.x + 1.0, 1.0 - a_position.y) * .5;
      }`;
    const fragment = `${prelude}
      precision highp float;
      ${this.#v2 ? 'in' : 'varying'} vec2 v_uv;
      ${this.#v2 ? 'out vec4 fragmentColor;' : ''}
      uniform mat3 u_h;
      uniform vec2 u_world;
      uniform float u_time;
      uniform float u_seed;
      uniform float u_palette;
      uniform sampler2D u_texture;
      uniform vec2 u_imageSize;
      uniform bool u_contain;
      uniform vec4 u_particles[24];
      uniform int u_count;
      vec3 media(vec2 world) {
        vec2 factors = u_world / u_imageSize;
        float scale = u_contain ? min(factors.x, factors.y) : max(factors.x, factors.y);
        vec2 uv = (world - u_world * .5) / (u_imageSize * scale) + .5;
        if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec3(.025, .029, .035);
        return ${this.#v2 ? 'texture' : 'texture2D'}(u_texture, uv).rgb;
      }
      vec3 scene(vec2 world) { ${sceneShaders[mode]} }
      void main() {
        vec3 projected = u_h * vec3(v_uv, 1.0);
        ${this.#v2 ? 'fragmentColor' : 'gl_FragColor'} = vec4(scene(projected.xy / projected.z), 1.0);
      }`;
    const compile = (kind: number, source: string) => {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader) ?? 'The scene shader could not run.');
      return shader;
    };
    const program = gl.createProgram()!;
    const vertexShader = compile(gl.VERTEX_SHADER, vertex);
    const fragmentShader = compile(gl.FRAGMENT_SHADER, fragment);
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program) ?? 'The scene could not start.');
    const position = gl.getAttribLocation(program, 'a_position');
    const u = Object.fromEntries(uniforms.map(name => [name, gl.getUniformLocation(program, `u_${name}`)])) as Pipeline['u'];
    this.#programs.set(mode, { program, position, u });
  }

  draw(h: Mat3, world: Size, viewport: Size, scene: Scene, time: number, media: HTMLImageElement | null, particles: Particle[]) {
    const gl = this.#gl;
    this.prepare(scene.mode);
    const { program, position, u } = this.#programs.get(scene.mode)!;
    const dpr = Math.min(devicePixelRatio || 1, scene.mode === 'physics' ? 1.4 : 1.8, Math.sqrt(1_600_000 / (viewport.width * viewport.height)));
    const width = Math.max(1, Math.round(viewport.width * dpr));
    const height = Math.max(1, Math.round(viewport.height * dpr));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    if (media && media !== this.#media) {
      gl.bindTexture(gl.TEXTURE_2D, this.#texture);
      // DOM image rows begin at the top, matching the world UV convention.
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, media);
      this.#mediaSize = { width: media.naturalWidth, height: media.naturalHeight };
      this.#media = media;
    }
    if (!this.#matrix || this.#matrix.source !== h) this.#matrix = { source: h, values: glMatrix(h) };
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#buffer);
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix3fv(u.h, false, this.#matrix.values);
    gl.uniform2f(u.world, world.width, world.height);
    gl.uniform1f(u.time, Math.max(0, time - scene.startTime) / 1000);
    gl.uniform1f(u.seed, scene.seed);
    gl.uniform1f(u.palette, scene.palette);
    gl.uniform1i(u.texture, 0);
    gl.uniform2f(u.imageSize, this.#mediaSize.width, this.#mediaSize.height);
    gl.uniform1i(u.contain, Number(scene.fit === 'contain'));
    if (scene.mode === 'physics') {
      particles.forEach((p, i) => this.#particleUniform.set([p.x, p.y, p.radius, p.color], i * 4));
      gl.uniform4fv(u['particles[0]'], this.#particleUniform);
      gl.uniform1i(u.count, particles.length);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
