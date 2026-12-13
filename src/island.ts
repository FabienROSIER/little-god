import * as T from "three";
import { height, random } from "./world";
export function island(scene: T.Scene, seed: number) {
  const rng = { rng: seed },
    rnd = () => random(rng);
  const land = new T.PlaneGeometry(24, 24, 112, 112).rotateX(-Math.PI / 2);
  const pos = land.attributes.position,
    colors = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + 0.15 * rnd(),
      z = pos.getZ(i) + 0.15 * rnd(),
      h = height(seed, x, z);
    pos.setXYZ(i, x, h + Math.min(0.2, Math.max(0, h - 1) * 0.08) * rnd(), z);
    const c = new T.Color(
      h < 0.08
        ? 0xf9dfaa
        : h < 0.48
          ? 0xffdc91
          : h < 0.58
            ? 0xbdd756
            : h < 1.6
              ? 0x83bf49
              : h < 2.1
                ? 0x599943
                : h < 3
                  ? 0x897563
                  : h < 4.2
                    ? 0xa29785
                    : 0xfff9e1,
    );
    c.multiplyScalar(
      0.94 + 0.08 * rnd() + 0.08 * Math.sin(2 * x + z) * Math.cos(1.7 * z),
    );
    colors.push(c.r, c.g, c.b);
  }
  land.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const ground = new T.Mesh(
    land,
    new T.MeshStandardMaterial({ vertexColors: true, flatShading: true }),
  );
  ground.receiveShadow = ground.castShadow = true;
  scene.add(ground);
  const sea = new T.PlaneGeometry(40, 40, 120, 120).rotateX(-Math.PI / 2);
  const uv = sea.attributes.position,
    depth = [];
  const stretch = (v: number) =>
    v + Math.sign(v) * Math.max(0, Math.abs(v) - 14) ** 2 * 2;
  for (let i = 0; i < uv.count; i++) {
    const x = stretch(uv.getX(i)),
      z = stretch(uv.getZ(i));
    uv.setXYZ(i, x, 0, z);
    depth.push(height(seed, x, z));
  }
  sea.setAttribute("shore", new T.Float32BufferAttribute(depth, 1));
  const water = new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, light: { value: 1 } },
    vertexShader: `
attribute float shore; varying float h; varying vec2 p;uniform float time;
void main(){p=position.xz;h=shore;vec3 v=position;v.y=.035*sin(p.x*3.+time*2.)+.03*sin(p.y*4.+time);gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);}`,
    fragmentShader: `varying float h;varying vec2 p;uniform float time,light;
float hash(vec2 p){return fract(sin(dot(mod(p,100.),vec2(12.9898,78.233)))*43758.5453);}
void main(){
float w=sin(p.x*2.+time)+sin(p.y*6.-time*2.+sin(p.x*3.))+sin(p.y*3.+time);
float d=h+w*.035;
vec3 c=mix(vec3(.026,.34,.52),vec3(.025,.69,.76),smoothstep(-10.,-1.,d));
c=mix(c,vec3(.42,.93,.84),smoothstep(-1.6,.05,d));
c+=.022*w;
float surf=sin(17.*d-time*2.);
c+=vec3(.54,.37,.31)*(smoothstep(-.17,.01,d)+.64*smoothstep(.82,1.,surf)*smoothstep(-.85,-.06,d));
vec2 g=p*vec2(1.6,6.);float k=hash(floor(g));
float glint=(1.-smoothstep(.05,.4,length(fract(g)-.5)))*smoothstep(.88,1.,sin(k*70.+time*1.6))*step(.74,k);
c+=glint*.49;
gl_FragColor=vec4(c*mix(vec3(.16,.27,.5),vec3(1.),light),1.);}`,
  });
  scene.add(new T.Mesh(sea, water));
  return { ground, water };
}
