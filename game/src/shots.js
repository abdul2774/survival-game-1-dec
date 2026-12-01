// The screenshot scenes behind ?shot=cover|play|night|end. The play, night and end scenes run
// the real rules forward from a fresh world for a fixed time, steered by a simple autopilot
// (walk to the nearest resource and gather it, build a campfire when affordable, eat when
// hungry, fight wolves or flee from them), so each frame is what a real game looks like and the
// same seed always gives the same frame. The cover is a staged dusk state built from the same
// world: the player, a lit campfire and a shelter, a stocked pack, and a wolf at the treeline.
import { FIELD, ISLAND, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 14;
const NIGHT_SECONDS = 78;
const END_LIMIT_SECONDS = 600;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** The autopilot's move for one step. `fight` attacks wolves; otherwise it flees them. */
function autopilot(state, fight) {
  const p = state.player;
  const inv = state.inv;
  let wolf = null;
  for (const w of state.wolves) {
    if (w.active && (wolf === null || dist(p.x, p.y, w.x, w.y) < dist(p.x, p.y, wolf.x, wolf.y))) wolf = w;
  }
  const wolfD = wolf === null ? Infinity : dist(p.x, p.y, wolf.x, wolf.y);
  let fire = null;
  for (const s of state.structures) if (s.active && s.kind === 'fire') fire = s;

  // Eat before starving.
  if (state.hunger < 45 && inv.berries > 0) return { dx: 0, dy: 0, eatBerry: true };
  if (state.hunger < 30 && inv.meat > 0) return { dx: 0, dy: 0, eatMeat: true };

  // A close wolf: fight it, or run to the fire.
  if (wolf !== null && wolfD < 150) {
    if (fight) {
      if (wolfD < 60) {
        p.face = Math.atan2(wolf.y - p.y, wolf.x - p.x);
        return { dx: 0, dy: 0, attack: true };
      }
      return { dx: (wolf.x - p.x) / wolfD, dy: (wolf.y - p.y) / wolfD, attack: wolfD < 80 };
    }
    if (fire !== null) {
      const fd = dist(p.x, p.y, fire.x, fire.y);
      if (fd > 60) return { dx: (fire.x - p.x) / fd, dy: (fire.y - p.y) / fd };
      return { dx: (p.x - wolf.x) / wolfD, dy: (p.y - wolf.y) / wolfD };
    }
    return { dx: (p.x - wolf.x) / wolfD, dy: (p.y - wolf.y) / wolfD };
  }

  // Build a campfire as soon as it can be afforded.
  if (fire === null && inv.wood >= 5 && inv.stone >= 2) return { dx: 0, dy: 0, build: 'fire' };

  // At night, stay by the fire.
  if (state.timeOfDay >= 0.68 && fire !== null) {
    const fd = dist(p.x, p.y, fire.x, fire.y);
    if (fd > 90) return { dx: (fire.x - p.x) / fd, dy: (fire.y - p.y) / fd };
  }

  // Walk to the nearest resource and gather it.
  let best = null; let bestD = Infinity;
  for (const r of state.resources) {
    if (!r.active) continue;
    const d = dist(p.x, p.y, r.x, r.y);
    if (d < bestD) { bestD = d; best = r; }
  }
  if (best === null) return { dx: 0, dy: 0 };
  if (bestD < 40) return { dx: 0, dy: 0, gather: true };
  return { dx: (best.x - p.x) / bestD, dy: (best.y - p.y) / bestD };
}

function runFor(world, seconds, fight) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const input = autopilot(world.state, fight);
    if (world.step(STEP, input, false) & EVENT_OVER) break;
  }
}

function placeStructure(world, kind, x, y) {
  for (const s of world.state.structures) {
    if (!s.active) {
      s.active = true; s.kind = kind; s.x = x; s.y = y; s.lit = kind === 'fire';
      return;
    }
  }
}

function placeWolf(world, x, y, scale) {
  for (const w of world.state.wolves) {
    if (!w.active) {
      w.active = true; w.x = x; w.y = y; w.hp = 3; w.attackCd = 0; w.kx = 0; w.ky = 0;
      w.scale = scale || 1;
      return;
    }
  }
}

