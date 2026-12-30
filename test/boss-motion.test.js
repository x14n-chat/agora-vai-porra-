import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { getBoss } from "../src/game/data/bosses.ts";
import { loadRiggedBoss } from "../src/game/three/bestiary.ts";
import { BossAI } from "../src/game/three/BossAI.ts";

for (const fps of [30, 60, 120])
  test("support foot and recovery at " + fps + " fps", async () => {
    for (const n of [1, 10]) {
      const rig = await loadRiggedBoss(getBoss(n));
      const boots = ["leftBoot", "rightBoot"].map((name) =>
        rig.root.getObjectByName(name),
      );
      const spine = rig.model.children[0].children[0];
      try {
        for (let i = 0; i < fps * 4; i++) {
          const t = i / fps;
          rig.root.position.x = Math.min(3, 2 * t);
          if (i === fps * 2) rig.playOneShot("attack2");
          rig.update(1 / fps, {
            moving: t < 1.5,
            speed: t < 1.5 ? 2 : 0,
            elapsed: t,
            flash: 0,
            bossPose: t < 1.5 ? "strafe" : "recover",
          });
          const support = Math.min(
            ...boots.map(
              (boot) => boot.localToWorld(new Vector3(0, -0.2, 0)).y,
            ),
          );
          assert.ok(
            support > -0.01 && support < 0.065,
            "foot height " + support + " at " + t,
          );
        }
        assert.ok(Math.abs(spine.rotation.y) < 0.15, "torso returned to guard");
      } finally {
        rig.dispose();
      }
    }
  });
test("jump has a windup, single landing and mass-dependent apex", () => {
  const hooks = new Proxy(
    { getElementHex: () => 0 },
    { get: (obj, key) => obj[key] ?? (() => {}) },
  );
  const peaks = [5, 8].map((n) => {
    const ai = new BossAI(),
      pos = new Vector3(),
      hero = new Vector3(0, 0, 6);
    ai.state = "leapSlam";
    ai.leapDuration = 1.2;
    ai.leapEnd.copy(hero);
    let peak = 0;
    for (let i = 0; i < 90; i++) {
      ai.update(1 / 60, getBoss(n), pos, hero, 1, 1, hooks);
      if (i < 10) assert.equal(pos.y, 0);
      peak = Math.max(peak, pos.y);
    }
    assert.equal(pos.y, 0);
    return peak;
  });
  assert.ok(peaks[0] > 1 && peaks[0] < peaks[1]);
});
