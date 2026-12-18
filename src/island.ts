import * as T from "three";
import { coastalHeight } from "./coastal-diorama";
import { random } from "./world";
export function island(
  scene: T.Object3D,
  seed: number,
  resolution = 112,
  biome = 0,
) {
  const rng = { rng: seed },
    rnd = () => random(rng),
    surfaceHeight = coastalHeight(seed, biome);
  const land = new T.PlaneGeometry(24, 24, resolution, resolution).rotateX(
    -Math.PI / 2,
  );
  const pos = land.attributes.position,
    snowColors: number[] = [],
    colors = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + 0.15 * rnd(),
      z = pos.getZ(i) + 0.15 * rnd(),
      natural = surfaceHeight(x, z),
      // Round the exposed upper crest of the real prairie, above the decor.
      h = biome === 2 && natural > 4.25 ? 4.25 + (natural - 4.25) * 0.16 : natural;
    pos.setXYZ(i, x, h + Math.min(0.2, Math.max(0, h - 1) * 0.08) * rnd(), z);
    const c = new T.Color(
      h < 0.08
        ? 0xf9dfaa
        : h < 0.48
          ? 0xffdc91
          : h < 0.58
            ? 0xbdd756
            : h < 1.6
              ? 0x81bf5a
              : h < 2.1
                ? 0x599943
                : h < 3
                  ? 0x806e67
                  : h < 4.2
                    ? 0xa8998b
                    : 0xfff9e1,
    );
    if (h > 0.58 && h < 1.6) {
      const meadow =
        0.5 +
        0.25 * Math.sin(x * 1.1 + z * 0.64) +
        0.25 * Math.cos(z * 1.54 - x * 0.43);
      c.lerp(new T.Color(0xd0da57), meadow * 0.65);
      const path = Math.abs(x - 0.42 * Math.sin(z * 1.25));
      if (z > -1 && z < 6.85)
        c.lerp(new T.Color(0xedbc73), 0.88 * Math.max(0, 1 - path / 0.78));
    }
    if (h > 0.5 && biome) {
      const grass = [
        0, 0x36945b, 0xb7d744, 0x869660, 0x4fc7a3, 0x8c5550, 0xf2bc64, 0xd3efff,
        0xcd86b2, 0xa092f5,
      ];
      if (h < 2.1) c.lerp(new T.Color(grass[biome]), biome === 6 ? 0.95 : 0.53);
      if (biome === 3) {
        // Reveal the west-facing limestone apron where the real quarries sit.
        // Leave the central approach, upper skyline and shore geometry alone.
        const west = Math.min(
          1,
          Math.max(0, (-x - 3.35 + 0.38 * Math.sin(z * 0.9)) / 2.25),
        );
        const apron = Math.min(
          1,
          Math.max(0, (h - 0.5) * 2.8),
          Math.max(0, (3.4 - h) * 1.15),
        );
        const strata =
          0.42 +
          0.28 * Math.sin(10.5 * (h + 0.08 * z)) +
          0.16 * Math.sin(x * 1.6 - z * 0.73);
        c.lerp(
          new T.Color(0x9c8b7b).lerp(new T.Color(0xe4cda3), strata),
          west * apron * 0.94,
        );
      } else if (biome === 2 && h >= 2.1) {
        const grass = new T.Color(h > 3.55 ? 0xb9c479 : 0x829859);
        c.lerp(grass, Math.min(1, (h - 2.1) / 0.6));
      } else if (biome === 5 && h >= 2.1) {
        const rim = h > 4.56 || (h > 4.12 + .14 * Math.sin(x * 1.25 + z * .48) && Math.sin(x * .91 - z * .37) > -.19);
        c.setHex(rim ? 0xc18a60 : h > 3.1 ? 0x69565c : 0x504b57);
      }
    }
    c.multiplyScalar(
      0.94 + 0.08 * rnd() + 0.08 * Math.sin(2 * x + z) * Math.cos(1.7 * z),
    );
    colors.push(c.r, c.g, c.b);
    const frost = c
      .clone()
      .lerp(new T.Color(h > 2.2 ? 0xa9bed0 : 0xe9f9ff), h < 0.25 ? 0.3 : 0.85);
    snowColors.push(frost.r, frost.g, frost.b);
  }
  land.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const ground = new T.Mesh(
    land,
    new T.MeshStandardMaterial({ vertexColors: true, flatShading: true }),
  );
  ground.receiveShadow = ground.castShadow = true;
  scene.add(ground);
  const sea = new T.PlaneGeometry(
    40,
    40,
    resolution + 8,
    resolution + 8,
  ).rotateX(-Math.PI / 2);
  const uv = sea.attributes.position,
    depth = [];
  const stretch = (v: number) =>
    v + Math.sign(v) * Math.max(0, Math.abs(v) - 14) ** 2 * 2;
  for (let i = 0; i < uv.count; i++) {
    const x = stretch(uv.getX(i)),
      z = stretch(uv.getZ(i));
    uv.setXYZ(i, x, 0, z);
    depth.push(surfaceHeight(x, z));
  }
  sea.setAttribute("shore", new T.Float32BufferAttribute(depth, 1));
  const water = new T.ShaderMaterial({
    uniforms: {
      coastFade: { value: 0 },
      time: { value: 0 },
      light: { value: 1 },
    },
    vertexShader: `
attribute float shore; varying float h; varying vec2 p;uniform float time,coastFade;
void main(){p=position.xz;h=shore;vec3 v=position;if(coastFade>0.)v.xz=clamp(v.xz,vec2(-14.),vec2(14.));p=v.xz;v.y=.035*sin(p.x*3.+time*2.)+.03*sin(p.y*4.+time);gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);}`,
    fragmentShader: `varying float h;varying vec2 p;uniform float time,light,coastFade;
float hash(vec2 p){return fract(sin(dot(mod(p,100.),vec2(12.9898,78.233)))*43758.5453);}
void main(){
float w=sin(p.x*2.+time)+sin(p.y*6.-time*2.+sin(p.x*3.))+sin(p.y*3.+time);
float d=h+w*.035;
vec3 c=mix(vec3(.04,.25,.42),vec3(.025,.61,.72),smoothstep(-9.,-.8,d));
float bands=sin(p.x*.45+p.y*1.1+sin(p.y*.54)+time*.3);
c+=.019*bands;
c+=vec3(.01,.07,.05)*smoothstep(-3.,-1.,d);
c=mix(c,vec3(.42,.93,.84),smoothstep(-1.6,.05,d));
c+=.008*w;
float surf=sin(17.*d-time*2.);
c+=vec3(.54,.37,.31)*(smoothstep(-.17,.01,d)+.64*smoothstep(.82,1.,surf)*smoothstep(-.85,-.06,d));
vec2 g=p*vec2(1.6,6.);float k=hash(floor(g));
float glint=(1.-smoothstep(.05,.4,length(fract(g)-.5)))*smoothstep(.88,1.,sin(k*70.+time*1.6))*step(.74,k);
c+=glint*.39;
float ripple=sin(p.y*8.+sin(p.x*2.+time)+time*1.3)+sin(p.x*4.+p.y*11.-time);
c+=vec3(.32,.33,.20)*smoothstep(1.75,2.,ripple)*smoothstep(-2.,-.3,d);
gl_FragColor=vec4(c*mix(vec3(.16,.27,.5),vec3(1.),light),1.-coastFade*smoothstep(11.,14.,length(p)));}`,
  });
  const surface = new T.Mesh(sea, water);
  scene.add(surface);
  const winter = new T.Float32BufferAttribute(snowColors, 3),
    summer = land.attributes.color;
  function snowCover(on: boolean) {
    const palette = on ? winter : summer;
    if (land.attributes.color !== palette) land.setAttribute("color", palette);
  }
  return { ground, water, surface, snowCover };
}
