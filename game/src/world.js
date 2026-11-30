// The game's rules and state, with no drawing and no browser in it: the island, the survivor,
// gathering, building, the day/night cycle, hunger and health, and the wolves that hunt at
// night. step() advances one fixed step and returns what happened as bit flags, so the caller
// can react without the world knowing about screens or sound. Nothing here allocates after
// createWorld returns (pools are fixed up front).

import {
  COSTS, DAY_LENGTH, DUSK_START, FIELD, FIRE_HEAL_RATE, FIRE_RADIUS, FOOD,
  HUNGER_SECONDS, ISLAND, NIGHT_START, PLAYER, RESOURCE, STARVE_RATE,
  WOLF, WOLF_FIRE_KEEPOUT,
} from './config.js';

export const EVENT_GATHER = 1;
export const EVENT_BUILD = 2;
export const EVENT_EAT = 4;
export const EVENT_HIT = 8;
export const EVENT_WOLF_KILLED = 16;
export const EVENT_DAY = 32;
export const EVENT_NIGHT = 64;
export const EVENT_OVER = 128;
export const EVENT_SLEEP = 256;
export const EVENT_WOLF = 512;

const MAX_RESOURCES = 26;
const MAX_WOLVES = 3;
const MAX_STRUCTURES = 8;
const MAX_MESSAGES = 5;
const DECOR_COUNT = 90;
const STAR_COUNT = 110;

/** True when (x, y) is on the island's walkable grass, inside the sand rim. */
export function onIsland(x, y) {
  const dx = (x - ISLAND.cx) / (ISLAND.rx - ISLAND.margin);
  const dy = (y - ISLAND.cy) / (ISLAND.ry - ISLAND.margin);
  return dx * dx + dy * dy <= 1;
}

/** A point on the island's edge, for spawning a wolf at the treeline. */
function edgePoint(random) {
  const angle = random() * Math.PI * 2;
  return {
    x: ISLAND.cx + Math.cos(angle) * (ISLAND.rx - ISLAND.margin - 14),
    y: ISLAND.cy + Math.sin(angle) * (ISLAND.ry - ISLAND.margin - 14),
  };
}

function randomLandPoint(random) {
  for (let tries = 0; tries < 40; tries += 1) {
    const x = ISLAND.cx + (random() * 2 - 1) * (ISLAND.rx - 60);
    const y = ISLAND.cy + (random() * 2 - 1) * (ISLAND.ry - 60);
    if (onIsland(x, y)) return { x, y };
  }
  return { x: ISLAND.cx, y: ISLAND.cy };
}

