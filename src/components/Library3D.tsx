import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { CatalogDay, Category } from '../types';

export interface LibraryShelfGroup {
  category: Category;
  items: CatalogDay[];
}

export interface Library3DProps {
  groups: LibraryShelfGroup[];
  completedSet: Set<string>;
  activeShelfId: string | null; // null = full bookshop entrance view; 'table' = display table; categoryId = wall bookcase
  pulledBookId: string | null;
  onSelectShelf: (shelfId: string | null) => void;
  onPullBook: (book: CatalogDay | null) => void;
}

// Cheerful storybook spine palettes (vibrant, friendly, varied like a real kids' bookstore!)
const BOOKSHOP_PALETTES: Record<string, string[]> = {
  ocean: ['#0EA5E9', '#0284C7', '#14B8A6', '#2563EB', '#38BDF8', '#0D9488'],
  society: ['#F59E0B', '#EA580C', '#EAB308', '#FB923C', '#D97706', '#F97316'],
  dino: ['#10B981', '#16A34A', '#65A30D', '#059669', '#22C55E', '#15803D'],
  science: ['#8B5CF6', '#7C3AED', '#6366F1', '#A855F7', '#0EA5E9', '#4F46E5'],
  space: ['#4338CA', '#3B82F6', '#6366F1', '#1D4ED8', '#7C3AED', '#2563EB'],
  math: ['#EC4899', '#F43F5E', '#D946EF', '#FB7185', '#F59E0B', '#DB2777'],
  thinking: ['#14B8A6', '#06B6D4', '#0EA5E9', '#10B981', '#0D9488', '#0891B2'],
  philosophy: ['#D97706', '#B45309', '#EA580C', '#CA8A04', '#C2410C', '#E11D48'],
  festival: ['#E11D48', '#EF4444', '#F97316', '#F59E0B', '#EC4899', '#DC2626'],
  shanhai: ['#0F766E', '#0D9488', '#0284C7', '#B45309', '#059669', '#BE123C'],
  holmes: ['#92400E', '#B45309', '#78350F', '#1E3A8A', '#065F46', '#9A3412'],
};

const FALLBACK_PALETTE = ['#F59E0B', '#0EA5E9', '#10B981', '#EC4899', '#8B5CF6', '#F97316'];

