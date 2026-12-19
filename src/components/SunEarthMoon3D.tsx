import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Play,
  Pause,
  Eye,
  Orbit,
  Tag,
  RotateCcw,
  Maximize2,
  Minimize2,
} from 'lucide-react';

type CameraMode = 'overview' | 'moon_phase';

interface LabelPos {
  x: number;
  y: number;
  visible: boolean;
}

interface LabelsState {
  sun: LabelPos;
  earth: LabelPos;
  moon: LabelPos;
}

const EARTH_ORBIT_R = 11.2;
const MOON_ORBIT_R = 2.85;

function createSunTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#FFF1A8');
  grad.addColorStop(0.5, '#FFB732');
  grad.addColorStop(1, '#FF8A1E');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  for (let i = 0; i < 240; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 256;
    const r = 6 + Math.random() * 22;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(255,250,210,0.45)' : 'rgba(255,120,20,0.35)');
    g.addColorStop(1, 'rgba(255,160,30,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSunGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255, 240, 175, 0.95)');
  grad.addColorStop(0.3, 'rgba(255, 186, 66, 0.55)');
  grad.addColorStop(0.65, 'rgba(255, 130, 30, 0.16)');
  grad.addColorStop(1, 'rgba(255, 120, 20, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createEarthTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const ocean = ctx.createLinearGradient(0, 0, 0, 256);
  ocean.addColorStop(0, '#38BDF8');
  ocean.addColorStop(0.15, '#1D78D8');
  ocean.addColorStop(0.5, '#135BB8');
  ocean.addColorStop(0.85, '#1D78D8');
  ocean.addColorStop(1, '#38BDF8');
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, 512, 256);

  const continents = [
    { x: 110, y: 95, rx: 52, ry: 34, rot: -0.2 },
    { x: 145, y: 165, rx: 28, ry: 44, rot: 0.25 },
    { x: 270, y: 88, rx: 46, ry: 30, rot: 0.1 },
    { x: 290, y: 150, rx: 34, ry: 42, rot: -0.15 },
    { x: 375, y: 100, rx: 64, ry: 36, rot: 0.08 },
    { x: 420, y: 175, rx: 28, ry: 22, rot: -0.2 },
  ];
  for (const c of continents) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = '#34B368';
    ctx.beginPath();
    ctx.ellipse(0, 0, c.rx, c.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6BD47E';
    ctx.beginPath();
    ctx.ellipse(-c.rx * 0.15, -c.ry * 0.15, c.rx * 0.55, c.ry * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(241, 248, 255, 0.9)';
  ctx.fillRect(0, 0, 512, 16);
  ctx.fillRect(0, 240, 512, 16);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  for (let i = 0; i < 42; i++) {
    const x = Math.random() * 512;
    const y = 24 + Math.random() * 208;
    const rx = 14 + Math.random() * 34;
    const ry = 4 + Math.random() * 9;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, (Math.random() - 0.5) * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMoonTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#D8DCE2';
  ctx.fillRect(0, 0, 512, 256);

  for (let i = 0; i < 18; i++) {
    const x = Math.random() * 512;
    const y = 25 + Math.random() * 206;
    const r = 18 + Math.random() * 44;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(130, 138, 150, 0.42)');
    g.addColorStop(1, 'rgba(130, 138, 150, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 85; i++) {
    const x = Math.random() * 512;
    const y = 16 + Math.random() * 224;
    const r = 3 + Math.random() * 14;
    ctx.fillStyle = 'rgba(248, 250, 252, 0.55)';
    ctx.beginPath();
    ctx.arc(x, y, r + 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(155, 163, 175, 0.72)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(220, 225, 232, 0.55)';
    ctx.beginPath();
    ctx.arc(x + r * 0.22, y + r * 0.22, r * 0.75, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getMoonPhaseLabel(earthAngle: number, moonRelAngle: number): { icon: string; name: string } {
  const sunDirFromEarth = earthAngle + Math.PI;
  let phase = (moonRelAngle - sunDirFromEarth) % (Math.PI * 2);
  if (phase < 0) phase += Math.PI * 2;
  const deg = (phase * 180) / Math.PI;

  if (deg < 22.5 || deg >= 337.5) return { icon: '🌑', name: '新月' };
  if (deg < 67.5) return { icon: '🌒', name: '蛾眉月' };
  if (deg < 112.5) return { icon: '🌓', name: '上弦月' };
  if (deg < 157.5) return { icon: '🌔', name: '盈凸月' };
  if (deg < 202.5) return { icon: '🌕', name: '满月' };
  if (deg < 247.5) return { icon: '🌖', name: '亏凸月' };
  if (deg < 292.5) return { icon: '🌗', name: '下弦月' };
  return { icon: '🌘', name: '残月' };
}

export function SunEarthMoon3D() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState(1.0);
  const [cameraMode, setCameraMode] = useState<CameraMode>('overview');
  const [showLabels, setShowLabels] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [moonPhase, setMoonPhase] = useState<{ icon: string; name: string }>({ icon: '🌔', name: '盈凸月' });
  const [labels, setLabels] = useState<LabelsState>({
    sun: { x: 50, y: 50, visible: false },
    earth: { x: 50, y: 50, visible: false },
    moon: { x: 50, y: 50, visible: false },
  });

  const isPlayingRef = useRef(isPlaying);
  const speedRef = useRef(speed);
  const cameraModeRef = useRef<CameraMode>(cameraMode);
  const showLabelsRef = useRef(showLabels);
  const resetTriggerRef = useRef(0);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    cameraModeRef.current = cameraMode;
  }, [cameraMode]);

  useEffect(() => {
    showLabelsRef.current = showLabels;
  }, [showLabels]);

  // Lock page scroll and allow Escape key to exit fullscreen
  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#060B1A');

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 360;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 300);
    camera.position.set(0, 16.5, 19.5);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    // Controls: 1-finger rotate, 2-finger pinch-zoom + pan (with soft boundary clamping)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = true;
    controls.screenSpacePanning = true;
    controls.panSpeed = 0.85;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.minDistance = 2.6;
    controls.maxDistance = 42;
    controls.target.set(0, 0, 0);

    // Starfield
    const starCount = 1100;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const palette = [
      new THREE.Color('#FFFFFF'),
      new THREE.Color('#DBEAFE'),
      new THREE.Color('#FEF3C7'),
      new THREE.Color('#E0E7FF'),
    ];
    for (let i = 0; i < starCount; i++) {
      const r = 65 + Math.random() * 85;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPositions[i * 3 + 2] = r * Math.cos(phi);
      const col = palette[i % palette.length];
      starColors[i * 3] = col.r;
      starColors[i * 3 + 1] = col.g;
      starColors[i * 3 + 2] = col.b;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.42,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      sizeAttenuation: true,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    const ambientLight = new THREE.AmbientLight('#8CA4D4', 0.14);
    scene.add(ambientLight);

    const sunLight = new THREE.PointLight('#FFF6DD', 3.1, 0, 0);
    sunLight.position.set(0, 0, 0);
    scene.add(sunLight);

    // Sun + warm glow + generous tap hitbox
    const sunTex = createSunTexture();
    const sunGeo = new THREE.SphereGeometry(2.15, 40, 40);
    const sunMat = new THREE.MeshBasicMaterial({ map: sunTex });
    const sunMesh = new THREE.Mesh(sunGeo, sunMat);
    sunMesh.userData = { focusTarget: 'overview' };
    scene.add(sunMesh);

    const glowTex = createSunGlowTexture();
    const glowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: '#FFB732',
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sunGlow = new THREE.Sprite(glowMat);
    sunGlow.scale.set(7.8, 7.8, 1);
    scene.add(sunGlow);

    // Earth Orbit Ring
    const earthOrbitCurve = new THREE.EllipseCurve(0, 0, EARTH_ORBIT_R, EARTH_ORBIT_R, 0, Math.PI * 2, false, 0);
    const earthOrbitPts = earthOrbitCurve.getPoints(128).map((p) => new THREE.Vector3(p.x, 0, p.y));
    const earthOrbitGeo = new THREE.BufferGeometry().setFromPoints(earthOrbitPts);
    const earthOrbitMat = new THREE.LineBasicMaterial({
      color: '#60A5FA',
      transparent: true,
      opacity: 0.34,
    });
    const earthOrbitLine = new THREE.LineLoop(earthOrbitGeo, earthOrbitMat);
    scene.add(earthOrbitLine);

    // Earth System Group
    const earthSystem = new THREE.Group();
    scene.add(earthSystem);

    const earthTex = createEarthTexture();
    const earthGeo = new THREE.SphereGeometry(0.95, 36, 36);
    const earthMat = new THREE.MeshStandardMaterial({
      map: earthTex,
      roughness: 0.72,
      metalness: 0.05,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    earthMesh.rotation.z = THREE.MathUtils.degToRad(23.4);
    earthSystem.add(earthMesh);

    // Larger invisible hit sphere around Earth for easy 7-year-old finger taps
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const earthHitGeo = new THREE.SphereGeometry(1.7, 12, 12);
    const earthHit = new THREE.Mesh(earthHitGeo, hitMat);
    earthHit.userData = { focusTarget: 'moon_phase' };
    earthSystem.add(earthHit);

    // Moon Orbit Ring
    const moonOrbitCurve = new THREE.EllipseCurve(0, 0, MOON_ORBIT_R, MOON_ORBIT_R, 0, Math.PI * 2, false, 0);
    const moonOrbitPts = moonOrbitCurve.getPoints(80).map((p) => new THREE.Vector3(p.x, 0, p.y));
    const moonOrbitGeo = new THREE.BufferGeometry().setFromPoints(moonOrbitPts);
    const moonOrbitMat = new THREE.LineBasicMaterial({
      color: '#E2E8F0',
      transparent: true,
      opacity: 0.42,
    });
    const moonOrbitLine = new THREE.LineLoop(moonOrbitGeo, moonOrbitMat);
    earthSystem.add(moonOrbitLine);

    // Moon Mesh + invisible hit sphere
    const moonTex = createMoonTexture();
    const moonGeo = new THREE.SphereGeometry(0.42, 32, 32);
    const moonMat = new THREE.MeshStandardMaterial({
      map: moonTex,
      roughness: 0.96,
      metalness: 0.0,
    });
    const moonMesh = new THREE.Mesh(moonGeo, moonMat);
    earthSystem.add(moonMesh);

    const moonHitGeo = new THREE.SphereGeometry(1.1, 12, 12);
    const moonHit = new THREE.Mesh(moonHitGeo, hitMat);
    moonHit.userData = { focusTarget: 'moon_phase' };
    moonMesh.add(moonHit);

    // Tap-to-focus raycasting (ignores drag gestures)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let downTime = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (!e.isPrimary) return;
      downX = e.clientX;
      downY = e.clientY;
      downTime = performance.now();
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!e.isPrimary) return;
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      const elapsed = performance.now() - downTime;
      if (dist > 8 || elapsed > 320) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const hits = raycaster.intersectObjects([earthHit, moonHit, sunMesh], false);
      if (hits.length > 0) {
        const targetMode = hits[0].object.userData?.focusTarget as CameraMode | undefined;
        if (targetMode) {
          cameraModeRef.current = targetMode;
          resetTriggerRef.current += 1;
          setCameraMode(targetMode);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Orbital animation state
    let earthAngle = 0.65;
    let moonAngle = 1.85;
    let lastTime = performance.now();
    let lastMode: CameraMode = cameraModeRef.current;
    let lastReset = resetTriggerRef.current;
    const prevEarthPos = new THREE.Vector3(
      Math.cos(earthAngle) * EARTH_ORBIT_R,
      0,
      Math.sin(earthAngle) * EARTH_ORBIT_R
    );
    earthSystem.position.copy(prevEarthPos);

    let phaseCounter = 0;
    let rafId = 0;
    const tempVec = new THREE.Vector3();
    const clampVec = new THREE.Vector3();

    const projectLabel = (worldPos: THREE.Vector3, yOffset: number, w: number, h: number): LabelPos => {
      tempVec.copy(worldPos);
      tempVec.y += yOffset;
      tempVec.project(camera);
      const visible = tempVec.z >= -1 && tempVec.z <= 1;
      return {
        x: ((tempVec.x + 1) / 2) * w,
        y: ((-tempVec.y + 1) / 2) * h,
        visible,
      };
    };

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const mult = isPlayingRef.current ? speedRef.current : 0;

      sunMesh.rotation.y += dt * 0.12 * (isPlayingRef.current ? 1 : 0.25);

      earthAngle += dt * 0.14 * mult;
      moonAngle += dt * 0.88 * mult;

      const newEarthX = Math.cos(earthAngle) * EARTH_ORBIT_R;
      const newEarthZ = Math.sin(earthAngle) * EARTH_ORBIT_R;
      const deltaX = newEarthX - prevEarthPos.x;
      const deltaZ = newEarthZ - prevEarthPos.z;

      earthSystem.position.set(newEarthX, 0, newEarthZ);
      earthMesh.rotation.y += dt * 1.1 * mult;

      moonMesh.position.set(
        Math.cos(moonAngle) * MOON_ORBIT_R,
        0,
        Math.sin(moonAngle) * MOON_ORBIT_R
      );
      moonMesh.rotation.y = -moonAngle;

      const modeChanged = lastMode !== cameraModeRef.current;
      const resetRequested = lastReset !== resetTriggerRef.current;
      if (modeChanged || resetRequested) {
        lastMode = cameraModeRef.current;
        lastReset = resetTriggerRef.current;
        if (cameraModeRef.current === 'overview') {
          controls.target.set(0, 0, 0);
          camera.position.set(0, 16.5, 19.5);
        } else {
          controls.target.set(newEarthX, 0, newEarthZ);
          const radialOut = new THREE.Vector3(newEarthX, 0, newEarthZ).normalize();
          const side = new THREE.Vector3(-radialOut.z, 0, radialOut.x);
          camera.position.set(
            newEarthX + radialOut.x * 5.0 + side.x * 4.0,
            3.4,
            newEarthZ + radialOut.z * 5.0 + side.z * 4.0
          );
        }
      } else if (cameraModeRef.current === 'moon_phase') {
        // Carry both camera and target (including any user pan offset) along with Earth
        camera.position.x += deltaX;
        camera.position.z += deltaZ;
        controls.target.x += deltaX;
        controls.target.z += deltaZ;
      }

      prevEarthPos.set(newEarthX, 0, newEarthZ);
      controls.update();

      // Soft boundary clamping so panning never loses the planets off-screen
      if (cameraModeRef.current === 'overview') {
        const maxPan = 16;
        if (controls.target.length() > maxPan) {
          clampVec.copy(controls.target).setLength(maxPan);
          camera.position.add(clampVec.clone().sub(controls.target));
          controls.target.copy(clampVec);
        }
      } else {
        const maxEarthOffset = 5.5;
        clampVec.set(
          controls.target.x - newEarthX,
          controls.target.y,
          controls.target.z - newEarthZ
        );
        if (clampVec.length() > maxEarthOffset) {
          clampVec.setLength(maxEarthOffset);
          const clampedX = newEarthX + clampVec.x;
          const clampedY = clampVec.y;
          const clampedZ = newEarthZ + clampVec.z;
          camera.position.x += clampedX - controls.target.x;
          camera.position.y += clampedY - controls.target.y;
          camera.position.z += clampedZ - controls.target.z;
          controls.target.set(clampedX, clampedY, clampedZ);
        }
      }

      renderer.render(scene, camera);

      phaseCounter++;
      if (phaseCounter % 3 === 0) {
        const cw = container.clientWidth || width;
        const ch = container.clientHeight || height;
        if (showLabelsRef.current) {
          const sunPos = new THREE.Vector3(0, 0, 0);
          const earthWorld = new THREE.Vector3(newEarthX, 0, newEarthZ);
          const moonWorld = new THREE.Vector3(
            newEarthX + moonMesh.position.x,
            0,
            newEarthZ + moonMesh.position.z
          );
          setLabels({
            sun: projectLabel(sunPos, 2.75, cw, ch),
            earth: projectLabel(earthWorld, 1.45, cw, ch),
            moon: projectLabel(moonWorld, 0.85, cw, ch),
          });
        }
        if (phaseCounter % 9 === 0) {
          const nextPhase = getMoonPhaseLabel(earthAngle, moonAngle);
          setMoonPhase((prev) => (prev.name === nextPhase.name ? prev : nextPhase));
        }
      }
    };

    rafId = requestAnimationFrame(animate);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(1, Math.floor(entry.contentRect.width));
        const h = Math.max(1, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      sunGeo.dispose();
      sunMat.dispose();
      sunTex.dispose();
      glowMat.dispose();
      glowTex.dispose();
      earthGeo.dispose();
      earthMat.dispose();
      earthTex.dispose();
      earthHitGeo.dispose();
      moonGeo.dispose();
      moonMat.dispose();
      moonTex.dispose();
      moonHitGeo.dispose();
      hitMat.dispose();
      earthOrbitGeo.dispose();
      earthOrbitMat.dispose();
      moonOrbitGeo.dispose();
      moonOrbitMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const speedLabel = speed <= 0.55 ? '慢速' : speed <= 1.45 ? '正常' : '快速';

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-[#060B1A]'
          : 'overflow-hidden rounded-3xl bg-[#060B1A] shadow-md ring-1 ring-amber-900/15'
      }
    >
      {/* 3D Viewport (16:9 card normally, full-bleed flex-1 in fullscreen) */}
      <div
        className={`relative w-full select-none ${
          isFullscreen ? 'flex-1 min-h-0' : 'aspect-video'
        }`}
      >
        <div
          ref={containerRef}
          className="h-full w-full touch-none overscroll-none cursor-grab active:cursor-grabbing"
        />

        {/* Top-left Moon Phase Live Pill */}
        <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-slate-900/75 px-3 py-1.5 text-xs sm:text-sm font-bold text-amber-100 backdrop-blur-md ring-1 ring-white/15">
          <span>{moonPhase.icon}</span>
          <span>当前月相：{moonPhase.name}</span>
        </div>

        {/* Top-right Controls: Label Toggle, Reset, Fullscreen */}
        <div className="absolute right-3 top-3 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold backdrop-blur-md transition active:scale-95 cursor-pointer ${
              showLabels
                ? 'bg-amber-500/90 text-white shadow-xs'
                : 'bg-slate-900/70 text-slate-200 ring-1 ring-white/15 hover:bg-slate-800/80'
            }`}
          >
            <Tag className="h-3.5 w-3.5" />
            <span>标签{showLabels ? '开' : '关'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              resetTriggerRef.current += 1;
            }}
            title="重置视角"
            aria-label="重置视角"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-900/70 text-slate-200 ring-1 ring-white/15 backdrop-blur-md transition hover:bg-slate-800/80 active:scale-95 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            title={isFullscreen ? '退出全屏' : '全屏探索'}
            aria-label={isFullscreen ? '退出全屏' : '全屏探索'}
            className="inline-flex items-center gap-1 rounded-full bg-slate-900/80 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-white/20 backdrop-blur-md transition hover:bg-slate-800 active:scale-95 cursor-pointer"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" />
                <span>退出全屏</span>
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" />
                <span>全屏</span>
              </>
            )}
          </button>
        </div>

        {/* Floating Chinese 3D Labels */}
        {showLabels && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {labels.sun.visible && (
              <span
                style={{ transform: `translate(-50%, -100%) translate(${labels.sun.x}px, ${labels.sun.y}px)` }}
                className="absolute left-0 top-0 rounded-full bg-amber-500/90 px-2.5 py-0.5 text-xs font-bold text-white shadow-sm whitespace-nowrap"
              >
                ☀️ 太阳
              </span>
            )}
            {labels.earth.visible && (
              <span
                style={{ transform: `translate(-50%, -100%) translate(${labels.earth.x}px, ${labels.earth.y}px)` }}
                className="absolute left-0 top-0 rounded-full bg-sky-500/90 px-2.5 py-0.5 text-xs font-bold text-white shadow-sm whitespace-nowrap"
              >
                🌍 地球
              </span>
            )}
            {labels.moon.visible && (
              <span
                style={{ transform: `translate(-50%, -100%) translate(${labels.moon.x}px, ${labels.moon.y}px)` }}
                className="absolute left-0 top-0 rounded-full bg-slate-200/95 px-2.5 py-0.5 text-xs font-bold text-slate-900 shadow-sm whitespace-nowrap"
              >
                🌙 月球
              </span>
            )}
          </div>
        )}

        {/* Gesture hint */}
        <div className="pointer-events-none absolute bottom-2.5 left-3 hidden sm:inline-flex items-center rounded-full bg-slate-900/60 px-2.5 py-1 text-[11px] text-slate-300 backdrop-blur-sm">
          👆 单指旋转 · 双指缩放/平移 · 点击地球或月球直接聚焦
        </div>
      </div>

      {/* Kid-Friendly Bottom Control Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2.5 border-t border-white/10 bg-[#0F172A] px-3.5 py-3 sm:px-5 ${
          isFullscreen ? 'pb-[max(0.75rem,env(safe-area-inset-bottom))]' : ''
        }`}
      >
        {/* Play / Pause */}
        <button
          type="button"
          onClick={() => setIsPlaying((p) => !p)}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold shadow-xs transition active:scale-95 cursor-pointer ${
            isPlaying
              ? 'bg-amber-500 text-white hover:bg-amber-600'
              : 'bg-emerald-500 text-white hover:bg-emerald-600'
          }`}
        >
          {isPlaying ? (
            <>
              <Pause className="h-4 w-4 fill-current" />
              <span>暂停</span>
            </>
          ) : (
            <>
              <Play className="h-4 w-4 fill-current" />
              <span>运转</span>
            </>
          )}
        </button>

        {/* Speed Slider */}
        <div className="flex items-center gap-2 rounded-full bg-slate-800/90 px-3.5 py-1.5 ring-1 ring-white/10">
          <span className="text-xs font-semibold text-slate-300 shrink-0">速度</span>
          <input
            type="range"
            min={0.3}
            max={2.4}
            step={0.1}
            value={speed}
            onChange={(e) => setSpeed(parseFloat(e.target.value))}
            aria-label="运转速度"
            className="h-2 w-20 sm:w-28 accent-amber-400 cursor-pointer"
          />
          <span className="w-8 text-center text-xs font-bold text-amber-300">{speedLabel}</span>
        </div>

        {/* Camera Preset Switcher */}
        <div className="inline-flex items-center rounded-full bg-slate-800/90 p-1 ring-1 ring-white/10">
          <button
            type="button"
            onClick={() => setCameraMode('overview')}
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs sm:text-sm font-bold transition cursor-pointer ${
              cameraMode === 'overview'
                ? 'bg-sky-500 text-white shadow-xs'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Orbit className="h-3.5 w-3.5" />
            <span>俯视全景</span>
          </button>
          <button
            type="button"
            onClick={() => setCameraMode('moon_phase')}
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs sm:text-sm font-bold transition cursor-pointer ${
              cameraMode === 'moon_phase'
                ? 'bg-amber-500 text-white shadow-xs'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>贴近看月相</span>
          </button>
        </div>
      </div>
    </div>
  );
}
