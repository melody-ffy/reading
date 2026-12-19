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

function createEarthTextures(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  cloudsMap: THREE.CanvasTexture;
} {
  const W = 1024;
  const H = 512;

  // Deterministic pseudo-random helper so Earth looks consistent every load
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Convert (lon, lat) in degrees to equirectangular canvas (x, y)
  const toXY = (lon: number, lat: number): [number, number] => [
    ((lon + 180) / 360) * W,
    ((90 - lat) / 180) * H,
  ];

  // Draw a polygon with subtle organic coastline subdivision
  const traceCoast = (ctx: CanvasRenderingContext2D, pts: [number, number][]) => {
    const detailed: [number, number][] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      detailed.push(a);
      const midLon = (a[0] + b[0]) / 2 + (rand() - 0.5) * 3.2;
      const midLat = (a[1] + b[1]) / 2 + (rand() - 0.5) * 2.4;
      detailed.push([midLon, midLat]);
    }
    ctx.beginPath();
    detailed.forEach(([lon, lat], idx) => {
      const [x, y] = toXY(lon, lat);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
  };

  // Realistic simplified continent polygons [lon, lat]
  const continents: [number, number][][] = [
    // North America
    [
      [-168, 66], [-152, 71], [-125, 70], [-95, 68], [-80, 62], [-64, 60],
      [-55, 50], [-66, 44], [-75, 36], [-81, 25], [-89, 21], [-84, 10],
      [-78, 8], [-88, 14], [-97, 17], [-106, 22], [-114, 30], [-124, 40],
      [-130, 52], [-148, 60], [-162, 58],
    ],
    // Greenland
    [
      [-52, 60], [-42, 62], [-22, 70], [-18, 81], [-44, 83], [-60, 77], [-55, 68],
    ],
    // South America
    [
      [-80, 10], [-72, 12], [-60, 8], [-48, 0], [-35, -6], [-38, -16],
      [-44, -23], [-54, -34], [-64, -44], [-68, -55], [-74, -52], [-73, -38],
      [-71, -18], [-81, -5],
    ],
    // Europe
    [
      [-9, 37], [3, 43], [-4, 48], [2, 51], [8, 55], [12, 58], [6, 62],
      [18, 69], [30, 70], [42, 67], [58, 68], [60, 52], [44, 46], [30, 46],
      [26, 40], [18, 40], [12, 44], [6, 43], [-2, 37],
    ],
    // UK & Ireland
    [[-6, 50], [2, 51], [1, 58], [-6, 58]],
    // Africa
    [
      [-17, 15], [-13, 28], [-5, 36], [10, 37], [25, 32], [33, 31],
      [42, 12], [51, 11], [41, -2], [40, -15], [33, -26], [20, -35],
      [14, -24], [10, -4], [4, 5], [-8, 5], [-16, 11],
    ],
    // Madagascar
    [[44, -25], [49, -13], [50, -17], [47, -25]],
    // Asia
    [
      [27, 41], [42, 42], [52, 46], [60, 52], [62, 68], [88, 73],
      [120, 73], [155, 70], [174, 65], [162, 58], [142, 54], [135, 44],
      [128, 36], [121, 31], [116, 22], [108, 16], [104, 2], [99, 8],
      [92, 21], [85, 21], [78, 8], [70, 21], [60, 25], [52, 24],
      [58, 18], [44, 13], [35, 29], [34, 36],
    ],
    // Japan
    [[130, 32], [137, 35], [142, 43], [145, 44], [140, 37], [133, 34]],
    // Indonesia / Borneo / New Guinea
    [[96, 5], [105, -6], [118, -8], [118, -4], [106, -2], [100, 3]],
    [[109, 2], [118, 5], [118, -3], [110, -3]],
    [[131, -2], [149, -9], [147, -5], [136, -1]],
    // Australia
    [
      [114, -22], [123, -16], [136, -12], [143, -11], [153, -26],
      [150, -37], [138, -36], [128, -32], [115, -34], [113, -27],
    ],
    // New Zealand
    [[167, -46], [174, -41], [178, -37], [173, -36], [169, -43]],
    // Antarctica
    [
      [-180, -72], [-130, -74], [-80, -72], [-60, -64], [-40, -73],
      [0, -70], [45, -68], [95, -67], [145, -68], [180, -73], [180, -90], [-180, -90],
    ],
  ];

  // 1. Color Albedo Canvas
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = W;
  colorCanvas.height = H;
  const ctx = colorCanvas.getContext('2d')!;

  // Deep ocean gradient (richer dark blue near poles/deep basins, vibrant azure near equator)
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, H);
  oceanGrad.addColorStop(0, '#0C356A');
  oceanGrad.addColorStop(0.22, '#0E488A');
  oceanGrad.addColorStop(0.5, '#125FA8');
  oceanGrad.addColorStop(0.78, '#0E488A');
  oceanGrad.addColorStop(1, '#0C356A');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle deep ocean bathymetry variation
  for (let i = 0; i < 120; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const r = 20 + rand() * 75;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(8, 34, 74, 0.28)' : 'rgba(38, 132, 210, 0.16)');
    g.addColorStop(1, 'rgba(14, 72, 138, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Roughness Canvas (Ocean = smooth 0.35 -> dark grey, Land = matte 0.88 -> light grey)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = W;
  roughCanvas.height = H;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#585858';
  rctx.fillRect(0, 0, W, H);

  // Shallow turquoise coastal glow around continents
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const poly of continents) {
    traceCoast(ctx, poly);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.38)';
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.25)';
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  ctx.restore();

  // Fill continents (clip to land to paint realistic biomes inside!)
  ctx.save();
  ctx.beginPath();
  for (const poly of continents) {
    const detailed: [number, number][] = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      detailed.push(a);
      detailed.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
    }
    detailed.forEach(([lon, lat], idx) => {
      const [x, y] = toXY(lon, lat);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
  }
  // Base lush land gradient
  const landGrad = ctx.createLinearGradient(0, 0, 0, H);
  landGrad.addColorStop(0, '#E8F1F5');
  landGrad.addColorStop(0.14, '#5A8D5E');
  landGrad.addColorStop(0.32, '#3D8247');
  landGrad.addColorStop(0.5, '#2B6E3A');
  landGrad.addColorStop(0.7, '#4B8B4F');
  landGrad.addColorStop(0.86, '#D9E8EE');
  landGrad.addColorStop(1, '#F2F7FA');
  ctx.fillStyle = landGrad;
  ctx.fill();

  // Also paint land as matte on roughness map
  rctx.save();
  rctx.beginPath();
  for (const poly of continents) {
    poly.forEach(([lon, lat], idx) => {
      const [x, y] = toXY(lon, lat);
      if (idx === 0) rctx.moveTo(x, y);
      else rctx.lineTo(x, y);
    });
    rctx.closePath();
  }
  rctx.fillStyle = '#E2E2E2';
  rctx.fill();
  rctx.restore();

  // Clip to land shapes to paint deserts, forests, mountain ranges, and snow
  ctx.clip();

  const paintBiome = (lon: number, lat: number, rxDeg: number, ryDeg: number, color: string) => {
    const [cx, cy] = toXY(lon, lat);
    const rx = (rxDeg / 360) * W;
    const ry = (ryDeg / 180) * H;
    const g = ctx.createRadialGradient(cx, cy, Math.min(rx, ry) * 0.1, cx, cy, Math.max(rx, ry));
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    ctx.translate(-cx, -cy);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(rx, ry), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // Golden desert belts (Sahara, Arabia, Central Asia/Gobi, Outback, SW North America)
  paintBiome(12, 23, 28, 12, 'rgba(217, 185, 122, 0.92)');
  paintBiome(46, 23, 14, 10, 'rgba(214, 179, 114, 0.9)');
  paintBiome(88, 41, 24, 9, 'rgba(196, 171, 118, 0.78)');
  paintBiome(134, -24, 18, 10, 'rgba(205, 148, 92, 0.85)');
  paintBiome(-110, 33, 12, 8, 'rgba(198, 168, 112, 0.72)');

  // Deep tropical rainforests (Amazon, Congo, SE Asia)
  paintBiome(-62, -5, 16, 12, 'rgba(22, 92, 46, 0.88)');
  paintBiome(22, 0, 14, 10, 'rgba(24, 96, 48, 0.85)');
  paintBiome(108, 8, 14, 12, 'rgba(28, 106, 54, 0.8)');

  // Mountain ranges & snow (Himalayas, Andes, Rockies, Greenland ice)
  paintBiome(84, 31, 14, 5, 'rgba(225, 228, 232, 0.65)');
  paintBiome(-70, -24, 5, 24, 'rgba(150, 134, 108, 0.65)');
  paintBiome(-114, 46, 7, 16, 'rgba(155, 145, 125, 0.55)');
  paintBiome(-42, 72, 16, 12, 'rgba(242, 248, 252, 0.92)');

  // Fine terrain texture speckles across all land
  for (let i = 0; i < 650; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const r = 2 + rand() * 8;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(20,50,25,0.1)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 3. Separate Translucent 3D Clouds Canvas
  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = W;
  cloudCanvas.height = H;
  const cctx = cloudCanvas.getContext('2d')!;
  cctx.clearRect(0, 0, W, H);

  // Swirling atmospheric cloud bands & soft cumulus clusters
  for (let i = 0; i < 150; i++) {
    const x = rand() * W;
    const y = 30 + rand() * (H - 60);
    const rx = 18 + rand() * 68;
    const ry = 5 + rand() * 16;
    const rot = (rand() - 0.5) * 0.45;
    cctx.save();
    cctx.translate(x, y);
    cctx.rotate(rot);
    const g = cctx.createRadialGradient(0, 0, 2, 0, 0, rx);
    g.addColorStop(0, `rgba(255, 255, 255, ${0.42 + rand() * 0.35})`);
    g.addColorStop(0.55, 'rgba(245, 250, 255, 0.22)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    cctx.fillStyle = g;
    cctx.scale(1, ry / rx);
    cctx.beginPath();
    cctx.arc(0, 0, rx, 0, Math.PI * 2);
    cctx.fill();
    cctx.restore();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  const cloudsMap = new THREE.CanvasTexture(cloudCanvas);
  cloudsMap.colorSpace = THREE.SRGBColorSpace;

  return { map, roughnessMap, cloudsMap };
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

    const { map: earthTex, roughnessMap: earthRoughTex, cloudsMap: earthCloudsTex } =
      createEarthTextures();
    const earthGeo = new THREE.SphereGeometry(0.95, 48, 48);
    const earthMat = new THREE.MeshStandardMaterial({
      map: earthTex,
      roughnessMap: earthRoughTex,
      roughness: 1.0,
      metalness: 0.06,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    earthMesh.rotation.z = THREE.MathUtils.degToRad(23.4);
    earthSystem.add(earthMesh);

    // Separate rotating 3D cloud sphere
    const cloudsGeo = new THREE.SphereGeometry(0.975, 44, 44);
    const cloudsMat = new THREE.MeshStandardMaterial({
      map: earthCloudsTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      roughness: 0.9,
      metalness: 0.0,
    });
    const earthCloudsMesh = new THREE.Mesh(cloudsGeo, cloudsMat);
    earthCloudsMesh.rotation.z = THREE.MathUtils.degToRad(23.4);
    earthSystem.add(earthCloudsMesh);

    // Soft blue atmospheric halo around Earth
    const atmoGeo = new THREE.SphereGeometry(1.03, 36, 36);
    const atmoMat = new THREE.MeshBasicMaterial({
      color: '#60A5FA',
      transparent: true,
      opacity: 0.14,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const earthAtmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    earthSystem.add(earthAtmoMesh);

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
      earthCloudsMesh.rotation.y += dt * 1.32 * mult;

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
      earthRoughTex.dispose();
      cloudsGeo.dispose();
      cloudsMat.dispose();
      earthCloudsTex.dispose();
      atmoGeo.dispose();
      atmoMat.dispose();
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
