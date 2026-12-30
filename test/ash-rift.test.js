import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { getBoss } from "../src/game/data/bosses.ts";
import { BossAI } from "../src/game/three/BossAI.ts";
function setup(n = 1) {
  const ai = new BossAI(),
    hero = new Vector3(0, 0, 6),
    boss = new Vector3(),
    zones = [],
    casts = [],
    slashes = [];
  const hooks = {
    spawnTelegraph: (...a) => zones.push(a),
    setCasting: (v) => casts.push(v),
    spawnSlash: (...a) => slashes.push(a),
    getElementHex: () => 0xff8800,
    playAnim() {},
    showBanner() {},
    spawnBurst() {},
    addShake() {},
  };
  const tick = (phase = 2) =>
    ai.update(1 / 60, getBoss(n), boss, hero, phase, 1, hooks);
  return { ai, boss, hero, zones, casts, slashes, tick };
}
test("Fenda locks the lane, leaves room to dodge and gives a recovery window", () => {
  const { hero, zones, tick, casts, slashes } = setup();
  assert.equal(tick().pose, "cast");
  assert.equal(casts[0].name, "Fenda das Cinzas");
  assert.equal(zones.length, 3);
  const exposed = () =>
    zones.some(([x, z, r]) => Math.hypot(hero.x - x, hero.z - z) <= r + 0.35);
  assert.ok(exposed());
  hero.x += 2.5;
  for (let i = 0; i < 113; i++) tick();
  assert.ok(!exposed());
  assert.equal(slashes.length, 1);
  assert.ok(
    zones.every(
      ([, , , delay, damage, e]) => delay > 1.3 && damage > 0 && e === "fogo",
    ),
  );
  for (let i = 0; i < 75; i++) assert.equal(tick().pose, "recover");
  assert.equal(casts.filter(Boolean).length, 1);
});
test("Interrupt cancels release and reset restores the phase trigger", () => {
  const { ai, boss, tick, slashes, casts } = setup();
  tick();
  ai.interrupt(boss);
  for (let i = 0; i < 84; i++) tick();
  assert.equal(slashes.length, 0);
  assert.equal(casts.length, 1);
  ai.reset();
  tick();
  assert.equal(casts.length, 2);
});
test("No rift in phase one or for other guards", () => {
  assert.equal(setup().tick(1).pose, "strafe");
  assert.equal(setup(11).tick().pose, "strafe");
});
