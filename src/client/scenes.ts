import type { Mode } from '../shared/protocol.ts';

export const sceneShaders: Record<Mode, string> = {
  ambient: `
    vec2 q = (world - u_world * .5) / min(u_world.x, u_world.y);
    float t = u_time * .16 + u_seed;
    vec2 p = q * 2.8;
    p.x += .37 * sin(p.y * 1.6 + t * .54);
    p.y += .30 * sin(p.x * 1.18 - t * .62);
    float field = sin(p.x * 1.46 + p.y * .72 + t) + .48 * sin(p.y * 2.1 - p.x * .58 - t * .75);
    float drift = .5 + .5 * sin(field * 1.85 + q.x * .8 - q.y * .9);
    float band = .5 + .5 * cos(field * 22.0);
    float line = pow(band, 16.0);
    float halo = pow(band, 4.0);
    vec3 ink = mix(vec3(.027, .069, .082), vec3(.072, .024, .059), u_palette);
    vec3 deep = mix(vec3(.074, .35, .34), vec3(.45, .115, .21), u_palette);
    vec3 light = mix(vec3(.79, .91, .56), vec3(1.0, .64, .38), u_palette);
    float vignette = 1.0 - .34 * smoothstep(.19, 1.35, length(q));
    vec3 base = mix(ink, deep, drift * drift * .84);
    return (base + light * (line * .53 + halo * .16) * (.38 + .62 * drift)) * vignette;`,
  grid: `
    vec2 uv = world / u_world;
    float stepSize = max(min(u_world.x, u_world.y) / 9.0, 7.0);
    vec2 cell = fract(world / stepSize);
    float grid = 1.0 - smoothstep(.010, .036, min(min(cell.x, 1.0 - cell.x), min(cell.y, 1.0 - cell.y)));
    vec3 color = mix(vec3(.07, .11, .17), vec3(.32, .76, .47), uv.x);
    color = mix(color, vec3(.73, .19, .41), uv.y * .8);
    float xLine = 1.0 - smoothstep(1.0, 3.0, abs(world.x - u_world.x * .31));
    float yLine = 1.0 - smoothstep(1.0, 3.0, abs(world.y - u_world.y * .64));
    return mix(color + grid * .24, vec3(1.0, .93, .61), max(xLine, yLine));`,
  image: 'return media(world);',
  video: 'return media(world);',
  physics: `
    vec2 uv = world / u_world;
    vec3 color = vec3(.026, .041, .075) + vec3(.023, .033, .056) * (1.0 - uv.y);
    for (int i = 0; i < 24; i++) {
      if (i >= u_count) break;
      vec4 body = u_particles[i];
      float distance = length(world - body.xy) / body.z;
      vec3 tint = body.w < .5 ? vec3(.38, .96, .72) : (body.w < 1.5 ? vec3(.47, .66, 1.0) : vec3(1.0, .57, .39));
      float core = 1.0 - smoothstep(.78, 1.04, distance);
      float glow = exp(-distance * 2.0) * 1.65;
      color += tint * (core * .72 + glow);
    }
    return color;`,
};
