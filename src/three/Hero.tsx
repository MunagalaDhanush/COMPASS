import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { COLORS, stage } from './stage.ts';

const NOISE = `vec2 h2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return -1.+2.*fract(sin(p)*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(dot(h2(i),f),dot(h2(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(h2(i+vec2(0,1)),f-vec2(0,1)),dot(h2(i+vec2(1,1)),f-vec2(1,1)),u.x),u.y);}
float height(vec2 p){return noise(p*.32)*1.1+noise(p*.75+4.)*.42+noise(p*1.7)*.13;}`;
/** A compass on a sea chart. The needle turns to the step that is pointed at, and loose data drifts in and falls into line. */
export default function Hero({ dark, heading }: { dark: boolean; heading: number }) {
  const box = useRef<HTMLDivElement>(null), aim = useRef(heading); useEffect(() => { aim.current = heading; }, [heading]);
  useEffect(() => {
    const el = box.current!, c = COLORS[dark ? 'dark' : 'light'], camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100), whole = new THREE.Group();
    const s = stage(el, camera, (w, h) => { const wide = w > 900; camera.position.set(0, 7.6, 10.4); camera.lookAt(0, 0, 0); whole.position.set(wide ? Math.min(3.35, 0.62 + (w / h) * 1.3) : 0, 0, wide ? 0.25 : -1.3); whole.scale.setScalar(wide ? Math.min(1, 0.52 + (w / h) * 0.24) : Math.min(0.92, 0.42 + w / 900)); }), { scene } = s;
    const env = new THREE.PMREMGenerator(s.gl), room = new RoomEnvironment(), light = env.fromScene(room, 0.04); scene.environment = light.texture; scene.environmentIntensity = dark ? 0.5 : 0.75; s.gl.toneMappingExposure = dark ? 1 : 1.12;
    const sun = new THREE.DirectionalLight(0xffffff, dark ? 1.6 : 2.2); sun.position.set(-4, 7, 3); scene.add(sun, whole);
    // The chart: depth lines, shallow water and a little land.
    const col = (n: number) => new THREE.Color(n).convertLinearToSRGB(), chartU = { t: { value: 0 }, sea: { value: col(c.sea) }, deep: { value: col(c.deep) }, land: { value: col(c.land) }, line: { value: col(c.line) }, k: { value: dark ? 0.62 : 0.6 } };
    const chart = new THREE.Mesh(new THREE.PlaneGeometry(44, 30), new THREE.ShaderMaterial({ uniforms: chartU, depthWrite: false, vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 p;uniform float t,k;uniform vec3 sea,deep,land,line;${NOISE}
      void main(){vec2 q=p+vec2(3.1,1.7);float h=height(q)+sin(t*.15)*.012;vec3 col=mix(deep,sea,smoothstep(-.45,.08,h));float shore=smoothstep(.40,.405,h);col=mix(col,land,shore);
      float v=h*11.,w=fwidth(v),l=1.-smoothstep(0.,1.4,abs(fract(v-.5)-.5)/w);float big=1.-smoothstep(0.,2.2,abs(fract(v/5.-.5)-.5)/fwidth(v/5.));float edge=1.-smoothstep(0.,2.4,abs(h-.402)/fwidth(h));
      vec2 g=abs(fract(p/3.-.5)-.5)/fwidth(p/3.);float grid=1.-min(min(g.x,g.y),1.);float a=max(l*.34,max(big*.6,edge))*k;col=mix(col,line,a);col=mix(col,line,grid*.12);
      float fade=smoothstep(22.,8.,abs(p.x))*smoothstep(15.,8.,abs(p.y));gl_FragColor=vec4(mix(sea,col,fade),1.);}` }));
    chart.rotation.x = -Math.PI / 2; chart.position.y = -0.55; chart.renderOrder = -1; scene.add(chart);
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { a: { value: dark ? 0.55 : 0.24 } }, vertexShader: 'varying vec2 u;void main(){u=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float a;void main(){gl_FragColor=vec4(.04,.09,.2,a*smoothstep(.42,.12,length(u)));}' })); shade.rotation.x = -Math.PI / 2; shade.position.set(0.35, -0.53, 0.4); whole.add(shade);
    const metal = new THREE.MeshPhysicalMaterial({ color: c.metal, metalness: 1, roughness: 0.24, clearcoat: 0.4 }), dial = new THREE.MeshPhysicalMaterial({ color: dark ? 0x10264a : 0xfdfdfb, roughness: 0.55, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.2 }), ink = new THREE.MeshStandardMaterial({ color: c.ink, roughness: 0.5 });
    const bowl = new THREE.Group(); whole.add(bowl); const add = (g: THREE.BufferGeometry, m: THREE.Material, y = 0, parent: THREE.Object3D = bowl) => { const o = new THREE.Mesh(g, m); o.position.y = y; parent.add(o); return o; };
    const profile = [[0, -0.42], [1.7, -0.42], [2.08, -0.3], [2.28, -0.02], [2.34, 0.16], [2.26, 0.22], [2.14, 0.2], [2.08, 0.06], [2.06, 0]].map(([x, y]) => new THREE.Vector2(x, y)); add(new THREE.LatheGeometry(profile, 128), metal); add(new THREE.CylinderGeometry(2.07, 2.07, 0.05, 128), dial, -0.02);
    const ticks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.02, 1), ink, 120), o = new THREE.Object3D(); for (let i = 0; i < 120; i++) { const a = (i / 120) * Math.PI * 2, big = i % 20 === 0, mid = i % 10 === 0, len = big ? 0.34 : mid ? 0.22 : 0.11, r = 1.98 - len / 2; o.position.set(Math.sin(a) * r, 0.012, -Math.cos(a) * r); o.rotation.y = -a; o.scale.set(big ? 0.05 : 0.018, 1, len); o.updateMatrix(); ticks.setMatrixAt(i, o.matrix); } bowl.add(ticks);
    // The rose: six long points, one for each step.
    const petal = (len: number, wide: number, side: number) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.03, 0, 0, 0.012, -len, side * wide, 0.012, -wide * 1.2], 3)); g.computeVertexNormals(); return g; }, paleBlue = new THREE.MeshStandardMaterial({ color: dark ? 0x2f5f92 : 0x9fc7dc, roughness: 0.6, side: 2 }), blue = new THREE.MeshStandardMaterial({ color: dark ? 0x1b3f6b : 0x5d93b4, roughness: 0.6, side: 2 });
    for (let i = 0; i < 6; i++) for (const side of [-1, 1]) add(petal(1.5, 0.27, side), side > 0 ? paleBlue : blue).rotation.y = -(i / 6) * Math.PI * 2;
    add(new THREE.TorusGeometry(1.56, 0.008, 6, 128), ink, 0.015).rotation.x = Math.PI / 2;
    // The needle floats over the dial.
    const needle = new THREE.Group(); needle.position.y = 0.26; bowl.add(needle); const half = (len: number, m: THREE.Material, way: number) => { const g = new THREE.BufferGeometry(), w = 0.17, h = 0.07, z = -len * way; g.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, 0, 0, h, 0, 0, 0, z, 0, h, 0, w, 0, 0, 0, 0, z, w, 0, 0, 0, -h, 0, 0, 0, z, 0, -h, 0, -w, 0, 0, 0, 0, z], 3)); g.computeVertexNormals(); needle.add(new THREE.Mesh(g, m)); };
    half(1.72, new THREE.MeshPhysicalMaterial({ color: c.needle, roughness: 0.28, metalness: 0.1, clearcoat: 1, side: 2, emissive: c.needle, emissiveIntensity: dark ? 0.35 : 0.08, flatShading: true }), 1); half(1.35, new THREE.MeshPhysicalMaterial({ color: dark ? 0xdfe8f4 : 0x2b4573, roughness: 0.3, metalness: 0.2, clearcoat: 1, side: 2, flatShading: true }), -1); add(new THREE.SphereGeometry(0.13, 32, 24), metal, 0.05, needle).scale.y = 0.6;
    const rings = [2.62, 2.92].map((r, i) => { const g = new THREE.Mesh(new THREE.TorusGeometry(r, 0.042 - i * 0.008, 16, 160), metal); g.rotation.x = Math.PI / 2; const hold = new THREE.Group(); hold.add(g); for (const k of [0, 1]) { const pin = new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 16), metal); const a = k * Math.PI + (i ? Math.PI / 2 : 0); pin.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); hold.add(pin); } whole.add(hold); return hold; });
    // 26,000 grains of data: scattered at first, then sorted into six lanes around the dial. The graphics card moves them all.
    const N = innerWidth < 700 ? 11_000 : 26_000, seed = new Float32Array(N * 4); for (let i = 0; i < seed.length; i++) seed[i] = Math.random(); const grains = new THREE.BufferGeometry(); grains.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); grains.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    const dust = { t: { value: 0 }, px: { value: Math.min(devicePixelRatio, 1.75) }, a: { value: col(dark ? 0x7fc4ea : 0x2a6f9c) }, b: { value: col(c.needle) }, turn: { value: 0 }, glow: { value: dark ? 0.6 : 0.75 } };
    const points = new THREE.Points(grains, new THREE.ShaderMaterial({ uniforms: dust, transparent: true, depthWrite: false, blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending, vertexShader: `attribute vec4 seed;uniform float t,px,turn;varying float lead,al;
      void main(){float life=fract(seed.x+t*(.028+seed.y*.02)),k=smoothstep(.05,.62,life);float a0=seed.y*6.2832,rr=4.6+seed.z*4.2;vec3 from=vec3(cos(a0)*rr,.15+seed.w*2.6*(1.-seed.z*.4),sin(a0)*rr);from+=vec3(sin(t*.4+seed.x*40.),cos(t*.33+seed.y*37.),sin(t*.37+seed.z*31.))*.28;
      float lane=floor(seed.w*6.)/6.*6.2832,spread=(seed.z-.5)*.13;float along=smoothstep(.55,1.,life),r=mix(2.78+(seed.y-.5)*.22,2.2,along*.0);float ang=lane+spread+(1.-k)*2.4+along*.55;vec3 to=vec3(sin(ang)*r,.1+(seed.x-.5)*.16+sin(ang*3.+t)*.03,-cos(ang)*r);
      vec3 p=mix(from,to,k);p.y+=sin(k*3.1416)*.55*seed.y;float d=abs(atan(sin(ang-turn),cos(ang-turn)));lead=smoothstep(.62,.1,d)*k;al=smoothstep(0.,.08,life)*smoothstep(1.,.93,life)*mix(.42,1.,k);
      vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=px*(1.1+seed.z*1.5+lead*1.3)*13./-v.z;}`, fragmentShader: 'uniform vec3 a,b;uniform float glow;varying float lead,al;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(mix(a,b,lead),al*glow*smoothstep(.5,.2,d));}' })); points.frustumCulled = false; whole.add(points);
    const mouse = { x: 0, y: 0 }, move = (e: PointerEvent) => { mouse.x = (e.clientX / innerWidth - 0.5) * 2; mouse.y = (e.clientY / innerHeight - 0.5) * 2; }; addEventListener('pointermove', move, { passive: true });
    let turn = aim.current, speed = 0, came = s.calm() ? 1 : 0;
    s.start((t, step) => {
      const want = aim.current, d = Math.atan2(Math.sin(want - turn), Math.cos(want - turn)); if (step) { speed += (d * 42 - speed * 5.2) * step; turn += speed * step; came = Math.min(1, came + step / 1.7); } else turn = want;
      needle.rotation.y = -turn; needle.rotation.z = Math.sin(t * 1.1) * 0.012; dust.turn.value = turn; dust.t.value = t; chartU.t.value = t;
      const e = 1 - (1 - came) ** 4; whole.rotation.set(mouse.y * 0.07 + (1 - e) * 0.7, mouse.x * 0.09 - (1 - e) * 1.6, -mouse.x * 0.06); whole.position.y = (1 - e) * 2.4 + Math.sin(t * 0.7) * 0.03;
      rings[0].rotation.set(Math.sin(t * 0.42) * 0.2 + mouse.y * 0.16, 0, Math.sin(t * 0.3) * 0.05); rings[1].rotation.set(0, 0, Math.sin(t * 0.36 + 1) * 0.24 - mouse.x * 0.16);
    });
    const poke = () => { if (s.calm()) s.still(); }; el.addEventListener('aim', poke);
    return () => { removeEventListener('pointermove', move); el.removeEventListener('aim', poke); light.dispose(); env.dispose(); s.end(); };
  }, [dark]);
  useEffect(() => { box.current?.dispatchEvent(new Event('aim')); }, [heading]);
  return <div className="hero-3d" ref={box} aria-hidden="true" />;
}