function shortenTitle(title: string, maxLen = 10): string {
  const cleaned = title
    .replace(/山海经([①-⑯])（大结局）：/, '山海经$1·')
    .replace(/山海经([①-⑯])：/, '山海经$1·')
    .replace(/福尔摩斯([①-⑯])：/, '福尔摩斯$1·');
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1)}…` : cleaned;
}

// Deterministic pseudo-random helper so book sizes/tilts look authentically varied yet stable
function seededRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// ---------- Bright Children's Bookshop Canvas Textures ----------

function createBirchWoodTexture(baseHex = '#DFBC8C', grainHex = '#BA8D57'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 150; i++) {
    const y = (i / 150) * 512 + (Math.random() - 0.5) * 4;
    ctx.strokeStyle = grainHex;
    ctx.globalAlpha = 0.08 + Math.random() * 0.12;
    ctx.lineWidth = 1 + Math.random() * 2.2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.quadraticCurveTo(256, y + (Math.random() - 0.5) * 10, 512, y + (Math.random() - 0.5) * 4);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createWarmFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#C99663';
  ctx.fillRect(0, 0, 512, 512);

  const tones = ['#CE9B68', '#C48F5B', '#D5A674', '#BD8652', '#CCA06E'];
  const plankH = 32;
  const plankW = 128;
  for (let r = 0; r < 16; r++) {
    const off = (r % 2) * 64;
    for (let c = -1; c < 5; c++) {
      ctx.fillStyle = tones[(r * 3 + c + 12) % tones.length];
      ctx.fillRect(c * plankW + off, r * plankH, plankW - 2, plankH - 2);
      ctx.strokeStyle = 'rgba(110, 68, 32, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(c * plankW + off + 0.5, r * plankH + 0.5, plankW - 2, plankH - 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 7);
  return tex;
}

function createPlayfulRugTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const cx = 256;
  const cy = 256;

  // Cheerful cozy pastel braided circular rug
  const rings: Array<[number, string]> = [
    [250, '#F59E0B'],
    [232, '#FFF6E5'],
    [214, '#38BDF8'],
    [194, '#FFF8EC'],
    [176, '#FB7185'],
    [156, '#FEF3C7'],
    [132, '#34D399'],
    [108, '#FFFBF2'],
  ];
  rings.forEach(([r, col]) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
  });

  // Subtle woven stitch lines
  ctx.strokeStyle = 'rgba(140, 96, 48, 0.12)';
  ctx.lineWidth = 2;
  for (let r = 24; r < 248; r += 16) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSunlitArchedWindowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 768;
  const ctx = canvas.getContext('2d')!;

  // Cream wall surrounding arch
  ctx.fillStyle = '#FBF2E1';
  ctx.fillRect(0, 0, 512, 768);

  // Arched window glass path
  ctx.save();
  ctx.beginPath();
  ctx.arc(256, 236, 198, Math.PI, 0, false);
  ctx.lineTo(454, 728);
  ctx.lineTo(58, 728);
  ctx.closePath();
  ctx.clip();

  // Bright cheerful daytime sky & soft garden trees outside
  const sky = ctx.createLinearGradient(0, 30, 0, 728);
  sky.addColorStop(0, '#BCE6FF');
  sky.addColorStop(0.5, '#E4F5FF');
  sky.addColorStop(0.78, '#FFF6DA');
  sky.addColorStop(1, '#C5E8B7');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 768);

  // Soft fluffy white clouds
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  [
    [150, 190, 48],
    [195, 180, 58],
    [245, 194, 44],
    [340, 290, 44],
    [382, 282, 52],
  ].forEach(([x, y, r]) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  });

  // Playful painted stained-glass jellyfish decals on the window (inspired by Eight Cousins bookshop!)
  const drawJellyfish = (x: number, y: number, color: string, scale: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.arc(0, 0, 46, Math.PI, 0, false);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    for (let t = -28; t <= 28; t += 14) {
      ctx.beginPath();
      ctx.moveTo(t, 4);
      ctx.quadraticCurveTo(t + 12, 36, t - 6, 72);
      ctx.quadraticCurveTo(t - 16, 102, t + 6, 128);
      ctx.stroke();
    }
    ctx.restore();
  };
  drawJellyfish(172, 240, '#E11D48', 0.9);
  drawJellyfish(338, 190, '#F59E0B', 0.78);
  drawJellyfish(292, 360, '#0EA5E9', 0.85);

  // Soft green tree foliage silhouette at bottom
  ctx.fillStyle = 'rgba(122, 186, 108, 0.45)';
  [100, 175, 260, 345, 420].forEach((x, idx) => {
    ctx.beginPath();
    ctx.arc(x, 675 + (idx % 2) * 18, 68, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.restore();

  // Crisp white-cream wooden window frame & mullions
  ctx.strokeStyle = '#FFFDF8';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(256, 236, 198, Math.PI, 0, false);
  ctx.lineTo(454, 728);
  ctx.lineTo(58, 728);
  ctx.closePath();
  ctx.stroke();

  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(256, 38);
  ctx.lineTo(256, 728);
  ctx.moveTo(58, 300);
  ctx.lineTo(454, 300);
  ctx.moveTo(58, 455);
  ctx.lineTo(454, 455);
  ctx.moveTo(58, 600);
  ctx.lineTo(454, 600);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPaperEdgeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FDF8EE';
  ctx.fillRect(0, 0, 128, 256);
  for (let x = 5; x < 124; x += 6) {
    ctx.strokeStyle = 'rgba(170, 148, 118, 0.24)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Playful boutique bookstore shelf signboard (bright white/cream wooden sign with colorful category banner!)
function createBookshopSignTexture(
  category: Category,
  count: number,
  readCount: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 150;
  const ctx = canvas.getContext('2d')!;

  // Rounded cream wooden plaque
  ctx.fillStyle = '#FFFDF7';
  ctx.fillRect(0, 0, 640, 150);

  // Colored top accent bar & border matching category
  ctx.fillStyle = category.color;
  ctx.fillRect(0, 0, 640, 22);
  ctx.strokeStyle = category.color;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 632, 142);

  // Category icon circle
  ctx.fillStyle = `${category.color}22`;
  ctx.beginPath();
  ctx.arc(72, 86, 40, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '46px sans-serif';
  ctx.fillText(category.icon, 72, 88);

  // Category title
  ctx.textAlign = 'left';
  ctx.font = 'bold 50px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = '#3B2512';
  ctx.fillText(category.name, 128, 72);

  // Book count & read status
  ctx.font = 'bold 24px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = '#856547';
  ctx.fillText(`共 ${count} 本绘本 · 已读 ${readCount} 本`, 132, 118);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createBookSpineTexture(
  book: CatalogDay,
  volNum: number,
  bgColor: string,
  isDone: boolean
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 160, 512);

  // Subtle soft highlight so spine feels like glossy colorful hardcover picture book
  const grad = ctx.createLinearGradient(0, 0, 160, 0);
  grad.addColorStop(0, 'rgba(0,0,0,0.22)');
  grad.addColorStop(0.18, 'rgba(255,255,255,0.22)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.04)');
  grad.addColorStop(1, 'rgba(0,0,0,0.26)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 160, 512);

  // Playful white/cream storybook bands top & bottom
  ctx.fillStyle = 'rgba(255, 250, 238, 0.85)';
  ctx.fillRect(0, 26, 160, 10);
  ctx.fillRect(0, 474, 160, 10);

  // Cute circular volume badge at top
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.beginPath();
  ctx.arc(80, 72, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 26px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(volNum).padStart(2, '0'), 80, 73);

  // Vertical Chinese title
  const shortTitle = shortenTitle(book.title, 10);
  const chars = Array.from(shortTitle);
  const startY = 114;
  const endY = 406;
  const step = Math.min(34, (endY - startY) / Math.max(chars.length, 1));
  const fontSize = Math.min(30, Math.max(21, Math.floor(step * 0.85)));

  ctx.font = `bold ${fontSize}px "PingFang SC", "Microsoft YaHei", "KaiTi", sans-serif`;
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 3;

  const totalH = chars.length * step;
  const offsetY = startY + (endY - startY - totalH) / 2 + step * 0.5;
  chars.forEach((ch, idx) => {
    ctx.fillText(ch, 80, offsetY + idx * step);
  });
  ctx.shadowBlur = 0;

  // Bottom icon or read badge
  if (isDone) {
    ctx.fillStyle = '#10B981';
    ctx.beginPath();
    ctx.roundRect(30, 420, 100, 38, 19);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 22px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('★ 已读', 80, 440);
  } else {
    ctx.font = '32px sans-serif';
    ctx.fillText(book.badgeIcon || '📖', 80, 440);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createBookFrontCoverTexture(
  book: CatalogDay,
  bgColor: string,
  isDone: boolean,
  img?: HTMLImageElement
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 640);

  if (img && img.complete && img.naturalWidth > 0) {
    const targetAspect = 512 / 640;
    const imgAspect = img.naturalWidth / img.naturalHeight;
    let sx = 0;
    let sy = 0;
    let sw = img.naturalWidth;
    let sh = img.naturalHeight;
    if (imgAspect > targetAspect) {
      sw = img.naturalHeight * targetAspect;
      sx = (img.naturalWidth - sw) / 2;
    } else {
      sh = img.naturalWidth / targetAspect;
      sy = (img.naturalHeight - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, 512, 640);

    const fade = ctx.createLinearGradient(0, 400, 0, 640);
    fade.addColorStop(0, 'rgba(24, 14, 6, 0)');
    fade.addColorStop(0.45, 'rgba(24, 14, 6, 0.72)');
    fade.addColorStop(1, 'rgba(24, 14, 6, 0.92)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 400, 512, 240);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.roundRect(28, 28, 456, 584, 20);
    ctx.fill();
    ctx.font = '112px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(book.badgeIcon || '📖', 256, 250);
  }

  // Left hardcover hinge groove
  const sheen = ctx.createLinearGradient(0, 0, 40, 0);
  sheen.addColorStop(0, 'rgba(0,0,0,0.34)');
  sheen.addColorStop(0.35, 'rgba(255,255,255,0.28)');
  sheen.addColorStop(0.65, 'rgba(0,0,0,0.12)');
  sheen.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 40, 640);

  // Cute emerald "已读" sticker at top-right on cover
  if (isDone) {
    ctx.fillStyle = '#10B981';
    ctx.beginPath();
    ctx.roundRect(366, 24, 120, 48, 24);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 26px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✓ 已读', 426, 49);
  }

  // Crisp title at bottom of picture book cover
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = 'bold 34px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 6;

  const lines: string[] = [];
  let line = '';
  for (const ch of book.title) {
    const test = line + ch;
    if (ctx.measureText(test).width > 430 && line.length > 0) {
      lines.push(line);
      line = ch;
      if (lines.length === 2) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < 3) lines.push(line);

  const startY = 606 - lines.length * 44;
  lines.forEach((ln, idx) => {
    ctx.fillText(ln, 40, startY + idx * 44);
  });
  ctx.shadowBlur = 0;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createBannerSignTexture(text: string, sub: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFDF7';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#3B2512';
  ctx.font = 'bold 42px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(text, 256, 48);
  ctx.fillStyle = '#B45309';
  ctx.font = 'bold 22px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(sub, 256, 94);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------- Cute Low-Poly Bookstore Toy Props on Top of Bookcases ----------
function buildPlayfulShelfTopper(
  categoryId: string,
  colorHex: string,
  track: <T extends { dispose: () => void }>(o: T) => T
): THREE.Group {
  const g = new THREE.Group();
  const mainMat = track(new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.65 }));
  const creamMat = track(new THREE.MeshStandardMaterial({ color: '#FFF6E5', roughness: 0.7 }));
  const darkMat = track(new THREE.MeshStandardMaterial({ color: '#2B211A', roughness: 0.5 }));
  const goldMat = track(new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.4, metalness: 0.35 }));

  if (categoryId === 'space') {
    // Cute ringed Saturn planet!
    const planet = new THREE.Mesh(track(new THREE.SphereGeometry(0.2, 20, 20)), mainMat);
    planet.position.y = 0.28;
    g.add(planet);
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.32, 0.035, 10, 32)), goldMat);
    ring.position.y = 0.28;
    ring.rotation.x = 1.2;
    ring.rotation.y = 0.3;
    g.add(ring);
  } else if (categoryId === 'ocean') {
    // Adorable plush blue whale!
    const body = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 18, 16)), mainMat);
    body.scale.set(1.35, 0.9, 0.95);
    body.position.y = 0.2;
    g.add(body);
    const tail = new THREE.Mesh(track(new THREE.ConeGeometry(0.14, 0.22, 8)), mainMat);
    tail.position.set(0.32, 0.24, 0);
    tail.rotation.z = -1.1;
    g.add(tail);
    const eye = new THREE.Mesh(track(new THREE.SphereGeometry(0.03, 10, 10)), darkMat);
    eye.position.set(-0.2, 0.24, 0.14);
    g.add(eye);
  } else if (categoryId === 'dino') {
    // Adorable green plush dinosaur!
    const body = new THREE.Mesh(track(new THREE.SphereGeometry(0.18, 16, 16)), mainMat);
    body.scale.set(1.25, 0.95, 0.9);
    body.position.set(0, 0.22, 0);
    g.add(body);
    const neck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.08, 0.28, 12)), mainMat);
    neck.position.set(-0.14, 0.4, 0);
    neck.rotation.z = 0.25;
    g.add(neck);
    const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.095, 14, 14)), mainMat);
    head.position.set(-0.2, 0.52, 0);
    g.add(head);
  } else if (categoryId === 'shanhai') {
    // Miniature blue-green mountain peaks + golden cloud
    const peak1 = new THREE.Mesh(track(new THREE.ConeGeometry(0.22, 0.48, 6)), mainMat);
    peak1.position.set(0, 0.24, 0);
    g.add(peak1);
    const peak2 = new THREE.Mesh(track(new THREE.ConeGeometry(0.16, 0.34, 6)), track(new THREE.MeshStandardMaterial({ color: '#14B8A6', roughness: 0.7 })));
    peak2.position.set(0.22, 0.17, 0.05);
    g.add(peak2);
    const sun = new THREE.Mesh(track(new THREE.SphereGeometry(0.09, 14, 14)), goldMat);
    sun.position.set(-0.16, 0.42, -0.05);
    g.add(sun);
  } else if (categoryId === 'holmes') {
    // Giant playful golden magnifying glass!
    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(0.17, 0.032, 12, 24)), goldMat);
    rim.position.set(0, 0.36, 0);
    g.add(rim);
    const glass = new THREE.Mesh(
      track(new THREE.CircleGeometry(0.15, 20)),
      track(new THREE.MeshStandardMaterial({ color: '#BAE6FD', transparent: true, opacity: 0.55, side: THREE.DoubleSide }))
    );
    glass.position.set(0, 0.36, 0);
    g.add(glass);
    const handle = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.035, 0.24, 10)), darkMat);
    handle.position.set(0.15, 0.16, 0);
    handle.rotation.z = 0.6;
    g.add(handle);
  } else {
    // Cute colorful wooden storybook stacking bear / plushie + wooden blocks
    const torso = new THREE.Mesh(track(new THREE.SphereGeometry(0.16, 16, 16)), mainMat);
    torso.position.y = 0.16;
    g.add(torso);
    const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.13, 16, 16)), creamMat);
    head.position.y = 0.36;
    g.add(head);
    const earL = new THREE.Mesh(track(new THREE.SphereGeometry(0.045, 10, 10)), mainMat);
    earL.position.set(-0.1, 0.47, 0);
    g.add(earL);
    const earR = earL.clone();
    earR.position.x = 0.1;
    g.add(earR);
  }
  return g;
}

// ---------- Component ----------

interface BookRecord {
  id: string; // unique mesh key (allows table/carousel display copies + shelf books!)
  book: CatalogDay;
  shelfId: string;
  mesh: THREE.Mesh;
  homeWorldPos: THREE.Vector3;
  homeWorldQuat: THREE.Quaternion;
  hoverOffset: THREE.Vector3;
  frontFaceDir: 'plusX' | 'plusZ' | 'plusY'; // which face shows the cover on this mesh
  frontMaterial: THREE.MeshStandardMaterial;
  coverLoaded: boolean;
  bgColor: string;
  isDone: boolean;
  baseScale: THREE.Vector3;
}

interface ShelfRecord {
  id: string;
  name: string;
  cameraPos: THREE.Vector3;
  lookTarget: THREE.Vector3;
}

export function Library3D({
  groups,
  completedSet,
  activeShelfId,
  pulledBookId,
  onSelectShelf,
  onPullBook,
}: Library3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [hoveredLabel, setHoveredLabel] = useState<{
    text: string;
    sub?: string;
    x: number;
    y: number;
  } | null>(null);

  const propsRef = useRef({
    activeShelfId,
    pulledBookId,
    onSelectShelf,
    onPullBook,
  });
  propsRef.current = { activeShelfId, pulledBookId, onSelectShelf, onPullBook };

  // Track which specific 3D mesh instance was clicked (e.g. table book vs shelf book)
  const pulledInstanceKeyRef = useRef<string | null>(null);

  const camTransitionRef = useRef<{
    active: boolean;
    targetPos: THREE.Vector3;
    targetLook: THREE.Vector3;
  }>({
    active: false,
    targetPos: new THREE.Vector3(0, 3.0, 7.6),
    targetLook: new THREE.Vector3(0, 1.85, -1.8),
  });

  const shelvesMapRef = useRef<Map<string, ShelfRecord>>(new Map());
  const booksListRef = useRef<BookRecord[]>([]);

  // Clear pulled mesh instance when modal closes
  useEffect(() => {
    if (!pulledBookId) {
      pulledInstanceKeyRef.current = null;
      return;
    }
    // If pulled externally (e.g., via "随机抽书"), pick the shelf copy of that book
    if (
      !pulledInstanceKeyRef.current ||
      !pulledInstanceKeyRef.current.endsWith(`:${pulledBookId}`)
    ) {
      const match = booksListRef.current.find((b) => b.book.id === pulledBookId);
      if (match) {
        pulledInstanceKeyRef.current = match.id;
      }
    }
    // Ensure its cover image is loaded right away
    const targetRec = booksListRef.current.find((b) => b.id === pulledInstanceKeyRef.current);
    if (targetRec && !targetRec.coverLoaded && targetRec.book.coverImage) {
      targetRec.coverLoaded = true;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const old = targetRec.frontMaterial.map;
        targetRec.frontMaterial.map = createBookFrontCoverTexture(
          targetRec.book,
          targetRec.bgColor,
          targetRec.isDone,
          img
        );
        targetRec.frontMaterial.needsUpdate = true;
        old?.dispose();
      };
      img.src = targetRec.book.coverImage;
    }
  }, [pulledBookId]);

  // Smooth camera glide when switching between Hall / Display Table / any Category Bookcase
  useEffect(() => {
    const entrancePos = new THREE.Vector3(0, 3.0, 7.6);
    const entranceLook = new THREE.Vector3(0, 1.85, -1.8);

    if (!activeShelfId) {
      camTransitionRef.current = {
        active: true,
        targetPos: entrancePos,
        targetLook: entranceLook,
      };
    } else {
      const rec = shelvesMapRef.current.get(activeShelfId);
      if (rec) {
        camTransitionRef.current = {
          active: true,
          targetPos: rec.cameraPos.clone(),
          targetLook: rec.lookTarget.clone(),
        };
      }
    }
  }, [activeShelfId]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // ---------- Bright, Sun-Drenched Children's Bookshop Scene ----------
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#FAF1E0');
    scene.fog = new THREE.Fog('#FAF1E0', 18, 34);

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 60);
    camera.position.set(0, 3.0, 7.6);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.rotateSpeed = 0.55;
    controls.zoomSpeed = 0.85;
    controls.minDistance = 1.6;
    controls.maxDistance = 11.5;
    controls.minPolarAngle = 0.52;
    controls.maxPolarAngle = 1.56;
    controls.target.set(0, 1.85, -1.8);
    controls.update();

    const onControlStart = () => {
      camTransitionRef.current.active = false;
    };
    controls.addEventListener('start', onControlStart);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(obj: T): T => {
      disposables.push(obj);
      return obj;
    };

    // ---------- Bright Cheerful Daytime Lighting ----------
    const hemiLight = new THREE.HemisphereLight('#FFFFFF', '#E8CFA8', 1.35);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#FFF5E0', 1.45);
    sunLight.position.set(5, 11, 7);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 28;
    sunLight.shadow.camera.left = -13;
    sunLight.shadow.camera.right = 13;
    sunLight.shadow.camera.top = 13;
    sunLight.shadow.camera.bottom = -13;
    sunLight.shadow.bias = -0.0008;
    scene.add(sunLight);

    const windowBounce = new THREE.PointLight('#FFF0CC', 1.1, 20, 1.5);
    windowBounce.position.set(-4.5, 4.5, -2.5);
    scene.add(windowBounce);

    const centerWarmSpot = new THREE.PointLight('#FFE8B8', 1.05, 18, 1.5);
    centerWarmSpot.position.set(3.5, 4.8, 2.5);
    scene.add(centerWarmSpot);

    // ---------- Shared Bookshop Materials ----------
    const birchTex = track(createBirchWoodTexture('#E4C293', '#C49A64'));
    const honeyPineTex = track(createBirchWoodTexture('#D4A66F', '#AE7D47'));
    const backPanelTex = track(createBirchWoodTexture('#F6E8D0', '#DFC7A2'));
    const floorTex = track(createWarmFloorTexture());
    const rugTex = track(createPlayfulRugTexture());
    const windowTex = track(createSunlitArchedWindowTexture());
    const paperTex = track(createPaperEdgeTexture());

    const birchMat = track(new THREE.MeshStandardMaterial({ map: birchTex, roughness: 0.62 }));
    const honeyPineMat = track(new THREE.MeshStandardMaterial({ map: honeyPineTex, roughness: 0.58 }));
    const backPanelMat = track(new THREE.MeshStandardMaterial({ map: backPanelTex, roughness: 0.85 }));
    const creamWallMat = track(new THREE.MeshStandardMaterial({ color: '#FBF2E1', roughness: 0.92 }));
    const whiteTrimMat = track(new THREE.MeshStandardMaterial({ color: '#FFFDF8', roughness: 0.65 }));
    const paperMat = track(new THREE.MeshStandardMaterial({ map: paperTex, roughness: 0.85 }));

    // ---------- Bright Cozy Rectangular Children's Bookshop Architecture ----------
    // Room dimensions: 17 wide (X: -8.5..+8.5), 14 deep (Z: -6.8..+7.2), 6.2 high
    const roomW = 17.4;
    const roomD = 14.4;
    const roomH = 6.2;

    // Warm wood floor
    const floorMesh = new THREE.Mesh(
      track(new THREE.PlaneGeometry(roomW, roomD)),
      track(new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.56 }))
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, 0, 0.2);
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // Cheerful pastel braided rug under the center book tables
    const rugMesh = new THREE.Mesh(
      track(new THREE.CircleGeometry(3.5, 48)),
      track(new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.95 }))
    );
    rugMesh.rotation.x = -Math.PI / 2;
    rugMesh.position.set(0.2, 0.012, 0.6);
    rugMesh.receiveShadow = true;
    scene.add(rugMesh);

    // Back, Left, Right, and Front cream walls
    const backWall = new THREE.Mesh(track(new THREE.PlaneGeometry(roomW, roomH)), creamWallMat);
    backWall.position.set(0, roomH / 2, -6.9);
    backWall.receiveShadow = true;
    scene.add(backWall);

    const leftWall = new THREE.Mesh(track(new THREE.PlaneGeometry(roomD, roomH)), creamWallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-roomW / 2, roomH / 2, 0.2);
    leftWall.receiveShadow = true;
    scene.add(leftWall);

    const rightWall = new THREE.Mesh(track(new THREE.PlaneGeometry(roomD, roomH)), creamWallMat);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(roomW / 2, roomH / 2, 0.2);
    rightWall.receiveShadow = true;
    scene.add(rightWall);

    const frontWall = new THREE.Mesh(track(new THREE.PlaneGeometry(roomW, roomH)), creamWallMat);
    frontWall.rotation.y = Math.PI;
    frontWall.position.set(0, roomH / 2, 7.4);
    scene.add(frontWall);

    // Bright white-cream ceiling with cozy exposed wooden beams
    const ceiling = new THREE.Mesh(
      track(new THREE.PlaneGeometry(roomW, roomD)),
      track(new THREE.MeshStandardMaterial({ color: '#FFFDF8', roughness: 0.9, side: THREE.DoubleSide }))
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, roomH, 0.2);
    scene.add(ceiling);

    for (let z = -4.5; z <= 5.5; z += 3.2) {
      const beam = new THREE.Mesh(track(new THREE.BoxGeometry(roomW, 0.24, 0.22)), birchMat);
      beam.position.set(0, roomH - 0.12, z);
      scene.add(beam);
    }

    // Two big sunny arched windows with playful jellyfish decals on the upper right & left back corners!
    const winMat = track(
      new THREE.MeshBasicMaterial({ map: windowTex })
    );
    const winGeo = track(new THREE.PlaneGeometry(2.2, 3.2));
    [
      { pos: [6.4, 4.15, -6.82] as [number, number, number], rotY: 0 },
      { pos: [-6.4, 4.15, -6.82] as [number, number, number], rotY: 0 },
      { pos: [8.62, 4.15, 3.8] as [number, number, number], rotY: -Math.PI / 2 },
      { pos: [-8.62, 4.15, 3.8] as [number, number, number], rotY: Math.PI / 2 },
    ].forEach(({ pos, rotY }) => {
      const win = new THREE.Mesh(winGeo, winMat);
      win.position.set(pos[0], pos[1], pos[2]);
      win.rotation.y = rotY;
      scene.add(win);
    });

    // Cheerful colorful triangular bunting pennant flags strung across the shop ceiling!
    const flagColors = ['#F59E0B', '#38BDF8', '#FB7185', '#34D399', '#A78BFA', '#FBBF24'];
    const flagShape = new THREE.Shape();
    flagShape.moveTo(-0.16, 0);
    flagShape.lineTo(0.16, 0);
    flagShape.lineTo(0, -0.34);
    flagShape.closePath();
    const flagGeo = track(new THREE.ShapeGeometry(flagShape));
    const flagMats = flagColors.map((c) =>
      track(new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, side: THREE.DoubleSide }))
    );

    const addGarland = (start: THREE.Vector3, end: THREE.Vector3, sag: number, count: number) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        const p = new THREE.Vector3().lerpVectors(start, end, t);
        p.y -= Math.sin(t * Math.PI) * sag;
        pts.push(p);
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const stringGeo = track(new THREE.TubeGeometry(curve, 24, 0.012, 6, false));
      const stringMesh = new THREE.Mesh(stringGeo, whiteTrimMat);
      scene.add(stringMesh);

      for (let i = 1; i < count; i++) {
        const p = pts[i];
        const flag = new THREE.Mesh(flagGeo, flagMats[i % flagMats.length]);
        flag.position.copy(p);
        flag.rotation.y = Math.atan2(end.z - start.z, end.x - start.x) * -1;
        scene.add(flag);
      }
    };

    addGarland(new THREE.Vector3(-7.6, 5.4, -2.5), new THREE.Vector3(7.6, 5.4, -2.5), 0.75, 22);
    addGarland(new THREE.Vector3(-7.6, 5.45, 2.2), new THREE.Vector3(7.6, 5.45, 2.2), 0.65, 20);

    // Cute colorful hanging paper lantern orb in center (inspired by Photo 2!)
    const lanternMesh = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.36, 20, 16)),
      track(
        new THREE.MeshStandardMaterial({
          color: '#FB7185',
          emissive: '#F43F5E',
          emissiveIntensity: 0.35,
          roughness: 0.75,
        })
      )
    );
    lanternMesh.position.set(0, 5.15, 0.4);
    scene.add(lanternMesh);
    const lanternCord = new THREE.Mesh(track(new THREE.CylinderGeometry(0.01, 0.01, 0.9, 6)), whiteTrimMat);
    lanternCord.position.set(0, 5.72, 0.4);
    scene.add(lanternCord);

    // ---------- Shared Book & Shelf Registries ----------
    const shelvesMap = new Map<string, ShelfRecord>();
    const booksList: BookRecord[] = [];
    const clickableMeshes: THREE.Object3D[] = [];
    const bookRoot = new THREE.Group();
    scene.add(bookRoot);

    // Helper to lazily load real cover image onto a book mesh's front cover
    const loadCoverOntoRecord = (rec: BookRecord) => {
      if (rec.coverLoaded || !rec.book.coverImage) return;
      rec.coverLoaded = true;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const old = rec.frontMaterial.map;
        rec.frontMaterial.map = createBookFrontCoverTexture(
          rec.book,
          rec.bgColor,
          rec.isDone,
          img
        );
        rec.frontMaterial.needsUpdate = true;
        old?.dispose();
      };
      img.src = rec.book.coverImage;
    };

    // Helper to create a real 3D hardcover book mesh
    const create3DBookMesh = (
      book: CatalogDay,
      volNum: number,
      bgColor: string,
      dims: { w: number; h: number; d: number },
      preloadCover: boolean
    ) => {
      const isDone = completedSet.has(book.id);
      const spineTex = track(createBookSpineTexture(book, volNum, bgColor, isDone));
      const spineMat = track(new THREE.MeshStandardMaterial({ map: spineTex, roughness: 0.52 }));
      const frontTex = track(createBookFrontCoverTexture(book, bgColor, isDone));
      const frontMat = track(new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.46 }));
      const backMat = track(new THREE.MeshStandardMaterial({ color: bgColor, roughness: 0.65 }));

      // BoxGeometry faces: [+X frontCover, -X backCover, +Y topPages, -Y bottomPages, +Z spine, -Z foreEdgePages]
      const geo = track(new THREE.BoxGeometry(dims.w, dims.h, dims.d));
      const mesh = new THREE.Mesh(geo, [frontMat, backMat, paperMat, paperMat, spineMat, paperMat]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return { mesh, frontMat, isDone, preloadCover };
    };

    // ---------- 1. CENTER BIRCHWOOD DISPLAY TABLE ("今日精选展书桌" — Photos 2 & 4!) ----------
    const tableGroup = new THREE.Group();
    tableGroup.position.set(-1.75, 0, 0.85);
    tableGroup.rotation.y = 0.16;
    scene.add(tableGroup);

    // Lower wide birch table deck
    const mainTableTop = new THREE.Mesh(track(new THREE.BoxGeometry(2.7, 0.08, 1.55)), birchMat);
    mainTableTop.position.set(0, 0.78, 0);
    mainTableTop.castShadow = true;
    mainTableTop.receiveShadow = true;
    mainTableTop.userData = { kind: 'shelf', shelfId: 'table' };
    tableGroup.add(mainTableTop);
    clickableMeshes.push(mainTableTop);

    // 4 tapered birch table legs + bottom shelf
    [
      [-1.18, -0.62],
      [1.18, -0.62],
      [-1.18, 0.62],
      [1.18, 0.62],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(track(new THREE.BoxGeometry(0.09, 0.76, 0.09)), honeyPineMat);
      leg.position.set(lx, 0.38, lz);
      leg.castShadow = true;
      tableGroup.add(leg);
    });
    const tableLowerShelf = new THREE.Mesh(track(new THREE.BoxGeometry(2.45, 0.06, 1.3)), honeyPineMat);
    tableLowerShelf.position.set(0, 0.24, 0);
    tableLowerShelf.receiveShadow = true;
    tableGroup.add(tableLowerShelf);

    // Upper stepped wooden riser shelf on the table (just like Photo 4!)
    const riserDeck = new THREE.Mesh(track(new THREE.BoxGeometry(2.05, 0.06, 0.56)), honeyPineMat);
    riserDeck.position.set(0, 1.12, -0.18);
    riserDeck.castShadow = true;
    riserDeck.receiveShadow = true;
    tableGroup.add(riserDeck);
    [-0.85, 0.85].forEach((rx) => {
      const support = new THREE.Mesh(track(new THREE.BoxGeometry(0.07, 0.32, 0.44)), honeyPineMat);
      support.position.set(rx, 0.96, -0.18);
      tableGroup.add(support);
    });

    // Cute tabletop wooden sign "今日精选桌"
    const tableSignTex = track(createBannerSignTexture('✨ 今日精选书桌', '点一本喜欢的绘本拿起来看'));
    const tableSign = new THREE.Mesh(
      track(new THREE.BoxGeometry(1.1, 0.28, 0.04)),
      track(new THREE.MeshStandardMaterial({ map: tableSignTex, roughness: 0.5 }))
    );
    tableSign.position.set(0, 1.82, -0.34);
    tableSign.userData = { kind: 'shelf', shelfId: 'table' };
    tableGroup.add(tableSign);
    clickableMeshes.push(tableSign);
    const signPost = new THREE.Mesh(track(new THREE.CylinderGeometry(0.02, 0.02, 0.65, 8)), honeyPineMat);
    signPost.position.set(0, 1.44, -0.34);
    tableGroup.add(signPost);

    tableGroup.updateMatrixWorld(true);
    shelvesMap.set('table', {
      id: 'table',
      name: '今日精选书桌',
      cameraPos: new THREE.Vector3(-1.35, 2.35, 3.85),
      lookTarget: new THREE.Vector3(-1.7, 1.05, 0.8),
    });

    // Populate the Display Table with REAL clickable featured books:
    // - 4 propped face-out on the upper riser (slightly tilted back like a real bookstore!)
    // - 4 lying flat in casual angled stacks on the front lower deck!
    const featuredPool: Array<{ book: CatalogDay; catId: string; color: string }> = [];
    groups.forEach((g) => {
      const pal = BOOKSHOP_PALETTES[g.category.id] ?? FALLBACK_PALETTE;
      const pick = g.items.find((d) => !completedSet.has(d.id) && d.coverImage) ?? g.items[0];
      if (pick) featuredPool.push({ book: pick, catId: g.category.id, color: pal[0] });
    });

    // Quaternion helpers:
    // Book local axes: +X = front cover, +Y = top of cover, +Z = spine.
    // makeFaceOutQuat(leanBackRad, yawRad): front cover faces +Z (rotated by yawRad), top leans back by leanBackRad!
    const X_AXIS = new THREE.Vector3(1, 0, 0);
    const Y_AXIS = new THREE.Vector3(0, 1, 0);
    const makeFaceOutQuat = (leanBackRad: number, yawRad = 0) => {
      const qTurnFront = new THREE.Quaternion().setFromAxisAngle(Y_AXIS, -Math.PI / 2);
      const qLean = new THREE.Quaternion().setFromAxisAngle(X_AXIS, -leanBackRad);
      const qYaw = new THREE.Quaternion().setFromAxisAngle(Y_AXIS, yawRad);
      return qYaw.multiply(qLean).multiply(qTurnFront);
    };

    // 4 upright face-out books on the table riser
    featuredPool.slice(0, 4).forEach((entry, i) => {
      const dims = { w: 0.06, h: 0.54 + (i % 2) * 0.06, d: 0.44 };
      const { mesh, frontMat, isDone } = create3DBookMesh(entry.book, i + 1, entry.color, dims, true);
      const localQuat = makeFaceOutQuat(0.24, (i - 1.5) * 0.09);
      const localPos = new THREE.Vector3(-0.76 + i * 0.51, 1.15 + dims.h / 2 - 0.02, -0.18);
      const worldPos = localPos.clone().applyMatrix4(tableGroup.matrixWorld);
      const worldQuat = tableGroup.quaternion.clone().multiply(localQuat);

      mesh.position.copy(worldPos);
      mesh.quaternion.copy(worldQuat);
      const instId = `table-riser:${entry.book.id}`;
      mesh.userData = { kind: 'book', instanceId: instId, bookId: entry.book.id, shelfId: 'table' };
      bookRoot.add(mesh);
      clickableMeshes.push(mesh);

      const rec: BookRecord = {
        id: instId,
        book: entry.book,
        shelfId: 'table',
        mesh,
        homeWorldPos: worldPos,
        homeWorldQuat: worldQuat,
        hoverOffset: new THREE.Vector3(0, 0.12, 0.08),
        frontFaceDir: 'plusX',
        frontMaterial: frontMat,
        coverLoaded: false,
        bgColor: entry.color,
        isDone,
        baseScale: new THREE.Vector3(1, 1, 1),
      };
      booksList.push(rec);
      loadCoverOntoRecord(rec);
    });

    // 4 flat/stacked clickable books casually arranged on the front of the wooden table!
    featuredPool.slice(4, 8).forEach((entry, i) => {
      const dims = { w: 0.065, h: 0.52, d: 0.42 };
      const { mesh, frontMat, isDone } = create3DBookMesh(entry.book, i + 1, entry.color, dims, true);
      // Lay book flat on table with +X front cover facing UP (+Y) and title right-side-up toward front (+Z)!
      const yaw = (seededRand(i + 41) - 0.5) * 0.34;
      const qFlat = makeFaceOutQuat(Math.PI / 2, yaw);

      // Add 1-2 decorative dummy base books underneath so it looks like a real bookstore stack!
      const stackCount = 1 + (i % 2);
      const lx = -0.92 + i * 0.62;
      const lz = 0.38 + (i % 2) * 0.07;
      for (let s = 0; s < stackCount; s++) {
        const under = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.44, 0.055, 0.52)),
          track(new THREE.MeshStandardMaterial({ color: entry.color, roughness: 0.65 }))
        );
        under.position.set(lx, 0.85 + s * 0.056, lz);
        under.rotation.y = yaw + (s - 0.5) * 0.1;
        under.castShadow = true;
        tableGroup.add(under);
      }

      const localPos = new THREE.Vector3(lx, 0.85 + stackCount * 0.056 + dims.w / 2, lz);
      const worldPos = localPos.clone().applyMatrix4(tableGroup.matrixWorld);
      const worldQuat = tableGroup.quaternion.clone().multiply(qFlat);

      mesh.position.copy(worldPos);
      mesh.quaternion.copy(worldQuat);
      const instId = `table-flat:${entry.book.id}`;
      mesh.userData = { kind: 'book', instanceId: instId, bookId: entry.book.id, shelfId: 'table' };
      bookRoot.add(mesh);
      clickableMeshes.push(mesh);

      const rec: BookRecord = {
        id: instId,
        book: entry.book,
        shelfId: 'table',
        mesh,
        homeWorldPos: worldPos,
        homeWorldQuat: worldQuat,
        hoverOffset: new THREE.Vector3(0, 0.14, 0),
        frontFaceDir: 'plusX',
        frontMaterial: frontMat,
        coverLoaded: false,
        bgColor: entry.color,
        isDone,
        baseScale: new THREE.Vector3(1, 1, 1),
      };
      booksList.push(rec);
      loadCoverOntoRecord(rec);
    });

    // ---------- 2. ROUND 3-TIER WOODEN PICTURE-BOOK CAROUSEL ("圆形阶梯绘本塔" — Photo 1!) ----------
    const carouselGroup = new THREE.Group();
    carouselGroup.position.set(2.25, 0, 0.75);
    scene.add(carouselGroup);

    const tierRadii = [1.05, 0.78, 0.5];
    const tierYs = [0.24, 0.76, 1.28];
    tierRadii.forEach((r, idx) => {
      const disc = new THREE.Mesh(track(new THREE.CylinderGeometry(r, r + 0.04, 0.12, 32)), birchMat);
      disc.position.y = tierYs[idx];
      disc.castShadow = true;
      disc.receiveShadow = true;
      disc.userData = { kind: 'shelf', shelfId: 'carousel' };
      carouselGroup.add(disc);
      clickableMeshes.push(disc);

      // Inner wooden core column
      const core = new THREE.Mesh(
        track(new THREE.CylinderGeometry(r * 0.62, r * 0.66, 0.5, 24)),
        honeyPineMat
      );
      core.position.y = tierYs[idx] + 0.28;
      carouselGroup.add(core);
    });

    carouselGroup.updateMatrixWorld(true);
    shelvesMap.set('carousel', {
      id: 'carousel',
      name: '圆形绘本塔',
      cameraPos: new THREE.Vector3(2.25, 2.2, 3.6),
      lookTarget: new THREE.Vector3(2.25, 1.0, 0.75),
    });

    // Place 6 clickable face-out books around the middle & top tiers of the round carousel!
    featuredPool.slice(8, 11).concat(featuredPool.slice(0, 3)).forEach((entry, i) => {
      const isTop = i >= 3;
      const ringIdx = isTop ? 1 : 0;
      const countOnRing = 3;
      const slot = i % countOnRing;
      // Face them generally toward the entrance/front arc so they're immediately visible!
      const ang = -0.95 + slot * 0.95 + (isTop ? 0.42 : 0);
      const r = isTop ? 0.66 : 0.88;
      const yBase = isTop ? tierYs[1] + 0.07 : tierYs[0] + 0.07;
      const dims = { w: 0.055, h: 0.48, d: 0.38 };
      const { mesh, frontMat, isDone } = create3DBookMesh(entry.book, i + 1, entry.color, dims, true);

      const lx = Math.sin(ang) * r;
      const lz = Math.cos(ang) * r;
      const localPos = new THREE.Vector3(lx, yBase + dims.h / 2, lz);
      // Point +X front cover outward along radial angle `ang` and tilt gently back against the tower
      const qOut = makeFaceOutQuat(0.24, ang);
      const worldPos = localPos.clone().applyMatrix4(carouselGroup.matrixWorld);
      const worldQuat = carouselGroup.quaternion.clone().multiply(qOut);

      mesh.position.copy(worldPos);
      mesh.quaternion.copy(worldQuat);
      const instId = `carousel-${ringIdx}-${slot}:${entry.book.id}`;
      mesh.userData = { kind: 'book', instanceId: instId, bookId: entry.book.id, shelfId: 'carousel' };
      bookRoot.add(mesh);
      clickableMeshes.push(mesh);

      const rec: BookRecord = {
        id: instId,
        book: entry.book,
        shelfId: 'carousel',
        mesh,
        homeWorldPos: worldPos,
        homeWorldQuat: worldQuat,
        hoverOffset: new THREE.Vector3(Math.sin(ang) * 0.12, 0.08, Math.cos(ang) * 0.12),
        frontFaceDir: 'plusX',
        frontMaterial: frontMat,
        coverLoaded: false,
        bgColor: entry.color,
        isDone,
        baseScale: new THREE.Vector3(1, 1, 1),
      };
      booksList.push(rec);
      loadCoverOntoRecord(rec);
    });

    // ---------- 3. 11 BRIGHT BIRCHWOOD CATEGORY BOOKCASES WRAPPING 3 WALLS ----------
    // U-shaped boutique bookstore layout:
    // Left Wall (3 bookcases facing +X), Back Wall (5 bookcases facing +Z), Right Wall (3 bookcases facing -X)
    const bookcaseW = 2.86;
    const bookcaseD = 0.56;
    const tierYsShelf = [0.42, 1.24, 2.06, 2.88]; // 4 spacious birch tiers

    const wallSlots: Array<{ pos: [number, number, number]; rotY: number }> = [
      // Left Wall (front -> back)
      { pos: [-8.35, 0, 1.85], rotY: Math.PI / 2 },
      { pos: [-8.35, 0, -1.25], rotY: Math.PI / 2 },
      { pos: [-8.35, 0, -4.35], rotY: Math.PI / 2 },
      // Back Wall (left -> right)
      { pos: [-6.0, 0, -6.55], rotY: 0 },
      { pos: [-3.0, 0, -6.55], rotY: 0 },
      { pos: [0.0, 0, -6.55], rotY: 0 },
      { pos: [3.0, 0, -6.55], rotY: 0 },
      { pos: [6.0, 0, -6.55], rotY: 0 },
      // Right Wall (back -> front)
      { pos: [8.35, 0, -4.35], rotY: -Math.PI / 2 },
      { pos: [8.35, 0, -1.25], rotY: -Math.PI / 2 },
      { pos: [8.35, 0, 1.85], rotY: -Math.PI / 2 },
    ];

    const backGeo = track(new THREE.BoxGeometry(bookcaseW - 0.1, 3.85, 0.06));
    const sideGeo = track(new THREE.BoxGeometry(0.12, 3.95, bookcaseD));
    const baseGeo = track(new THREE.BoxGeometry(bookcaseW + 0.06, 0.34, bookcaseD + 0.06));
    const topGeo = track(new THREE.BoxGeometry(bookcaseW + 0.14, 0.14, bookcaseD + 0.1));
    const plankGeo = track(new THREE.BoxGeometry(bookcaseW - 0.12, 0.07, bookcaseD - 0.04));
    const signGeo = track(new THREE.BoxGeometry(2.36, 0.52, 0.06));

    groups.forEach((group, sIdx) => {
      const slot = wallSlots[sIdx % wallSlots.length];
      const shelfGroup = new THREE.Group();
      shelfGroup.position.set(slot.pos[0], slot.pos[1], slot.pos[2]);
      shelfGroup.rotation.y = slot.rotY;
      scene.add(shelfGroup);

      // Birchwood bookcase carcass
      const backMesh = new THREE.Mesh(backGeo, backPanelMat);
      backMesh.position.set(0, 2.02, -bookcaseD / 2 + 0.03);
      backMesh.receiveShadow = true;
      backMesh.userData = { kind: 'shelf', shelfId: group.category.id };
      shelfGroup.add(backMesh);
      clickableMeshes.push(backMesh);

      const leftSide = new THREE.Mesh(sideGeo, birchMat);
      leftSide.position.set(-bookcaseW / 2 + 0.06, 2.02, 0);
      leftSide.castShadow = true;
      leftSide.receiveShadow = true;
      leftSide.userData = { kind: 'shelf', shelfId: group.category.id };
      shelfGroup.add(leftSide);
      clickableMeshes.push(leftSide);

      const rightSide = new THREE.Mesh(sideGeo, birchMat);
      rightSide.position.set(bookcaseW / 2 - 0.06, 2.02, 0);
      rightSide.castShadow = true;
      rightSide.receiveShadow = true;
      rightSide.userData = { kind: 'shelf', shelfId: group.category.id };
      shelfGroup.add(rightSide);
      clickableMeshes.push(rightSide);

      const baseMesh = new THREE.Mesh(baseGeo, honeyPineMat);
      baseMesh.position.set(0, 0.17, 0.02);
      baseMesh.castShadow = true;
      baseMesh.receiveShadow = true;
      shelfGroup.add(baseMesh);

      const topMesh = new THREE.Mesh(topGeo, honeyPineMat);
      topMesh.position.set(0, 3.98, 0.03);
      topMesh.castShadow = true;
      shelfGroup.add(topMesh);

      tierYsShelf.forEach((ty) => {
        const plank = new THREE.Mesh(plankGeo, birchMat);
        plank.position.set(0, ty, 0.01);
        plank.castShadow = true;
        plank.receiveShadow = true;
        plank.userData = { kind: 'shelf', shelfId: group.category.id };
        shelfGroup.add(plank);
        clickableMeshes.push(plank);
      });

      // Bright boutique category sign mounted on top of bookcase!
      const readInCat = group.items.filter((d) => completedSet.has(d.id)).length;
      const signTex = track(createBookshopSignTexture(group.category, group.items.length, readInCat));
      const signMat = track(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 }));
      const signMesh = new THREE.Mesh(signGeo, [
        birchMat,
        birchMat,
        birchMat,
        birchMat,
        signMat,
        birchMat,
      ]);
      signMesh.position.set(0, 4.32, 0.16);
      signMesh.userData = { kind: 'shelf', shelfId: group.category.id };
      shelfGroup.add(signMesh);
      clickableMeshes.push(signMesh);

      // Cute playful plushie/toy topper perched beside the sign on top of the bookcase (Photo 1!)
      const topper = buildPlayfulShelfTopper(group.category.id, group.category.color, track);
      topper.position.set(sIdx % 2 === 0 ? 1.15 : -1.15, 4.05, 0.02);
      topper.rotation.y = sIdx % 2 === 0 ? -0.35 : 0.35;
      shelfGroup.add(topper);

      // Compute ideal camera viewpoint right in front of this birch bookcase
      shelfGroup.updateMatrixWorld(true);
      const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(shelfGroup.quaternion);
      const shelfCenter = new THREE.Vector3(slot.pos[0], 2.15, slot.pos[2]);
      const camPos = shelfCenter.clone().addScaledVector(forward, 3.85);
      camPos.y = 2.18;

      shelvesMap.set(group.category.id, {
        id: group.category.id,
        name: group.category.name,
        cameraPos: camPos,
        lookTarget: shelfCenter,
      });

      // ---------- REAL BOOKSHOP SHELF ARRANGEMENT: VARIED-SIZE SPINES + FACE-OUT PICTURE BOOKS! ----------
      const palette = BOOKSHOP_PALETTES[group.category.id] ?? FALLBACK_PALETTE;
      const items = group.items;

      // Distribute across eye-level tiers first, mixing 1-2 FACE-OUT picture books per shelf (Photos 3 & 4!)
      const usableWidth = bookcaseW - 0.36; // ~2.50m per tier
      const tierCursors = [
        { x: -usableWidth / 2 + 0.08, tierIdx: 2 }, // eye-level upper-middle first
        { x: -usableWidth / 2 + 0.08, tierIdx: 1 }, // eye-level lower-middle
        { x: -usableWidth / 2 + 0.08, tierIdx: 3 }, // top tier
        { x: -usableWidth / 2 + 0.08, tierIdx: 0 }, // bottom tier
      ];
      let curTierSlot = 0;

      // Pick up to 2 books per category to display FACE-OUT (full-color cover facing the room!)
      const faceOutIndices = new Set<number>([0]);
      if (items.length >= 5) faceOutIndices.add(Math.min(4, items.length - 1));
      if (items.length >= 11) faceOutIndices.add(9);

      items.forEach((book, idx) => {
        const isFaceOut = faceOutIndices.has(idx);
        const r1 = seededRand(book.day * 7 + idx);
        const r2 = seededRand(book.day * 13 + idx * 3);
        const r3 = seededRand(book.day * 23 + idx * 5);

        // Authentic varied bookstore proportions (tall picture books, chunky hardcovers, cute square books!)
        const bookThickness = isFaceOut ? 0.055 : 0.14 + r1 * 0.11; // 14cm–25cm scaled visual thickness
        const bookHeight = isFaceOut ? 0.56 + r2 * 0.1 : 0.48 + r2 * 0.24; // noticeably tall & short!
        const bookDepth = isFaceOut ? 0.44 + r3 * 0.06 : 0.36 + r3 * 0.12; // varied depth!
        const neededSpan = isFaceOut ? bookDepth + 0.09 : bookThickness + 0.032;

        // Advance to next tier if current tier is full
        if (tierCursors[curTierSlot].x + neededSpan > usableWidth / 2 - 0.04) {
          curTierSlot = Math.min(curTierSlot + 1, tierCursors.length - 1);
        }

        const tc = tierCursors[curTierSlot];
        const tierY = tierYsShelf[tc.tierIdx];
        const bgColor = palette[idx % palette.length];
        const dims = { w: bookThickness, h: bookHeight, d: bookDepth };
        const { mesh, frontMat, isDone } = create3DBookMesh(book, idx + 1, bgColor, dims, isFaceOut);

        let localX: number;
        let localY: number;
        let localZ: number;
        let localQuat: THREE.Quaternion;

        if (isFaceOut) {
          // Propped FACE-OUT with front cover (+X) facing forward (+Z) and slightly leaning back!
          localX = tc.x + bookDepth / 2 + 0.02;
          localY = tierY + 0.036 + bookHeight / 2;
          localZ = 0.04;
          localQuat = makeFaceOutQuat(0.16, 0);
        } else {
          // Standing upright spine-out, with subtle natural bookstore tilt on occasional books!
          localX = tc.x + bookThickness / 2;
          localY = tierY + 0.036 + bookHeight / 2;
          localZ = 0.02 + (r3 - 0.5) * 0.06; // slightly recessed or proud for organic realism
          const subtleLean = idx === items.length - 1 ? 0.09 : (r1 - 0.5) * 0.04;
          localQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, subtleLean));
        }

        tc.x += neededSpan;

        const worldPos = new THREE.Vector3(localX, localY, localZ).applyMatrix4(shelfGroup.matrixWorld);
        const worldQuat = shelfGroup.quaternion.clone().multiply(localQuat);

        mesh.position.copy(worldPos);
        mesh.quaternion.copy(worldQuat);
        const instId = `shelf-${group.category.id}:${book.id}`;
        mesh.userData = {
          kind: 'book',
          instanceId: instId,
          bookId: book.id,
          shelfId: group.category.id,
        };
        bookRoot.add(mesh);
        clickableMeshes.push(mesh);

        const rec: BookRecord = {
          id: instId,
          book,
          shelfId: group.category.id,
          mesh,
          homeWorldPos: worldPos,
          homeWorldQuat: worldQuat,
          hoverOffset: new THREE.Vector3(0, 0.04, 0.16).applyQuaternion(shelfGroup.quaternion),
          frontFaceDir: 'plusX',
          frontMaterial: frontMat,
          coverLoaded: false,
          bgColor,
          isDone,
          baseScale: new THREE.Vector3(1, 1, 1),
        };
        booksList.push(rec);
        if (isFaceOut) {
          loadCoverOntoRecord(rec);
        }
      });

      // Add cozy decorative horizontal stacks & wooden bookends on lower tier so every shelf feels lively & lived-in
      if (tierCursors[3].x < -0.2) {
        const stackColors = [palette[0], palette[1], palette[2]];
        stackColors.forEach((col, k) => {
          const stackBook = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.48 - k * 0.03, 0.075, 0.36)),
            track(new THREE.MeshStandardMaterial({ color: col, roughness: 0.65 }))
          );
          stackBook.position.set(0.72, tierYsShelf[0] + 0.075 + k * 0.078, 0.04);
          stackBook.rotation.y = (k - 1) * 0.12;
          stackBook.castShadow = true;
          shelfGroup.add(stackBook);
        });
      }
    });

    shelvesMapRef.current = shelvesMap;
    booksListRef.current = booksList;

    // ---------- Pointer Raycasting (Clean Tap vs Orbit Drag) ----------
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let hoveredInstanceId: string | null = null;
    let downX = 0;
    let downY = 0;
    let downTime = 0;

    const getHit = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      return hits.length > 0 ? hits[0].object : null;
    };

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      downTime = performance.now();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (propsRef.current.pulledBookId) {
        hoveredInstanceId = null;
        setHoveredLabel(null);
        renderer.domElement.style.cursor = 'grab';
        return;
      }

      const hit = getHit(e.clientX, e.clientY);
      if (!hit) {
        hoveredInstanceId = null;
        setHoveredLabel(null);
        renderer.domElement.style.cursor = 'grab';
        return;
      }

      const data = hit.userData;
      const isCenterDisplay = data.shelfId === 'table' || data.shelfId === 'carousel';
      if (
        data.kind === 'book' &&
        (isCenterDisplay || propsRef.current.activeShelfId === data.shelfId)
      ) {
        hoveredInstanceId = data.instanceId;
        renderer.domElement.style.cursor = 'pointer';
        const rec = booksList.find((b) => b.id === data.instanceId);
        if (rec) {
          setHoveredLabel({
            text: rec.book.title,
            sub: isCenterDisplay ? '点击拿起这本推荐绘本' : '点击从书架抽出这本书',
            x: e.clientX,
            y: e.clientY,
          });
        }
      } else if (data.shelfId) {
        hoveredInstanceId = null;
        renderer.domElement.style.cursor = 'pointer';
        const sRec = shelvesMap.get(data.shelfId);
        if (sRec && propsRef.current.activeShelfId !== data.shelfId) {
          setHoveredLabel({
            text: `走近「${sRec.name}」`,
            sub: '点击走近挑选绘本',
            x: e.clientX,
            y: e.clientY,
          });
        } else {
          setHoveredLabel(null);
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      const elapsed = performance.now() - downTime;
      if (dist > 11 || elapsed > 420) return;
      if (propsRef.current.pulledBookId) return;

      const hit = getHit(e.clientX, e.clientY);
      if (!hit) return;

      const data = hit.userData;
      const isCenterDisplay = data.shelfId === 'table' || data.shelfId === 'carousel';

      if (data.kind === 'book') {
        const rec = booksList.find((b) => b.id === data.instanceId);
        if (!rec || rec.book.status !== 'ready') return;

        // Books on the center display table / round carousel can be picked up immediately from anywhere!
        // Books on wall bookcases: walk up to shelf first if in hall, or pull out if already at that shelf!
        if (isCenterDisplay || propsRef.current.activeShelfId === data.shelfId) {
          setHoveredLabel(null);
          pulledInstanceKeyRef.current = rec.id;
          loadCoverOntoRecord(rec);
          propsRef.current.onPullBook(rec.book);
        } else {
          setHoveredLabel(null);
          propsRef.current.onSelectShelf(data.shelfId);
        }
      } else if (data.kind === 'shelf' && data.shelfId) {
        if (propsRef.current.activeShelfId !== data.shelfId) {
          setHoveredLabel(null);
          propsRef.current.onSelectShelf(data.shelfId);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // ---------- 60 FPS Animation Loop ----------
    const clock = new THREE.Clock();
    const tmpPos = new THREE.Vector3();
    const tmpForward = new THREE.Vector3();
    const tmpRight = new THREE.Vector3();
    const tmpUp = new THREE.Vector3();
    const tmpLookMatrix = new THREE.Matrix4();
    const tmpQuat = new THREE.Quaternion();
    const frontFaceRot = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(0.05, -Math.PI / 2 + 0.2, 0.02)
    );
    const targetScalePulled = new THREE.Vector3(1.85, 1.85, 1.85);
    const targetScaleFlatPulled = new THREE.Vector3(2.05, 2.05, 2.05);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      // Gentle sway of hanging lantern
      lanternMesh.rotation.z = Math.sin(elapsed * 0.9) * 0.04;

      // Smooth 3D camera flight
      const trans = camTransitionRef.current;
      if (trans.active) {
        const alpha = 1 - Math.exp(-5.4 * dt);
        camera.position.lerp(trans.targetPos, alpha);
        controls.target.lerp(trans.targetLook, alpha);
        if (
          camera.position.distanceTo(trans.targetPos) < 0.035 &&
          controls.target.distanceTo(trans.targetLook) < 0.035
        ) {
          camera.position.copy(trans.targetPos);
          controls.target.copy(trans.targetLook);
          trans.active = false;
        }
      }

      controls.enabled = !propsRef.current.pulledBookId;
      controls.update();

      // Animate all 3D books (hover lift + pulled-out hero inspection!)
      const activeInstId = propsRef.current.pulledBookId ? pulledInstanceKeyRef.current : null;
      const isDesktopWide = (container.clientWidth || window.innerWidth) >= 768;

      for (let i = 0; i < booksList.length; i++) {
        const bRec = booksList[i];
        const mesh = bRec.mesh;

        if (bRec.id === activeInstId) {
          camera.getWorldDirection(tmpForward);
          tmpRight.crossVectors(tmpForward, camera.up).normalize();
          tmpUp.crossVectors(tmpRight, tmpForward).normalize();

          const dist = isDesktopWide ? 1.82 : 1.98;
          const xOffset = isDesktopWide ? -0.48 : 0;
          const yOffset = isDesktopWide ? -0.02 : 0.34;
          const floatBob = Math.sin(elapsed * 2.0) * 0.025;

          tmpPos
            .copy(camera.position)
            .addScaledVector(tmpForward, dist)
            .addScaledVector(tmpRight, xOffset)
            .addScaledVector(tmpUp, yOffset + floatBob);

          tmpLookMatrix.lookAt(camera.position, tmpPos, camera.up);
          tmpQuat.setFromRotationMatrix(tmpLookMatrix);
          const sway = new THREE.Quaternion().setFromEuler(
            new THREE.Euler(0, Math.sin(elapsed * 1.1) * 0.08, 0)
          );
          tmpQuat.multiply(frontFaceRot).multiply(sway);

          const pullAlpha = 1 - Math.exp(-7.5 * dt);
          mesh.position.lerp(tmpPos, pullAlpha);
          mesh.quaternion.slerp(tmpQuat, pullAlpha);
          const desiredScale = bRec.id.startsWith('table-') || bRec.id.startsWith('carousel-')
            ? targetScaleFlatPulled
            : targetScalePulled;
          mesh.scale.lerp(desiredScale, pullAlpha);
        } else {
          const isHovered = bRec.id === hoveredInstanceId && !activeInstId;
          tmpPos.copy(bRec.homeWorldPos);
          if (isHovered) {
            tmpPos.add(bRec.hoverOffset);
          }
          const restAlpha = 1 - Math.exp(-9 * dt);
          mesh.position.lerp(tmpPos, restAlpha);
          mesh.quaternion.slerp(bRec.homeWorldQuat, restAlpha);
          mesh.scale.lerp(bRec.baseScale, restAlpha);
        }
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', onControlStart);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [groups, completedSet]);

  return (
    <div
      ref={mountRef}
      className="relative h-full w-full select-none overflow-hidden"
      style={{ touchAction: 'none' }}
    >
      {hoveredLabel && !pulledBookId && (
        <div
          className="pointer-events-none fixed z-30 hidden sm:block max-w-xs -translate-x-1/2 -translate-y-full rounded-2xl bg-[#FFFDF8]/95 px-3.5 py-2 text-center shadow-xl backdrop-blur-md ring-1 ring-amber-400/50"
          style={{ left: hoveredLabel.x, top: Math.max(84, hoveredLabel.y - 16) }}
        >
          <div className="text-xs font-extrabold text-[#3B2512] leading-snug">
            {hoveredLabel.text}
          </div>
          {hoveredLabel.sub && (
            <div className="mt-0.5 text-[10px] font-semibold text-amber-700">
              {hoveredLabel.sub}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
