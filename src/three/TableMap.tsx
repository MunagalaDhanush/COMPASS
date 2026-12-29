import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Model } from '../../engine/types.ts';
import { COLORS, stage } from './stage.ts';

/** Place the tables: linked ones pull together, all of them push apart. */
function place(m: Model) {
  const linked = m.tables.filter((t) => m.links.some((l) => l.from === t.name || l.to === t.name)), alone = m.tables.filter((t) => !linked.includes(t)), right = alone.length && linked.length ? 2.3 : 4.3;
  const p = linked.map((t, i) => { const a = i * 2.4; return { name: t.name, x: Math.cos(a) * (1 + i * 0.35), z: Math.sin(a) * (1 + i * 0.35) }; }), at = new Map(p.map((x) => [x.name, x])), pairs = new Set(m.links.map((l) => [l.from, l.to].sort().join('|')));
  for (let n = 0; n < 600; n++) { const heat = 0.05 * (1 - n / 600) + 0.004; for (const a of p) { let fx = -a.x * 0.05, fz = -a.z * 0.3; for (const b of p) if (a !== b) { const dx = a.x - b.x, dz = a.z - b.z, d = Math.max(0.3, dx * dx + dz * dz); fx += (dx / d) * 4; fz += (dz / d) * 3; if (pairs.has([a.name, b.name].sort().join('|'))) { fx -= dx * 0.42; fz -= dz * 0.6; } } a.x += Math.max(-4, Math.min(4, fx)) * heat; a.z += Math.max(-4, Math.min(4, fz)) * heat; } }
  const xs = p.map((q) => q.x), zs = p.map((q) => q.z), fit = (v: number, all: number[], lo: number, hi: number) => { const a = Math.min(...all), b = Math.max(...all); return b - a < 0.01 ? (lo + hi) / 2 : lo + ((v - a) / (b - a)) * (hi - lo); }, set = p.map((q) => [fit(q.x, xs, -4.3, right), fit(q.z, zs, -2, 2.1)]); p.forEach((q, i) => { [q.x, q.z] = set[i]; });
  // Move apart whatever still overlaps. A label needs more room sideways than up and down.
  for (let n = 0; n < 160; n++) for (const a of p) { for (const b of p) if (a !== b) { const dx = a.x - b.x || 0.01, dz = a.z - b.z, d = Math.hypot(dx / 2, dz / 1.55); if (d < 1) { const k = ((1 - d) * 0.5) / Math.max(0.05, d); a.x += dx * k; a.z += dz * k; b.x -= dx * k; b.z -= dz * k; } } a.x = Math.max(-4.6, Math.min(right + 0.2, a.x)); a.z = Math.max(-2.3, Math.min(2.3, a.z)); }
  // Tables that link to nothing stand to one side.
  alone.forEach((t, i) => at.set(t.name, linked.length ? { name: t.name, x: 4.5, z: alone.length === 1 ? 0 : -1.5 + (i / (alone.length - 1)) * 3 } : { name: t.name, x: alone.length === 1 ? 0 : -4 + (i / (alone.length - 1)) * 8, z: i % 2 ? 0.8 : -0.8 })); return at;
}
/** The tables as islands on the chart. The size shows how many rows each has, and the moving dots show how they link. */
export default function TableMap({ model, picks, chosen, dark, onChoose }: { model: Model; picks: string[]; chosen: string; dark: boolean; onChoose(name: string): void }) {
  const box = useRef<HTMLDivElement>(null), labels = useRef(new Map<string, HTMLButtonElement>()), state = useRef({ picks, chosen }), tall = innerWidth < 640, at = useMemo(() => { const p = place(model); if (tall) for (const q of p.values()) [q.x, q.z] = [q.z * 1.12, q.x * 0.98]; return p; }, [model, tall]); useEffect(() => { state.current = { picks, chosen }; box.current?.dispatchEvent(new Event('redraw')); }, [picks, chosen]);
  useEffect(() => {
    const el = box.current!, c = COLORS[dark ? 'dark' : 'light'], camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100), world = new THREE.Group(), turn = { y: 0, x: 0 }; let w = 1, h = 1;
    const s = stage(el, camera, (a, b) => { w = a; h = b; const far = Math.max(9.6, (tall ? 12.6 : 19) / (a / b)); camera.position.set(0, far * 0.66, far * 0.76); camera.lookAt(0, -0.1, 0); }); s.scene.add(world);
    const env = new THREE.PMREMGenerator(s.gl), light = env.fromScene(new RoomEnvironment(), 0.04); s.scene.environment = light.texture; s.scene.environmentIntensity = dark ? 0.55 : 0.8; const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(-3, 6, 2); s.scene.add(sun);
    const isles = model.tables.map((t) => {
      const p = at.get(t.name)!, r = 0.24 + Math.log10(Math.max(10, t.rows)) * 0.1, g = new THREE.Group(); g.position.set(p.x, 0, p.z); world.add(g);
      const top = new THREE.MeshPhysicalMaterial({ color: t.avoid ? (dark ? 0x44506a : 0xc3ccd8) : dark ? 0x9c8a5c : c.land, roughness: 0.6, clearcoat: 0.3 }), side = new THREE.MeshStandardMaterial({ color: t.avoid ? (dark ? 0x323c52 : 0xaab6c6) : c.metal, roughness: 0.55 });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.1, 0.24, 56), [side, top, side]); body.position.y = 0.1; g.add(body);
      for (const [k, a] of [[1.28, 0.5], [1.58, 0.24]]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r * k, 0.011, 6, 72), new THREE.MeshBasicMaterial({ color: c.line, transparent: true, opacity: a })); ring.rotation.x = Math.PI / 2; g.add(ring); }
      const halo = new THREE.Mesh(new THREE.TorusGeometry(r * 1.16, 0.035, 10, 80), new THREE.MeshStandardMaterial({ color: c.needle, emissive: c.needle, emissiveIntensity: 0.4 })); halo.rotation.x = Math.PI / 2; halo.position.y = 0.06; g.add(halo); return { t, g, r, top, halo, lift: 0 };
    });
    const seen = new Set<string>(), lines = model.links.filter((l) => { const k = [l.from, l.to].sort().join(); if (seen.has(k)) return false; seen.add(k); return true; }).map((l) => {
      const a = at.get(l.from)!, b = at.get(l.to)!, A = new THREE.Vector3(a.x, 0.12, a.z), B = new THREE.Vector3(b.x, 0.12, b.z), mid = A.clone().lerp(B, 0.5).add(new THREE.Vector3(0, 0.35 + A.distanceTo(B) * 0.12, 0)), curve = new THREE.QuadraticBezierCurve3(A, mid, B), mat = new THREE.MeshBasicMaterial({ color: c.line, transparent: true, opacity: 0.7 }); world.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.016, 6), mat));
      const n = 7, dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 12, 10), new THREE.MeshBasicMaterial({ color: c.needle }), n); world.add(dots); return { l, curve, mat, dots, n };
    });
    const v = new THREE.Vector3(), o = new THREE.Object3D(); let drag: { x: number; y: number } | null = null, spin = 0;
    const down = (e: PointerEvent) => { if ((e.target as HTMLElement).tagName === 'BUTTON' || e.pointerType === 'touch') return; drag = { x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId); }, move = (e: PointerEvent) => { if (!drag) return; turn.y += (e.clientX - drag.x) * 0.006; turn.x = Math.max(-0.35, Math.min(0.45, turn.x + (e.clientY - drag.y) * 0.004)); drag = { x: e.clientX, y: e.clientY }; if (s.calm()) s.still(); }, up = () => { drag = null; }, again = () => { if (s.calm()) s.still(); };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('redraw', again);
    s.start((t, step) => {
      const { picks: on, chosen: one } = state.current; spin += ((drag ? 0 : Math.sin(t * 0.22) * 0.07) - spin) * Math.min(1, step * 2); world.rotation.set(turn.x, turn.y + spin, 0); world.updateMatrixWorld();
      for (const i of isles) { const picked = on.includes(i.t.name), want = i.t.name === one ? 0.32 : picked ? 0.13 : 0; i.lift += (want - i.lift) * (step ? Math.min(1, step * 7) : 1); i.g.position.y = i.lift + (step ? Math.sin(t * 1.2 + i.g.position.x) * 0.02 : 0); i.halo.visible = picked; const b = labels.current.get(i.t.name); if (b) { v.set(0, 0.32, i.r * 0.2).applyMatrix4(i.g.matrixWorld).project(camera); b.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%, -100%)`; } }
      for (const l of lines) { const both = on.includes(l.l.from) && on.includes(l.l.to); l.mat.opacity = both ? 0.9 : 0.35; l.dots.visible = both; if (both) { for (let k = 0; k < l.n; k++) { l.curve.getPoint((k / l.n + t * 0.09) % 1, v); o.position.copy(v); o.updateMatrix(); l.dots.setMatrixAt(k, o.matrix); } l.dots.instanceMatrix.needsUpdate = true; } }
    });
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('redraw', again); light.dispose(); env.dispose(); s.end(); };
  }, [model, at, dark, tall]);
  return <div className="table-map" ref={box}>{model.tables.map((t) => <button type="button" key={t.name} ref={(b) => { if (b) labels.current.set(t.name, b); else labels.current.delete(t.name); }} data-on={picks.includes(t.name)} data-avoid={!!t.avoid} aria-pressed={chosen === t.name} onClick={() => onChoose(t.name)}>{t.name}</button>)}</div>;
}