/** Move the first active resource of a kind (cover staging only — it stays a real object). */
function moveResource(world, kind, x, y) {
  for (const r of world.state.resources) {
    if (r.active && r.kind === kind) { r.x = x; r.y = y; return; }
  }
}

/** Move the nth active resource of a kind (cover staging only — it stays a real object). */
function moveNthResource(world, kind, n, x, y) {
  let seen = 0;
  for (const r of world.state.resources) {
    if (r.active && r.kind === kind) {
      if (seen === n) { r.x = x; r.y = y; return; }
      seen += 1;
    }
  }
}

/**
 * Set `world` to the named scene (cover, play, night or end; any other name is the title) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  const s = world.state;
  if (name === 'cover') {
    // Dusk on day 2, polished (v3): the camp trio fills the frame — the player with a
    // lit torch, a big campfire and a shelter with light in its doorway — and TWO wolves
    // close in, one big from the treeline at the glow's edge, one smaller from below,
    // both with health bars and glowing eyes. Extra trees, bushes and rocks ring the
    // camp so the island's middle is not empty green. The frame splits warm day (top)
    // and night (bottom); the pack holds gathered wood, stone, berries and meat. Every
    // element is a real game object.
    s.day = 2;
    s.timeOfDay = 0.66;
    s.elapsed = 12;
    s.health = 82;
    s.hunger = 64;
    s.inv.wood = 6; s.inv.stone = 4; s.inv.berries = 3; s.inv.meat = 1;
    s.gathered = 14; s.built = 2;
    s.cover = true;
    s.coverCam = { x: 690, y: 455, zoom: 1.6 };
    s.player.x = 640; s.player.y = 430;
    s.player.face = Math.atan2(390 - 430, 860 - 640);
    s.player.torch = true;
    placeStructure(world, 'fire', 716, 478);
    placeStructure(world, 'shelter', 540, 492);
    placeWolf(world, 860, 390, 1.6);
    placeWolf(world, 450, 620, 1.2);
    // Pull resources into the frame so the island's middle is not empty green.
    moveResource(world, 'tree', 470, 350);
    moveResource(world, 'bush', 520, 580);
    moveResource(world, 'rock', 880, 540);
    moveNthResource(world, 'tree', 1, 800, 300);
    moveNthResource(world, 'bush', 1, 640, 620);
    moveNthResource(world, 'rock', 1, 960, 460);
    // Keep the campfire clear: a tree growing on top of the flame hides it entirely.
    const clearSpots = [[420, 300], [360, 430], [980, 580], [1020, 300]];
    let spot = 0;
    for (const r of world.state.resources) {
      if (!r.active) continue;
      if (Math.hypot(r.x - 716, r.y - 478) < 120) {
        const s2 = clearSpots[spot % clearSpots.length];
        spot += 1;
        r.x = s2[0]; r.y = s2[1];
      }
    }
    s.wolfNear = true;
    s.messages[0].text = 'Day 2 dusk — fire lit, shelter built. Hold the light.';
    s.messages[0].ttl = 4;
    s.score = (s.day - 1) * 100 + s.gathered * 5 + s.kills * 25 + s.built * 15;
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'play') {
    runFor(world, PLAY_SECONDS, true);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'night') {
    runFor(world, NIGHT_SECONDS, true);
    // Make sure the night frame actually has a wolf in it.
    let anyWolf = false;
    for (const w of world.state.wolves) if (w.active) anyWolf = true;
    if (!anyWolf) {
      const p = world.state.player;
      placeWolf(world, p.x + 260, p.y - 120);
      world.state.wolfNear = true;
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    // A careless survivor: gathers and builds, but never fights and never seeks the fire.
    runFor(world, END_LIMIT_SECONDS, false);
    if (!world.state.over) {
      // Force the end through the rules themselves: starve, then step until health gives out.
      world.state.hunger = 0;
      for (let i = 0; i < 60 / STEP && !world.state.over; i += 1) {
        world.step(STEP, { dx: 0, dy: 0 }, false);
      }
    }
    if (!world.state.over) {
      world.state.over = true;
      world.state.overCause = 'starved on the island';
      world.state.health = 0;
    }
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  for (let i = 0; i < 5 / STEP; i += 1) world.step(STEP, { dx: 0, dy: 0 }, true);
  return { screen: SCREEN_TITLE, best: 0 };
}

export { FIELD, ISLAND };
