import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { createBrainGeometry, REGION_ANCHORS, clamp01 } from '../../../shared/cognitive/brainGeometry.js';
import { createPassage, passagePose } from '../../../shared/cognitive/passage.js';
import { axonFragment, axonVertex, cortexFragment, cortexVertex, moteFragment, moteVertex } from './passageShaders';

const angles = { focus: .94, learning_capacity: -1.94, sleep_recovery: -2.68 };
const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
function makeResources() {
  const parts = createBrainGeometry().map(({ name, positions, indices }) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.computeVertexNormals();
    return { name, geometry };
  });
  const field = createPassage();
  const fibers = new THREE.BufferGeometry();
  fibers.setAttribute('position', new THREE.BufferAttribute(field.positions, 3));
  fibers.setAttribute('tangent', new THREE.BufferAttribute(field.tangents, 3));
  fibers.setAttribute('strand', new THREE.BufferAttribute(field.strands, 4));
  fibers.setIndex(new THREE.BufferAttribute(field.indices, 1));
  const motes = new THREE.BufferGeometry();
  motes.setAttribute('position', new THREE.BufferAttribute(field.motes, 3));
  motes.setAttribute('seed', new THREE.BufferAttribute(field.seeds, 3));
  // R3F copies scalar uniforms set as props. Pass the shared objects directly
  // to Three so all seven draws see the same time and scroll position.
  const uniforms = {
    time: { value: 0 }, passage: { value: 0 }, resolution: { value: 800 },
    pixelSize: { value: 0.001 }, anchor: { value: new THREE.Vector3(...REGION_ANCHORS.focus) },
    sheen: { value: new THREE.Vector3() },
  };
  const materials = {
    cortex: new THREE.ShaderMaterial({ uniforms, vertexShader: cortexVertex, fragmentShader: cortexFragment, side: THREE.DoubleSide }),
    fibers: new THREE.ShaderMaterial({ ...additive, uniforms, vertexShader: axonVertex, fragmentShader: axonFragment, side: THREE.DoubleSide, forceSinglePass: true }),
    motes: new THREE.ShaderMaterial({ ...additive, uniforms, vertexShader: moteVertex, fragmentShader: moteFragment }),
  };
  return { parts, fibers, motes, uniforms, materials };
}

// Only this scene is mounted on the public route. No user activity is read.
export default function Passage({ progressRef, native, chapter, selectedRegion, onSelectRegion, active, paused, reducedMotion, ready, resetToken, reportResources }) {
  const { camera, size, gl, invalidate } = useThree();
  const group = useRef(), brain = useRef();
  const motion = useRef({ x: 0, y: 0, turn: angles.focus });
  const phase = useRef('');
  const { parts, fibers, motes, uniforms, materials } = useMemo(makeResources, []);
  const target = useMemo(() => new THREE.Vector3(...(REGION_ANCHORS[selectedRegion] || REGION_ANCHORS.focus)), [selectedRegion]);
  const still = paused || reducedMotion;

  useEffect(() => () => {
    parts.forEach(part => part.geometry.dispose());
    fibers.dispose();
    motes.dispose();
    Object.values(materials).forEach(material => material.dispose());
  }, [parts, fibers, motes, materials]);
  useEffect(() => {
    motion.current = { x: 0, y: 0, turn: angles.focus };
    uniforms.time.value = 0;
    uniforms.sheen.value.set(0, 0, 0);
    invalidate();
  }, [resetToken, invalidate, uniforms]);
  useEffect(() => { ready(invalidate); }, [ready, invalidate]);
  useEffect(() => { invalidate(); }, [active, still, selectedRegion, native, chapter, size, invalidate]);

  useFrame(({ pointer }, delta) => {
    if (!active) return;
    const state = motion.current;
    const dt = Math.min(0.065, delta);
    const t = native ? 0 : clamp01(progressRef.current);
    const position = passagePose(t, size.width / Math.max(1, size.height), native);
    const damp = still ? 1 : 1 - Math.exp(-dt * 5.5);
    const reveal = native ? (selectedRegion === 'focus' ? 0 : 1) : THREE.MathUtils.smoothstep(t, 0.14, 1);
    if (!still) {
      uniforms.time.value += dt;
      state.x += (pointer.x - state.x) * damp;
      state.y += (pointer.y - state.y) * damp;
      // Project the damped pointer into the same height-relative space as
      // gl_FragCoord. Ease back toward the brain when the pointer is far away.
      const aspect = size.width / Math.max(1, size.height);
      const span = 2 * position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const x = position.x / span, y = position.y / span;
      const reach = 1.65 / span;
      const phase = uniforms.time.value * .68 + t * 3.1;
      uniforms.sheen.value.set(
        aspect * .5 + x + reach * Math.tanh((state.x * aspect * .5 - x) / reach) + .026 * Math.sin(phase),
        .5 + y + reach * Math.tanh((state.y * .5 - y) / reach) + .021 * Math.cos(phase),
        1 / Math.max(1, size.height * gl.getPixelRatio())
      );
    }
    state.turn += ((angles[selectedRegion] || 0) - state.turn) * damp;
    uniforms.anchor.value.lerp(target, damp);
    uniforms.passage.value = t;
    uniforms.pixelSize.value = 0.68 / Math.max(size.height, 1);
    uniforms.resolution.value = size.height * gl.getPixelRatio();

    camera.position.set(0, 0, position.z);
    camera.rotation.set(0, 0, 0);
    group.current.position.set(position.x, position.y, 0);
    const time = uniforms.time.value;
    brain.current.rotation.set(
      position.pitch + 0.07 * state.y + 0.024 * Math.sin(time * 0.39),
      position.yaw + state.turn * reveal + 0.14 * state.x + 0.09 * Math.sin(time * 0.31),
      -0.065 * t
    );
    if (import.meta.env.DEV) {
      const label = native ? 'native' : t >= .99 ? 'settled' : 'passage';
      if (phase.current !== label && gl.info.render.calls > 0) {
        const vertices = [fibers, motes, ...parts.map(part => part.geometry)]
          .reduce((n, geometry) => n + geometry.attributes.position.count, 0);
        reportResources({ vertices, calls: gl.info.render.calls, dpr: gl.getPixelRatio(), phase: label });
        phase.current = label;
      }
    }
  });

  function select(event) {
    if (native || progressRef.current < .72) return;
    event.stopPropagation();
    const point = brain.current.worldToLocal(event.point.clone());
    const distance = key => point.distanceToSquared(new THREE.Vector3(...REGION_ANCHORS[key]));
    const nearest = Object.keys(angles).sort((a, b) => distance(a) - distance(b))[0];
    onSelectRegion(nearest);
  }
  /* eslint-disable react/no-unknown-property -- These are Fiber mesh properties, including position-x. */
  return <group ref={group}>
    <group ref={brain}>
      {parts.map(({ name, geometry }) => (
        <mesh key={name} geometry={geometry} material={materials.cortex} onClick={select}
          position-x={name.endsWith('hemisphere') ? (name.startsWith('left') ? .055 : -.055) : 0}/>
      ))}
    </group>
    <mesh geometry={fibers} material={materials.fibers} frustumCulled={false}/>
    <points geometry={motes} material={materials.motes} frustumCulled={false}/>
  </group>;
  /* eslint-enable react/no-unknown-property */
}
