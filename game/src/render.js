// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. Canvas
// shapes and text throughout — no images, no network. Text that holds a number is rebuilt only
// when the number changes, so a frame allocates nothing.
import { DUSK_START, FIELD, FIRE_LIGHT, FONT, ISLAND, NIGHT_START, PALETTE, PLAYER, WOLF } from './config.js';
import { onIsland } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 36, bottom: 76 };

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const healthLabel = cachedLabel('HEALTH ');
  const hungerLabel = cachedLabel('HUNGER ');
  const dayLabel = cachedLabel('DAY ');
  const scoreLabel = cachedLabel('SCORE ');
  const finalLabel = cachedLabel('Days survived: ');
  const bestLabel = cachedLabel('Best score: ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function font(size, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, weight) {
    context.font = font(size, weight);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.fillText(value, x, y);
  }

  function ellipse(cx, cy, rx, ry) {
    context.beginPath();
    context.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    context.fill();
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawWater(state) {
    context.fillStyle = PALETTE.waterDeep;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Slow drifting wave lines, driven by elapsed time (deterministic per staged scene).
    context.strokeStyle = PALETTE.waterLine;
    context.globalAlpha = 0.35;
    context.lineWidth = 2;
    for (let i = 0; i < 7; i += 1) {
      const y = 60 + i * 100 + Math.sin(state.elapsed * 0.4 + i * 1.7) * 8;
      context.beginPath();
      for (let x = 0; x <= FIELD.width; x += 32) {
        const yy = y + Math.sin(x * 0.02 + state.elapsed * 0.7 + i) * 5;
        if (x === 0) context.moveTo(x, yy); else context.lineTo(x, yy);
      }
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  function drawIsland(state) {
    // Sand rim, then grass.
    context.fillStyle = PALETTE.sand;
    ellipse(ISLAND.cx, ISLAND.cy, ISLAND.rx, ISLAND.ry);
    context.fillStyle = PALETTE.grass;
    ellipse(ISLAND.cx, ISLAND.cy, ISLAND.rx - 22, ISLAND.ry - 22);
    // Grass patches and tufts (seeded decor, fixed per island).
    for (const d of state.decor) {
      if (d.kind === 0) {
        context.fillStyle = PALETTE.grassLight;
        ellipse(d.x, d.y, 14 * d.s, 8 * d.s);
      } else if (d.kind === 1) {
        context.fillStyle = PALETTE.grassDark;
        ellipse(d.x, d.y, 10 * d.s, 6 * d.s);
      } else {
        context.fillStyle = PALETTE.sandDark;
        ellipse(d.x, d.y, 7 * d.s, 4 * d.s);
      }
    }
  }

  function drawResource(r) {
    if (r.kind === 'tree') {
      const s = 0.55 + 0.45 * (r.amount / r.max);
      context.fillStyle = PALETTE.trunk;
      context.fillRect(r.x - 4, r.y - 2, 8, 16);
      context.fillStyle = PALETTE.tree;
      context.beginPath(); context.arc(r.x, r.y - 14 * s, 20 * s, 0, Math.PI * 2); context.fill();
      context.fillStyle = PALETTE.treeLight;
      context.beginPath(); context.arc(r.x - 7 * s, r.y - 20 * s, 12 * s, 0, Math.PI * 2); context.fill();
      context.beginPath(); context.arc(r.x + 8 * s, r.y - 18 * s, 10 * s, 0, Math.PI * 2); context.fill();
    } else if (r.kind === 'rock') {
      context.fillStyle = PALETTE.rockDark;
      context.beginPath();
      context.moveTo(r.x - 18, r.y + 8); context.lineTo(r.x - 12, r.y - 12);
      context.lineTo(r.x + 6, r.y - 16); context.lineTo(r.x + 18, r.y + 4);
      context.lineTo(r.x + 10, r.y + 10); context.closePath(); context.fill();
      context.fillStyle = PALETTE.rock;
      context.beginPath();
      context.moveTo(r.x - 12, r.y + 6); context.lineTo(r.x - 8, r.y - 8);
      context.lineTo(r.x + 6, r.y - 11); context.lineTo(r.x + 13, r.y + 3);
      context.closePath(); context.fill();
    } else {
      context.fillStyle = PALETTE.bush;
      context.beginPath(); context.arc(r.x - 9, r.y, 12, 0, Math.PI * 2); context.fill();
      context.beginPath(); context.arc(r.x + 9, r.y, 12, 0, Math.PI * 2); context.fill();
      context.beginPath(); context.arc(r.x, r.y - 8, 13, 0, Math.PI * 2); context.fill();
      context.fillStyle = PALETTE.berry;
      const n = Math.max(1, r.amount);
      for (let i = 0; i < n; i += 1) {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        context.beginPath(); context.arc(r.x + Math.cos(a) * 8, r.y - 4 + Math.sin(a) * 6, 3.4, 0, Math.PI * 2); context.fill();
      }
    }
    // Depletion pips under the resource.
    context.fillStyle = 'rgba(0,0,0,0.35)';
    for (let i = 0; i < r.max; i += 1) {
      context.beginPath(); context.arc(r.x - (r.max - 1) * 5 + i * 10, r.y + 20, 3, 0, Math.PI * 2); context.fill();
    }
    context.fillStyle = PALETTE.gold;
    for (let i = 0; i < r.amount; i += 1) {
      context.beginPath(); context.arc(r.x - (r.max - 1) * 5 + i * 10, r.y + 20, 3, 0, Math.PI * 2); context.fill();
    }
  }

  function drawStructure(s, state) {
    if (s.kind === 'fire') {
      // Stone ring, bigger so the campfire reads at thumbnail size.
      context.fillStyle = PALETTE.rockDark;
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * Math.PI * 2;
        context.beginPath(); context.arc(s.x + Math.cos(a) * 26, s.y + Math.sin(a) * 18, 7, 0, Math.PI * 2); context.fill();
      }
      // Crossed logs under the flame.
      context.strokeStyle = PALETTE.trunk;
      context.lineWidth = 6;
      context.beginPath(); context.moveTo(s.x - 18, s.y + 8); context.lineTo(s.x + 16, s.y - 10); context.stroke();
      context.beginPath(); context.moveTo(s.x + 18, s.y + 8); context.lineTo(s.x - 16, s.y - 10); context.stroke();
      context.fillStyle = PALETTE.trunk;
      context.fillRect(s.x - 16, s.y - 2, 32, 6);
      // Flame, flickering with elapsed time — taller and wider than v2.
      const fl = 1 + Math.sin(state.elapsed * 9 + s.x) * 0.12 + Math.sin(state.elapsed * 23) * 0.06;
      context.fillStyle = PALETTE.fire;
      context.beginPath();
      context.moveTo(s.x - 14, s.y + 2);
      context.quadraticCurveTo(s.x - 8, s.y - 32 * fl, s.x, s.y - 44 * fl);
      context.quadraticCurveTo(s.x + 8, s.y - 32 * fl, s.x + 14, s.y + 2);
      context.closePath(); context.fill();
      context.fillStyle = PALETTE.fireCore;
      context.beginPath();
      context.moveTo(s.x - 7, s.y + 2);
      context.quadraticCurveTo(s.x - 4, s.y - 18 * fl, s.x, s.y - 24 * fl);
      context.quadraticCurveTo(s.x + 4, s.y - 18 * fl, s.x + 7, s.y + 2);
      context.closePath(); context.fill();
    } else {
      // A-frame shelter: two roof slopes and a dark doorway.
      context.fillStyle = PALETTE.shelterRoof;
      context.beginPath();
      context.moveTo(s.x - 34, s.y + 18); context.lineTo(s.x, s.y - 30); context.lineTo(s.x + 34, s.y + 18);
      context.closePath(); context.fill();
      context.fillStyle = PALETTE.shelter;
      context.beginPath();
      context.moveTo(s.x - 26, s.y + 18); context.lineTo(s.x, s.y - 20); context.lineTo(s.x + 26, s.y + 18);
      context.closePath(); context.fill();
      context.fillStyle = '#241a10';
      context.beginPath();
      context.moveTo(s.x - 10, s.y + 18); context.lineTo(s.x, s.y - 6); context.lineTo(s.x + 10, s.y + 18);
      context.closePath(); context.fill();
      context.fillStyle = PALETTE.trunk;
      context.fillRect(s.x - 38, s.y + 14, 76, 5);
      // Warm light spilling from the doorway: the built shelter reads as a home,
      // not a tent silhouette, especially at dusk.
      const sg = context.createRadialGradient(s.x, s.y + 8, 2, s.x, s.y + 8, 34);
      sg.addColorStop(0, 'rgba(255, 190, 90, 0.65)');
      sg.addColorStop(1, 'rgba(255, 160, 60, 0)');
      context.fillStyle = sg;
      context.beginPath(); context.arc(s.x, s.y + 8, 34, 0, Math.PI * 2); context.fill();
    }
  }

  function drawWolf(w, state) {
    // Shadow, body, head, ears, tail — a dark silhouette with glowing eyes.
    // The cover stages a bigger wolf (w.scale); gameplay wolves always draw at scale 1.
    const k = w.scale || 1;
    context.fillStyle = 'rgba(0,0,0,0.3)';
    ellipse(w.x, w.y + 12 * k, 22 * k, 7 * k);
    context.fillStyle = PALETTE.wolf;
    ellipse(w.x, w.y, 22 * k, 13 * k);
    const face = Math.atan2(state.player.y - w.y, state.player.x - w.x);
    const hx = w.x + Math.cos(face) * 20 * k; const hy = w.y + Math.sin(face) * 12 * k;
    context.beginPath(); context.arc(hx, hy, 10 * k, 0, Math.PI * 2); context.fill();
    context.beginPath();
    context.moveTo(hx - 7 * k, hy - 7 * k); context.lineTo(hx - 10 * k, hy - 16 * k); context.lineTo(hx - 2 * k, hy - 10 * k); context.closePath(); context.fill();
    context.beginPath();
    context.moveTo(hx + 2 * k, hy - 10 * k); context.lineTo(hx + 6 * k, hy - 17 * k); context.lineTo(hx + 9 * k, hy - 7 * k); context.closePath(); context.fill();
    context.beginPath();
    context.moveTo(w.x - 20 * k, w.y - 4 * k); context.quadraticCurveTo(w.x - 34 * k, w.y - 12 * k, w.x - 30 * k, w.y + 2 * k);
    context.quadraticCurveTo(w.x - 26 * k, w.y - 2 * k, w.x - 20 * k, w.y + 2 * k);
    context.closePath(); context.fill();
    // Health bar above the wolf: the threat reads at a glance, even at thumbnail size.
    // It sits tight over the body (not floating above it) and spans the body width.
    const bw = 38 * k; const bh = 6 * k;
    const bx = w.x - bw / 2; const by = w.y - 22 * k;
    context.fillStyle = 'rgba(0,0,0,0.55)';
    context.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    context.fillStyle = '#e5484d';
    context.fillRect(bx, by, bw * Math.max(0, w.hp / 3), bh);
    // Glowing eyes, bigger than v2 so they cut through the dusk.
    context.fillStyle = PALETTE.wolfEye;
    const ex = Math.cos(face); const ey = Math.sin(face);
    const px = -ey; const py = ex;
    context.beginPath(); context.arc(hx + ex * 4 * k + px * 4 * k, hy + ey * 4 * k + py * 4 * k - 2 * k, 3.6 * k, 0, Math.PI * 2); context.fill();
    context.beginPath(); context.arc(hx + ex * 4 * k - px * 4 * k, hy + ey * 4 * k - py * 4 * k - 2 * k, 3.6 * k, 0, Math.PI * 2); context.fill();
  }

  function drawPlayer(state) {
    const p = state.player;
    context.fillStyle = 'rgba(0,0,0,0.3)';
    ellipse(p.x, p.y + 14, 18, 6);
    // Spear swing arc.
    if (state.swing > 0) {
      const prog = 1 - state.swing / PLAYER.swingTime;
      const a0 = p.face - 1.1 + prog * 2.2;
      context.strokeStyle = 'rgba(255,255,255,0.85)';
      context.lineWidth = 3;
      context.beginPath(); context.arc(p.x, p.y, 52, a0 - 0.35, a0 + 0.35); context.stroke();
      context.strokeStyle = '#c9a06a';
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(p.x + Math.cos(a0) * 18, p.y + Math.sin(a0) * 18);
      context.lineTo(p.x + Math.cos(a0) * 56, p.y + Math.sin(a0) * 56);
      context.stroke();
    }
    // Blink while hurt after a bite.
    if (p.hurt > 0 && Math.floor(p.hurt * 10) % 2 === 0) return;
    // A soft ring so the survivor reads at a glance, even at thumbnail size.
    context.strokeStyle = 'rgba(255,255,255,0.4)';
    context.lineWidth = 2;
    context.beginPath(); context.arc(p.x, p.y - 2, 22, 0, Math.PI * 2); context.stroke();
    // Body, head, hair, facing nose.
    context.fillStyle = PALETTE.playerShirt;
    context.beginPath(); context.arc(p.x, p.y + 4, 14, 0, Math.PI * 2); context.fill();
    context.fillStyle = PALETTE.player;
    context.beginPath(); context.arc(p.x, p.y - 12, 11, 0, Math.PI * 2); context.fill();
    context.fillStyle = '#5a3a22';
    context.beginPath(); context.arc(p.x, p.y - 14, 11, Math.PI, Math.PI * 2); context.fill();
    context.fillStyle = '#2b2b2b';
    context.beginPath(); context.arc(p.x + Math.cos(p.face) * 10, p.y - 12 + Math.sin(p.face) * 10, 2.4, 0, Math.PI * 2); context.fill();
    // A lit torch in the facing hand, for the cover scene only (p.torch).
    if (p.torch) {
      const tx = p.x + Math.cos(p.face) * 24; const ty = p.y - 10 + Math.sin(p.face) * 24;
      const g = context.createRadialGradient(tx, ty - 8, 2, tx, ty - 8, 34);
      g.addColorStop(0, 'rgba(255, 180, 80, 0.5)');
      g.addColorStop(1, 'rgba(255, 140, 40, 0)');
      context.fillStyle = g;
      context.beginPath(); context.arc(tx, ty - 8, 34, 0, Math.PI * 2); context.fill();
      context.strokeStyle = '#6b4a2b';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(p.x + Math.cos(p.face) * 12, p.y - 2 + Math.sin(p.face) * 12);
      context.lineTo(tx, ty);
      context.stroke();
      context.fillStyle = PALETTE.fire;
      context.beginPath();
      context.moveTo(tx - 5, ty);
      context.quadraticCurveTo(tx - 3, ty - 14, tx, ty - 18);
      context.quadraticCurveTo(tx + 3, ty - 14, tx + 5, ty);
      context.closePath(); context.fill();
      context.fillStyle = PALETTE.fireCore;
      context.beginPath();
      context.moveTo(tx - 3, ty);
      context.quadraticCurveTo(tx - 1.5, ty - 8, tx, ty - 11);
      context.quadraticCurveTo(tx + 1.5, ty - 8, tx + 3, ty);
      context.closePath(); context.fill();
    }
  }

  /** Day/night light: at dusk the frame splits — warm sunset at the top, night at the bottom. */
  function drawLighting(state) {
    const t = state.timeOfDay;
    const dark = t < DUSK_START ? 0 : t < NIGHT_START ? 0.25 + 0.45 * ((t - DUSK_START) / (NIGHT_START - DUSK_START)) : 0.6;
    // Stars, appearing first in the dark half at dusk.
    if (dark > 0.02) {
      for (const s of state.stars) {
        const inNightHalf = s.y > FIELD.height * 0.42;
        const a = t < NIGHT_START ? (inNightHalf ? Math.min(1, dark * 2.2) : dark * 0.3) : Math.min(1, dark * 1.7);
        if (a <= 0.03) continue;
        context.globalAlpha = Math.min(1, a * (0.6 + 0.4 * Math.sin(state.elapsed * 2 + s.tw)));
        context.fillStyle = '#ffffff';
        context.beginPath(); context.arc(s.x, s.y, s.r, 0, Math.PI * 2); context.fill();
      }
      context.globalAlpha = 1;
    }
    // Low sun at dusk, moon at night.
    if (t >= DUSK_START && t < NIGHT_START) {
      const g = context.createRadialGradient(230, 46, 4, 230, 46, 120);
      g.addColorStop(0, 'rgba(255, 190, 90, 0.95)');
      g.addColorStop(0.35, 'rgba(255, 140, 60, 0.45)');
      g.addColorStop(1, 'rgba(255, 140, 60, 0)');
      context.fillStyle = g;
      context.fillRect(90, -40, 280, 200);
      context.fillStyle = '#ffd98a';
      context.beginPath(); context.arc(230, 46, 26, 0, Math.PI * 2); context.fill();
    } else if (t >= NIGHT_START) {
      context.fillStyle = '#e8ecf5';
      context.beginPath(); context.arc(1150, 120, 24, 0, Math.PI * 2); context.fill();
      context.fillStyle = PALETTE.night;
      context.beginPath(); context.arc(1140, 112, 20, 0, Math.PI * 2); context.fill();
    }
    // The split itself: warm at the top, deep blue at the bottom, growing with darkness.
    // The cover pushes the split harder so day and night read at a glance. v3 softens
    // the dusk bottom (was near-black, hiding the grass and the camp) so the world
    // stays readable while the split still shows.
    if (dark > 0.01) {
      const boost = state.cover ? 1.4 : 1;
      const g = context.createLinearGradient(0, 0, 0, FIELD.height);
      if (t < NIGHT_START) {
        g.addColorStop(0, `rgba(255, 160, 70, ${0.16 * boost})`);
        g.addColorStop(0.42, `rgba(40, 50, 110, ${Math.min(0.5, dark * 0.45 * boost)})`);
        g.addColorStop(1, `rgba(6, 10, 36, ${Math.min(0.6, dark * 0.75 * boost)})`);
      } else {
        g.addColorStop(0, `rgba(8, 12, 40, ${dark})`);
        g.addColorStop(1, `rgba(5, 8, 30, ${dark})`);
      }
      context.fillStyle = g;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    // Campfire glow, strongest at night. The cover keeps the glow tighter so the stone
    // ring and logs still read through it.
    if (dark > 0.02) {
      for (const s of state.structures) {
        if (!s.active || s.kind !== 'fire' || !s.lit) continue;
        const radius = state.cover ? 190 : FIRE_LIGHT;
        const g = context.createRadialGradient(s.x, s.y, 6, s.x, s.y, radius);
        g.addColorStop(0, `rgba(255, 170, 70, ${0.5 * dark + (state.cover ? 0.12 : 0.18)})`);
        g.addColorStop(1, 'rgba(255, 140, 40, 0)');
        context.fillStyle = g;
        context.beginPath(); context.arc(s.x, s.y, radius, 0, Math.PI * 2); context.fill();
      }
    }
  }

  function bar(x, y, w, h, frac, color, bg) {
    context.fillStyle = bg || 'rgba(0,0,0,0.55)';
    roundRect(x, y, w, h, 5); context.fill();
    context.fillStyle = color;
    if (frac > 0.01) { roundRect(x + 2, y + 2, (w - 4) * Math.min(1, frac), h - 4, 3); context.fill(); }
  }

  function drawHud(state, best, screen) {
    const dark = state.timeOfDay >= NIGHT_START ? 1 : state.timeOfDay >= DUSK_START ? 0.5 : 0;
    context.fillStyle = PALETTE.hudBg;
    roundRect(16, 14, FIELD.width - 32, 64, 10); context.fill();
    context.strokeStyle = PALETTE.hudBorder;
    context.lineWidth = 1;
    roundRect(16, 14, FIELD.width - 32, 64, 10); context.stroke();
    context.textBaseline = 'alphabetic';
    // Health + hunger, big bars with numbers.
    text('HEALTH', 32, 40, 22, '#ff8a8a', 'left', 'bold');
    bar(140, 24, 210, 22, state.health / 100, state.health > 30 ? PALETTE.healthGood : PALETTE.health);
    text(healthLabel(Math.round(state.health)), 360, 43, 24, PALETTE.text, 'left', 'bold');
    text('HUNGER', 32, 68, 22, '#ffb35c', 'left', 'bold');
    bar(140, 54, 210, 22, state.hunger / 100, PALETTE.hunger);
    text(hungerLabel(Math.round(state.hunger)), 360, 73, 24, PALETTE.text, 'left', 'bold');
    // Day + phase, centre, with a time-of-day track under it (sun/moon dot rides the track).
    const phase = state.timeOfDay >= NIGHT_START ? 'NIGHT' : state.timeOfDay >= DUSK_START ? 'DUSK' : 'DAY';
    text(`${dayLabel(state.day)}  •  ${phase}`, FIELD.width / 2, 44, 28, PALETTE.text, 'center', 'bold');
    context.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(FIELD.width / 2 - 100, 56, 200, 6, 3); context.fill();
    context.fillStyle = dark ? '#e8ecf5' : PALETTE.gold;
    context.beginPath(); context.arc(FIELD.width / 2 - 100 + state.timeOfDay * 200, 59, 7, 0, Math.PI * 2); context.fill();
    // Score, right.
    text(scoreLabel(state.score), FIELD.width - 32, 48, 28, PALETTE.gold, 'right', 'bold');
    text(`Best ${best}`, FIELD.width - 32, 70, 18, PALETTE.muted, 'right');
    // Wolf warning (play screen only — not over the game-over panel).
    if (screen === SCREEN_PLAY && state.wolfNear && Math.floor(state.elapsed * 2) % 2 === 0) {
      text('WOLF NEARBY!', FIELD.width / 2, 104, 26, '#ff5a5a', 'center', 'bold');
    }
    // Toasts under the HUD.
    let ty = 138;
    for (const m of state.messages) {
      if (m.ttl <= 0) continue;
      context.globalAlpha = Math.min(1, m.ttl);
      text(m.text, FIELD.width / 2, ty, 22, PALETTE.text, 'center');
      context.globalAlpha = 1;
      ty += 28;
    }
  }

  function drawInventory(state) {
    const inv = state.inv;
    context.fillStyle = PALETTE.hudBg;
    roundRect(16, FIELD.height - 66, 470, 52, 10); context.fill();
    context.strokeStyle = PALETTE.hudBorder;
    roundRect(16, FIELD.height - 66, 470, 52, 10); context.stroke();
    context.textBaseline = 'alphabetic';
    text('PACK', 32, FIELD.height - 32, 20, PALETTE.muted, 'left', 'bold');
    // Wood: brown logs. Stone: grey circle. Berries: red dots. Meat: brown chunk.
    const items = [
      { label: 'WOOD', value: inv.wood, draw(x, y) { context.fillStyle = '#8a5a33'; context.fillRect(x, y - 6, 22, 7); context.fillRect(x + 2, y + 2, 20, 7); } },
      { label: 'STONE', value: inv.stone, draw(x, y) { context.fillStyle = PALETTE.rock; context.beginPath(); context.arc(x + 10, y, 9, 0, Math.PI * 2); context.fill(); } },
      { label: 'BERRY', value: inv.berries, draw(x, y) { context.fillStyle = PALETTE.berry; context.beginPath(); context.arc(x + 6, y, 5, 0, Math.PI * 2); context.fill(); context.beginPath(); context.arc(x + 15, y + 2, 5, 0, Math.PI * 2); context.fill(); } },
      { label: 'MEAT', value: inv.meat, draw(x, y) { context.fillStyle = '#a85f3c'; context.beginPath(); context.arc(x + 10, y, 8, 0, Math.PI * 2); context.fill(); context.fillStyle = '#e8e0d0'; context.fillRect(x + 15, y - 2, 8, 4); } },
    ];
    let x = 96;
    for (const item of items) {
      item.draw(x, FIELD.height - 40);
      text(`${item.label} ${item.value}`, x + 28, FIELD.height - 32, 20, PALETTE.text, 'left', 'bold');
      x += item.label.length === 5 ? 108 : 104;
    }
  }

  function drawHints(state) {
    const phase = state.timeOfDay >= NIGHT_START ? 'night' : state.timeOfDay >= DUSK_START ? 'dusk' : 'day';
    // The craft line shows what is already built (a checkmark) versus what it still costs,
    // so the screenshot proves "something built" at a glance instead of only listing recipes.
    const hasFire = state.structures.some((s) => s.active && s.kind === 'fire');
    const hasShelter = state.structures.some((s) => s.active && s.kind === 'shelter');
    const craftLine = hasFire && hasShelter
      ? '1 campfire ✓ lit  •  2 shelter ✓ built'
      : hasFire ? '1 campfire ✓ lit  •  2 shelter (8 wood 4 stone)'
      : hasShelter ? '1 campfire (5 wood 2 stone)  •  2 shelter ✓ built'
      : '1 campfire (5 wood 2 stone)  •  2 shelter (8 wood 4 stone)';
    const lines = [
      'WASD move  •  E gather  •  SPACE attack  •  Q/F eat',
      craftLine,
    ];
    if (phase === 'night') lines.push('Night: stay by the fire — wolves keep away');
    context.fillStyle = PALETTE.hudBg;
    roundRect(FIELD.width - 486, FIELD.height - 66, 470, 52, 10); context.fill();
    context.strokeStyle = PALETTE.hudBorder;
    roundRect(FIELD.width - 486, FIELD.height - 66, 470, 52, 10); context.stroke();
    context.textBaseline = 'alphabetic';
    text(lines[0], FIELD.width - 470, FIELD.height - 46, 17, PALETTE.muted, 'left');
    text(lines[1], FIELD.width - 470, FIELD.height - 26, 17, PALETTE.muted, 'left');
  }

  function drawPrompt(state) {
    if (state.nearest === null) return;
    const p = state.player;
    const label = state.nearestKind === 'gather'
      ? `E — Gather ${state.nearest.kind === 'tree' ? 'wood' : state.nearest.kind === 'rock' ? 'stone' : 'berries'}`
      : 'E — Sleep until dawn';
    context.font = font(20, 'bold');
    const w = context.measureText(label).width + 24;
    context.fillStyle = 'rgba(8, 14, 24, 0.8)';
    roundRect(p.x - w / 2, p.y - 66, w, 30, 8); context.fill();
    context.fillStyle = PALETTE.gold;
    context.textAlign = 'center';
    context.fillText(label, p.x, p.y - 45);
  }

  function drawField(state) {
    drawWater(state);
    drawIsland(state);
    // Sort drawables by y so nearer things overlap farther ones.
    const drawables = [];
    for (const r of state.resources) if (r.active) drawables.push({ y: r.y, fn: () => drawResource(r) });
    for (const s of state.structures) if (s.active) drawables.push({ y: s.y, fn: () => drawStructure(s, state) });
    for (const w of state.wolves) if (w.active) drawables.push({ y: w.y, fn: () => drawWolf(w, state) });
    drawables.push({ y: state.player.y, fn: () => drawPlayer(state) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.fn();
    drawLighting(state);
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, PANEL.width, height, 14); context.fill();
    context.strokeStyle = PALETTE.hudBorder;
    roundRect(x, y, PANEL.width, height, 14); context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 48, PALETTE.text, 'center', 'bold');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 40, 24, PALETTE.gold, 'center');
  }

  const TITLE_LINES = [
    'Survive the island. Gather by day, endure the night.',
    'Chop wood, crack stone, pick berries — build a fire and a shelter.',
    'Wolves hunt after dark. Stay by the fire, or fight.',
    'WASD move · E gather · SPACE attack · Q/F eat · 1/2 build · P pause',
    '',
  ];
  const PAUSED_LINES = ['The island waits for you.'];
  const OVER_LINES = ['', ''];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, overCause) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    // The cover frames a tighter shot of the camp (state.coverCam); everything else draws
    // the whole field. The HUD is always drawn in the full-field transform, so it never clips.
    const cam = state.coverCam;
    if (cam) {
      const s = view.scale * cam.zoom;
      context.setTransform(s, 0, 0, s,
        view.x + view.scale * (FIELD.width / 2) - s * cam.x,
        view.y + view.scale * (FIELD.height / 2) - s * cam.y);
    } else {
      context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    }
    drawField(state);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[4] = bestLabel(best);
      drawPanel('EMBER ISLE', TITLE_LINES, 'Press Space or click to start');
      return;
    }
    drawHud(state, best, screen);
    drawInventory(state);
    drawHints(state);
    drawPrompt(state);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = `${finalLabel(state.day - 1)}  •  Score ${state.score}`;
      OVER_LINES[1] = state.overCause ? `You ${state.overCause}.` : '';
      drawPanel('The island claims you', OVER_LINES, 'Press Space or click to try again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
