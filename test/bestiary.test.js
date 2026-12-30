// Run with Node 24+ using node --test test/bestiary.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { getAllBosses } from '../src/game/data/bosses.ts';
import { loadRiggedBoss } from '../src/game/three/bestiary.ts';

test('100 named encounters keep finite bounds across poses and phases', async () => {
  const bosses = getAllBosses();
  assert.equal(bosses.length, 100);
  assert.equal(new Set(bosses.map(b => b.name)).size, 100);
  for (const boss of bosses) {
    const rig = await loadRiggedBoss(boss);
    try {
      assert.ok(boss.name && boss.skills[0].name);
      for (let phase = 1; phase <= boss.phases; phase++) {
        rig.root.userData.phase = phase;
        for (const action of ['attack0','dash','leapLand','spin','cast','hurt']) {
          rig.playOneShot(action);
          for (let i = 0; i < 4; i++) {
            rig.update(.15, {moving:true, speed:4, flash:0, elapsed:i*.15, bossPose:action === 'cast' ? 'cast' : 'neutral'});
            const box = new Box3().setFromObject(rig.root);
            assert.ok(!box.isEmpty() && [...box.min, ...box.max].every(Number.isFinite), boss.name);
          }
        }
      }
    } finally {
      rig.dispose();
    }
  }
});
