import test from "node:test";
import assert from "node:assert/strict";
import { Raycaster, Vector3 } from "three";
import { getBoss } from "../src/game/data/bosses.ts";
import { loadRiggedBoss } from "../src/game/three/bestiary.ts";

// Trace both edges and the centre of the curved blade against actual body triangles.
function probe(rig, length) {
  const sword = rig.root.getObjectByName("guard-sword");
  const body = [];
  rig.model.traverseVisible((o) => {
    if (o.isMesh && o.parent !== sword) body.push(o);
  });
  const ray = new Raycaster(),
    start = new Vector3(),
    end = new Vector3(),
    v = new Vector3();
  return () => {
    rig.root.updateMatrixWorld(true);
    for (const edge of [-0.06, 0, 0.092]) {
      for (let k = 0; k <= 9; k++) {
        const f = k / 9;
        end
          .set(0.31 * f ** 3 + edge * (1 - 0.035 * k), 0.31 + length * f, 0)
          .applyMatrix4(sword.matrixWorld);
        if (k) {
          v.subVectors(end, start);
          ray.far = v.length();
          ray.set(start, v.normalize());
          if (ray.intersectObjects(body, false).length) return true;
        }
        start.copy(end);
      }
    }
    return false;
  };
}
for (const fps of [30, 60, 120])
  test("guard blade clears body at " + fps + " fps", async () => {
    const failures = {};
    for (const n of Array.from({ length: 10 }, (_, i) => [
      10 * i + 1,
      10 * i + 10,
    ]).flat()) {
      const rig = await loadRiggedBoss(getBoss(n)),
        check = probe(rig, n % 10 === 1 ? 2.18 : 2.53);
      try {
        for (const phase of [1, 2, 3]) {
          rig.root.userData.phase = phase;
          const mult = phase === 3 ? 1.18 : 1;
          for (const [action, duration, pose] of [
            ["idle", 0.4, "strafe"],
            ["attack0", 0.78 / mult, "chase"],
            ["attack1", 0.72 / mult, "chase"],
            ["attack2", 1.05 / mult, "chase"],
            ["idle", 0.65, "recover"],
            ["cast", 0.5, "windup"],
            ["dash", 0.48, "dash"],
            ["spin", 0.65, "spin"],
            ["leapAir", 0.45, "leapAir"],
            ["leapLand", 0.4, "leapLand"],
            ["hurt", 0.35, "recover"],
          ]) {
            if (action !== "idle") rig.playOneShot(action);
            for (let i = 0; i < Math.round(duration * fps); i++) {
              const moving = pose === "strafe" || pose === "chase";
              if (moving) rig.root.position.z += 2.4 / fps;
              rig.update(1 / fps, {
                moving,
                speed: 2.4,
                elapsed: i / fps,
                flash: 0,
                bossPose: pose,
              });
              if (check()) {
                const key = [n, phase, action].join("/");
                failures[key] = (failures[key] || 0) + 1;
              }
            }
          }
        }
      } finally {
        rig.dispose();
      }
    }
    assert.deepEqual(failures, {});
  });