export function createWorld(random) {
  const resources = [];
  for (let i = 0; i < MAX_RESOURCES; i += 1) resources.push({ active: false, kind: 'tree', x: 0, y: 0, amount: 0, max: 0 });
  const wolves = [];
  for (let i = 0; i < MAX_WOLVES; i += 1) wolves.push({ active: false, x: 0, y: 0, hp: 0, attackCd: 0, kx: 0, ky: 0 });
  const structures = [];
  for (let i = 0; i < MAX_STRUCTURES; i += 1) structures.push({ active: false, kind: 'fire', x: 0, y: 0, lit: false });
  const messages = [];
  for (let i = 0; i < MAX_MESSAGES; i += 1) messages.push({ text: '', ttl: 0 });
  const decor = [];
  for (let i = 0; i < DECOR_COUNT; i += 1) {
    const p = randomLandPoint(random);
    decor.push({ x: p.x, y: p.y, kind: i % 3, s: 0.6 + random() * 0.8 });
  }
  const stars = [];
  for (let i = 0; i < STAR_COUNT; i += 1) stars.push({ x: random() * FIELD.width, y: random() * FIELD.height, r: 0.6 + random() * 1.4, tw: random() * Math.PI * 2 });

  const player = { x: ISLAND.cx, y: ISLAND.cy + 40, face: -Math.PI / 2, kx: 0, ky: 0, hurt: 0 };
  const state = {
    player, resources, wolves, structures, messages, decor, stars,
    inv: { wood: 0, stone: 0, berries: 0, meat: 0 },
    health: 100, hunger: 100,
    day: 1, timeOfDay: 0.12, elapsed: 0,
    score: 0, gathered: 0, kills: 0, built: 0,
    gatherCd: 0, attackCd: 0, swing: 0,
    nightSpawned: false, over: false, overCause: '',
    nearest: null, nearestKind: '',
    wolfNear: false,
  };

  function say(text) {
    for (const m of messages) {
      if (m.ttl <= 0) { m.text = text; m.ttl = 4; return; }
    }
    messages[0].text = text; messages[0].ttl = 4;
  }

  function freeResource() {
    for (const r of resources) if (!r.active) return r;
    return null;
  }

  function spawnResource(kind) {
    const r = freeResource();
    if (r === null) return;
    const p = randomLandPoint(random);
    r.active = true; r.kind = kind; r.x = p.x; r.y = p.y;
    r.amount = RESOURCE[kind].amount; r.max = RESOURCE[kind].amount;
  }

  function scatterResources() {
    const kinds = ['tree', 'tree', 'tree', 'tree', 'tree', 'tree', 'tree', 'tree', 'rock', 'rock', 'rock', 'rock', 'bush', 'bush', 'bush', 'bush', 'bush', 'bush'];
    for (const kind of kinds) spawnResource(kind);
  }

  function freeStructure() {
    for (const s of structures) if (!s.active) return s;
    return null;
  }

  function freeWolf() {
    for (const w of wolves) if (!w.active) return w;
    return null;
  }

  function spawnWolf() {
    const w = freeWolf();
    if (w === null) return;
    const p = edgePoint(random);
    w.active = true; w.x = p.x; w.y = p.y; w.hp = WOLF.hp; w.attackCd = 0; w.kx = 0; w.ky = 0;
  }

  function dist(ax, ay, bx, by) {
    return Math.hypot(ax - bx, ay - by);
  }

  function nearestFire(x, y) {
    let best = Infinity;
    for (const s of structures) {
      if (!s.active || s.kind !== 'fire' || !s.lit) continue;
      best = Math.min(best, dist(x, y, s.x, s.y));
    }
    return best;
  }

  function reset() {
    player.x = ISLAND.cx; player.y = ISLAND.cy + 40; player.face = -Math.PI / 2;
    player.kx = 0; player.ky = 0; player.hurt = 0;
    for (const r of resources) r.active = false;
    for (const w of wolves) w.active = false;
    for (const s of structures) s.active = false;
    for (const m of messages) { m.text = ''; m.ttl = 0; }
    state.inv.wood = 0; state.inv.stone = 0; state.inv.berries = 0; state.inv.meat = 0;
    state.health = 100; state.hunger = 100;
    state.day = 1; state.timeOfDay = 0.12; state.elapsed = 0;
    state.score = 0; state.gathered = 0; state.kills = 0; state.built = 0;
    state.gatherCd = 0; state.attackCd = 0; state.swing = 0;
    state.nightSpawned = false; state.over = false; state.overCause = '';
    state.nearest = null; state.nearestKind = ''; state.wolfNear = false;
    scatterResources();
  }

  function phase() {
    if (state.timeOfDay >= NIGHT_START) return 'night';
    if (state.timeOfDay >= DUSK_START) return 'dusk';
    return 'day';
  }

  /** How dark the world is, 0 (full day) to 1 (deep night). */
  function darkness() {
    const t = state.timeOfDay;
    if (t < DUSK_START) return 0;
    if (t < NIGHT_START) return 0.55 * ((t - DUSK_START) / (NIGHT_START - DUSK_START));
    return 0.55;
  }

  function nearestResource() {
    let best = null; let bestD = PLAYER.gatherRange;
    for (const r of resources) {
      if (!r.active) continue;
      const d = dist(player.x, player.y, r.x, r.y);
      if (d < bestD) { bestD = d; best = r; }
    }
    return best;
  }

  function nearestShelter() {
    let best = null; let bestD = 70;
    for (const s of structures) {
      if (!s.active || s.kind !== 'shelter') continue;
      const d = dist(player.x, player.y, s.x, s.y);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  function tryGather() {
    if (state.gatherCd > 0) return 0;
    const r = nearestResource();
    if (r === null) return 0;
    state.gatherCd = PLAYER.gatherCooldown;
    r.amount -= 1;
    const yieldKind = RESOURCE[r.kind].yield;
    state.inv[yieldKind] += 1;
    state.gathered += 1;
    if (r.amount <= 0) r.active = false;
    const names = { tree: 'wood', rock: 'stone', bush: 'berries' };
    say(`+1 ${names[r.kind]}  (${state.inv[yieldKind]} in pack)`);
    return EVENT_GATHER;
  }

  function tryBuild(kind) {
    const cost = COSTS[kind];
    if (state.inv.wood < cost.wood || state.inv.stone < cost.stone) {
      say(kind === 'fire' ? `Campfire needs ${cost.wood} wood + ${cost.stone} stone` : `Shelter needs ${cost.wood} wood + ${cost.stone} stone`);
      return 0;
    }
    const s = freeStructure();
    if (s === null) return 0;
    const bx = player.x + Math.cos(player.face) * 44;
    const by = player.y + Math.sin(player.face) * 44;
    if (!onIsland(bx, by)) { say('No room to build here'); return 0; }
    for (const o of structures) {
      if (o.active && dist(bx, by, o.x, o.y) < 60) { say('Too close to another building'); return 0; }
    }
    state.inv.wood -= cost.wood; state.inv.stone -= cost.stone;
    s.active = true; s.kind = kind; s.x = bx; s.y = by; s.lit = kind === 'fire';
    state.built += 1;
    say(kind === 'fire' ? 'Campfire built! Warmth and light — wolves keep away.' : 'Shelter built! Press E beside it at night to sleep.');
    return EVENT_BUILD;
  }

  function tryEat(kind) {
    if (state.inv[kind] <= 0) { say(kind === 'berries' ? 'No berries — gather from bushes' : 'No meat — hunt a wolf at night'); return 0; }
    if (state.hunger >= 100 && kind === 'berries') { say('Already full'); return 0; }
    state.inv[kind] -= 1;
    state.hunger = Math.min(100, state.hunger + FOOD[kind]);
    say(kind === 'berries' ? `Ate berries (+${FOOD[kind]} hunger)` : `Ate cooked meat (+${FOOD[kind]} hunger)`);
    return EVENT_EAT;
  }

  function trySleep() {
    const shelter = nearestShelter();
    if (shelter === null) return 0;
    if (phase() !== 'night') { say('You can only sleep at night'); return 0; }
    state.timeOfDay = 0.02;
    state.day += 1;
    state.health = Math.min(100, state.health + 30);
    state.hunger = Math.max(0, state.hunger - 20);
    state.nightSpawned = false;
    for (const w of wolves) w.active = false;
    for (let i = 0; i < RESOURCE.tree.respawn; i += 1) spawnResource('tree');
    for (let i = 0; i < RESOURCE.rock.respawn; i += 1) spawnResource('rock');
    for (let i = 0; i < RESOURCE.bush.respawn; i += 1) spawnResource('bush');
    say(`Day ${state.day} — you wake rested. The island regrows.`);
    return EVENT_SLEEP | EVENT_DAY;
  }

  function tryAttack() {
    if (state.attackCd > 0) return 0;
    state.attackCd = PLAYER.attackCooldown;
    state.swing = PLAYER.swingTime;
    let hit = false;
    for (const w of wolves) {
      if (!w.active) continue;
      const d = dist(player.x, player.y, w.x, w.y);
      if (d > PLAYER.attackRange + WOLF.radius) continue;
      const ang = Math.atan2(w.y - player.y, w.x - player.x);
      let diff = Math.abs(ang - player.face);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > PLAYER.attackArc) continue;
      w.hp -= 1;
      const kb = 260;
      w.kx += Math.cos(ang) * kb; w.ky += Math.sin(ang) * kb;
      hit = true;
      if (w.hp <= 0) {
        w.active = false;
        state.kills += 1;
        state.inv.meat += 2;
        say('Wolf driven off! +2 meat — cook it by the fire, eat with F.');
        return EVENT_WOLF_KILLED;
      }
    }
    if (hit) say('Hit! The wolf reels back.');
    return 0;
  }

  function updateWolves(dt) {
    let events = 0;
    state.wolfNear = false;
    for (const w of wolves) {
      if (!w.active) continue;
      const d = dist(w.x, w.y, player.x, player.y);
      if (d < 320) state.wolfNear = true;
      if (w.attackCd > 0) w.attackCd -= dt;
      // A lit campfire holds wolves off: they circle outside its keep-out ring.
      const fireD = nearestFire(w.x, w.y);
      let tx = player.x; let ty = player.y;
      if (fireD < WOLF_FIRE_KEEPOUT) {
        let fx = 0; let fy = 0;
        for (const s of structures) {
          if (s.active && s.kind === 'fire' && s.lit) { fx = s.x; fy = s.y; break; }
        }
        const away = Math.atan2(w.y - fy, w.x - fx);
        tx = fx + Math.cos(away) * (WOLF_FIRE_KEEPOUT + 30);
        ty = fy + Math.sin(away) * (WOLF_FIRE_KEEPOUT + 30);
      }
      const dx = tx - w.x; const dy = ty - w.y;
      const len = Math.hypot(dx, dy) || 1;
      const speed = fireD < WOLF_FIRE_KEEPOUT ? WOLF.speed * 0.7 : WOLF.speed;
      w.x += (dx / len) * speed * dt + w.kx * dt;
      w.y += (dy / len) * speed * dt + w.ky * dt;
      w.kx *= Math.max(0, 1 - dt * 6); w.ky *= Math.max(0, 1 - dt * 6);
      if (!onIsland(w.x, w.y)) { const p = edgePoint(random); w.x = p.x; w.y = p.y; }
      const nd = dist(w.x, w.y, player.x, player.y);
      if (nd < WOLF.attackRange && w.attackCd <= 0 && player.hurt <= 0) {
        state.health -= WOLF.bite;
        player.hurt = 0.8;
        w.attackCd = WOLF.biteCooldown;
        const ang = Math.atan2(player.y - w.y, player.x - w.x);
        player.kx += Math.cos(ang) * 320; player.ky += Math.sin(ang) * 320;
        say('The wolf bites you! (-10 health)');
        events |= EVENT_HIT;
        if (state.health <= 0) {
          state.health = 0; state.over = true; state.overCause = 'mauled by a wolf in the dark';
          events |= EVENT_OVER;
        }
      }
    }
    return events;
  }

  /**
   * One fixed step. `input` is {dx, dy, gather, attack, eatBerry, eatMeat, build, sleep}
   * (build: 'fire' | 'shelter' | null). With `harmless` set (the title screen's backdrop)
   * the world idles: time passes, nothing hurts the player and nothing scores.
   */
  function step(dt, input, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.over) return 0;

    const before = state.timeOfDay;
    state.timeOfDay += dt / DAY_LENGTH;
    if (state.timeOfDay >= 1) {
      state.timeOfDay -= 1;
      state.day += 1;
      state.nightSpawned = false;
      for (let i = 0; i < RESOURCE.tree.respawn; i += 1) spawnResource('tree');
      for (let i = 0; i < RESOURCE.rock.respawn; i += 1) spawnResource('rock');
      for (let i = 0; i < RESOURCE.bush.respawn; i += 1) spawnResource('bush');
      if (!harmless) { say(`Day ${state.day} — the island regrows.`); events |= EVENT_DAY; }
    }
    if (!harmless && before < NIGHT_START && state.timeOfDay >= NIGHT_START && !state.nightSpawned) {
      state.nightSpawned = true;
      const count = Math.min(state.day, MAX_WOLVES);
      for (let i = 0; i < count; i += 1) spawnWolf();
      say(count === 1 ? 'Night falls. A wolf howls from the treeline…' : `Night falls. ${count} wolves hunt in the dark…`);
      events |= EVENT_NIGHT | EVENT_WOLF;
    }

    // Movement: held direction, plus knockback that decays.
    let mx = input.dx; let my = input.dy;
    const mLen = Math.hypot(mx, my);
    if (mLen > 0) { mx /= mLen; my /= mLen; player.face = Math.atan2(my, mx); }
    const nx = player.x + mx * PLAYER.speed * dt + player.kx * dt;
    const ny = player.y + my * PLAYER.speed * dt + player.ky * dt;
    player.kx *= Math.max(0, 1 - dt * 6); player.ky *= Math.max(0, 1 - dt * 6);
    if (onIsland(nx, ny)) { player.x = nx; player.y = ny; }
    else if (onIsland(nx, player.y)) player.x = nx;
    else if (onIsland(player.x, ny)) player.y = ny;
    if (player.hurt > 0) player.hurt -= dt;
    if (state.gatherCd > 0) state.gatherCd -= dt;
    if (state.attackCd > 0) state.attackCd -= dt;
    if (state.swing > 0) state.swing -= dt;

    // Hunger drains; starving drains health; a lit fire nearby slowly heals.
    if (!harmless) {
      state.hunger = Math.max(0, state.hunger - (100 / HUNGER_SECONDS) * dt);
      if (state.hunger <= 0) {
        state.health -= STARVE_RATE * dt;
        if (state.health <= 0) {
          state.health = 0; state.over = true; state.overCause = 'starved on the island';
          return EVENT_OVER;
        }
      } else if (nearestFire(player.x, player.y) < FIRE_RADIUS) {
        state.health = Math.min(100, state.health + FIRE_HEAL_RATE * dt);
      }
    }

    if (!harmless) {
      if (input.gather) events |= tryGather();
      if (input.build) events |= tryBuild(input.build);
      if (input.eatBerry) events |= tryEat('berries');
      if (input.eatMeat) events |= tryEat('meat');
      if (input.sleep) events |= trySleep();
      if (input.attack) events |= tryAttack();
      events |= updateWolves(dt);
    }

    // What is the player standing next to? (for the floating prompt)
    const r = nearestResource();
    if (r !== null) { state.nearest = r; state.nearestKind = 'gather'; }
    else if (nearestShelter() !== null && phase() === 'night') { state.nearest = nearestShelter(); state.nearestKind = 'sleep'; }
    else { state.nearest = null; state.nearestKind = ''; }

    for (const m of messages) if (m.ttl > 0) m.ttl -= dt;

    state.score = (state.day - 1) * 100 + state.gathered * 5 + state.kills * 25 + state.built * 15;
    return events;
  }

  reset();
  return { state, reset, step, phase, darkness, say };
}
