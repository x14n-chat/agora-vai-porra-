import * as THREE from 'three';
import type { BossDef, ElementId, StatusEffectId } from '../types';
import type { BossPose, OneShotKind } from './realModels';

export type BossActionKind =
  | 'idle'
  | 'strafe'
  | 'chase'
  | 'evade'
  | 'combo3'
  | 'dashStrike'
  | 'leapSlam'
  | 'spinWhirl'
  | 'ashRift'
  | 'novaBarrage'
  | 'recover';

export interface BossAIHooks {
  playAnim: (kind: OneShotKind, timeScale: number) => void;
  spawnTelegraph: (
    x: number,
    z: number,
    radius: number,
    duration: number,
    damage: number,
    element: ElementId,
    status?: { id: StatusEffectId; chance: number; duration: number; power: number },
  ) => void;
  spawnSlash: (pos: THREE.Vector3, yaw: number, colorHex: number, scale: number) => void;
  spawnBurst: (pos: THREE.Vector3, colorHex: number, count: number, speed: number) => void;
  addShake: (amount: number) => void;
  showBanner: (title: string, sub?: string, dur?: number) => void;
  setCasting: (
    info: {
      skillIdx: number;
      name: string;
      remaining: number;
      duration: number;
      element: ElementId;
    } | null,
  ) => void;
  getElementHex: (el: ElementId) => number;
}

/**
 * Souls-like Boss AI State Machine:
 * Fluid neutral footwork (strafe/chase/backstep), multi-hit combo chains,
 * high-speed gap-closing dash strikes, aerial leap slams, spinning flurries,
 * and staggered elemental barrages — all with clear readable telegraphs & punish windows.
 */
export class BossAI {
  private state: BossActionKind = 'strafe';
  private timer = 1.1;
  private step = 0;
  private stepTimer = 0;
  private strafeDir = 1;
  private lastAttack: BossActionKind = 'idle';

  private dashDir = new THREE.Vector3(0, 0, 1);
  private leapStart = new THREE.Vector3();
  private leapEnd = new THREE.Vector3();
  private leapDuration = 0.78;
  private leapElapsed = 0;
  private leapAirTriggered = false;
  private landSquashTimer = 0;
  private spinAngle = 0;
  private riftSpent=false;
  private riftYaw=0;

  reset(): void {
    this.riftSpent=false;
    this.state = 'strafe';
    this.timer = 1.8;
    this.step = 0;
    this.stepTimer = 0;
    this.strafeDir = Math.random() < 0.5 ? -1 : 1;
    this.lastAttack = 'idle';
    this.leapElapsed = 0;
    this.leapAirTriggered = false;
    this.landSquashTimer = 0;
  }

  interrupt(bossPos: THREE.Vector3): void {
    bossPos.y = 0;
    this.state = 'recover';
    this.timer = 2.1;
    this.step = 0;
    this.stepTimer = 0;
  }

  private face(from: THREE.Vector3, to: THREE.Vector3): number {
    return Math.atan2(to.x - from.x, to.z - from.z);
  }

  private clampArena(pos: THREE.Vector3, maxR = 14.6): void {
    const r = Math.hypot(pos.x, pos.z);
    if (r > maxR) {
      pos.x *= maxR / r;
      pos.z *= maxR / r;
    }
  }

  private chooseAttack(dist: number, phase: number, boss: BossDef): BossActionKind {
    const pool: BossActionKind[] = [];
    if (dist <= 4.8) {
      pool.push('combo3', 'combo3');
      if (phase >= 2) pool.push('spinWhirl', 'spinWhirl');
      else pool.push('spinWhirl');
      pool.push('evade');
    } else if (dist <= 9.5) {
      pool.push('dashStrike', 'dashStrike', 'leapSlam', 'leapSlam');
      if (phase >= 2) pool.push('novaBarrage');
    } else {
      pool.push('dashStrike', 'leapSlam', 'leapSlam', 'novaBarrage');
    }

    const signature: Partial<Record<BossDef['archetype'], BossActionKind>> = {
      cavaleiro:'dashStrike', aracnideo:'novaBarrage', fera:'leapSlam', ceifador:'spinWhirl',
      golem:'leapSlam', serpente:'dashStrike', lich:'novaBarrage', draco:'leapSlam',
      serafim:'novaBarrage', soberano: phase === 1 ? 'dashStrike' : 'novaBarrage',
    };
    const preferred = signature[boss.archetype];
    if (preferred && (pool.includes(preferred) || preferred === 'novaBarrage')) {
      pool.push(preferred, preferred, preferred);
    }
    const filtered = pool.filter((k) => k !== this.lastAttack);
    const pick = (filtered.length > 0 ? filtered : pool)[
      Math.floor(Math.random() * (filtered.length > 0 ? filtered.length : pool.length))
    ];
    this.lastAttack = pick;
    return pick;
  }

  update(
    dt: number,
    boss: BossDef,
    bossPos: THREE.Vector3,
    heroPos: THREE.Vector3,
    phase: number,
    slowMod: number,
    hooks: BossAIHooks,
  ): { yaw: number; moving: boolean; speed: number; pose: BossPose; strafeDir: number } {
    const phaseSpd = phase === 3 ? 1.18 : phase === 2 ? 1.09 : 1.0;
    const effDt = dt * slowMod * phaseSpd;
    const dist = Math.hypot(heroPos.x - bossPos.x, heroPos.z - bossPos.z);
    const toHeroYaw = this.face(bossPos, heroPos);
    const elemHex = hooks.getElementHex(boss.primaryElement);
    const dmgScale = phase === 3 ? 1.24 : phase === 2 ? 1.12 : 1.0;
    const baseSpeed = (2.1 + boss.spd * 0.011) * slowMod * phaseSpd;

    let moving = false;
    let speed = 0;
    let yaw = toHeroYaw;
    let pose: BossPose = 'neutral';
    if (this.landSquashTimer > 0) this.landSquashTimer = Math.max(0, this.landSquashTimer - dt);

    const enterAttack = (next: BossActionKind) => {
      this.state = next;
      this.step = 0;
      this.stepTimer = 0;
      const sk = boss.skills[Math.floor(Math.random() * boss.skills.length)];

      if (next === 'evade') {
        // Quick backstep or lateral dash away from player pressure
        const lateral = Math.random() < 0.55;
        const side = Math.random() < 0.5 ? -1 : 1;
        if (lateral) {
          this.dashDir.set(Math.cos(toHeroYaw) * side, 0, -Math.sin(toHeroYaw) * side);
        } else {
          this.dashDir.set(-Math.sin(toHeroYaw), 0, -Math.cos(toHeroYaw));
        }
        this.timer = 0.48;
        hooks.playAnim('evade', 0.95);
        hooks.spawnBurst(bossPos, elemHex, 8, 3.8);
      } else if (next === 'combo3') {
        // 3-hit melee combo sequence: Feral Scratch -> Heavy Hook -> Brutal Finisher!
        this.step = 1;
        this.stepTimer = 0.78 / phaseSpd;
        hooks.playAnim('attack0', 0.82);
        hooks.spawnTelegraph(
          heroPos.x,
          heroPos.z,
          2.8,
          0.78 / phaseSpd,
          boss.atk * 0.72 * dmgScale,
          boss.primaryElement,
        );

      } else if (next === 'dashStrike') {
        // Heavy windup crouch then readable predator lunge across the arena
        this.step = 0;
        this.stepTimer = 0.85 / phaseSpd;
        this.dashDir.set(
          (heroPos.x - bossPos.x) / Math.max(0.01, dist),
          0,
          (heroPos.z - bossPos.z) / Math.max(0.01, dist),
        );
        hooks.setCasting({
          skillIdx: 0,
          name: 'Investida Sombria',
          remaining: 0.85 / phaseSpd,
          duration: 0.85 / phaseSpd,
          element: boss.primaryElement,
        });
        hooks.spawnBurst(bossPos, elemHex, 12, 4.5);
        hooks.spawnTelegraph(
          heroPos.x,
          heroPos.z,
          3.1,
          1.18 / phaseSpd,
          boss.atk * 1.08 * dmgScale,
          sk?.element ?? boss.primaryElement,
          sk?.statusApply,
        );
      } else if (next === 'leapSlam') {
        // Parabolic aerial leap + ground impact shockwave!
        this.leapStart.copy(bossPos);
        this.leapEnd.set(heroPos.x, 0, heroPos.z);
        this.leapDuration = Math.max(0.95, 1.32 / phaseSpd);
        this.leapElapsed = 0;
        hooks.setCasting({
          skillIdx: 1,
          name: sk?.name ?? 'Salto Cataclísmico',
          remaining: this.leapDuration,
          duration: this.leapDuration,
          element: sk?.element ?? boss.primaryElement,
        });
        hooks.showBanner(sk?.name ?? 'Salto Cataclísmico', 'Esquive do impacto!', 1.5);
        hooks.spawnTelegraph(
          this.leapEnd.x,
          this.leapEnd.z,
          3.8,
          this.leapDuration + 0.14,
          boss.atk * 1.28 * dmgScale,
          sk?.element ?? boss.primaryElement,
          sk?.statusApply,
        );
        this.leapAirTriggered = false;
        hooks.playAnim('leapStart', 0.88);
      } else if (next === 'spinWhirl') {
        // Spinning radial elemental tempest!
        this.step = 0;
        this.timer = 1.48 / phaseSpd;
        this.stepTimer = 0.2;
        this.spinAngle = toHeroYaw;
        hooks.showBanner('Turbilhão da Arena', 'Afaste-se ou apare!', 1.45);
        hooks.playAnim('spin', 0.92);
      } else if (next === 'novaBarrage') {
        // Staggered meteor/rune barrage predicting player path!
        const count = phase >= 3 ? 5 : phase === 2 ? 4 : 3;
        hooks.setCasting({
          skillIdx: 2,
          name: sk?.name ?? 'Chuva Elemental',
          remaining: 1.45 / phaseSpd,
          duration: 1.45 / phaseSpd,
          element: sk?.element ?? boss.primaryElement,
        });
        hooks.showBanner(sk?.name ?? 'Chuva Elemental', 'Corra entre os círculos!', 1.65);
        hooks.playAnim('cast', 0.72);
        for (let i = 0; i < count; i++) {
          const spread = i === 0 ? 0 : 2.8 + Math.random() * 2.4;
          const a = (i / Math.max(1, count - 1)) * Math.PI * 2 + Math.random() * 0.5;
          hooks.spawnTelegraph(
            heroPos.x + Math.cos(a) * spread,
            heroPos.z + Math.sin(a) * spread,
            2.65,
            (1.25 + i * 0.34) / phaseSpd,
            boss.atk * 0.92 * dmgScale,
            sk?.element ?? boss.primaryElement,
            sk?.statusApply,
          );
        }
        this.timer = 1.65 / phaseSpd;
      }
    };

    // Finish any current attack before committing to the phase transition.
    if (boss.number===1 && phase>=2 && !this.riftSpent &&
        (this.state==='strafe'||this.state==='chase'||this.state==='recover'&&this.landSquashTimer<=0)){
      this.riftSpent=true;
      this.riftYaw=toHeroYaw;
      this.state='ashRift';
      this.timer=2.16;
      hooks.playAnim('cast',.72);
      hooks.showBanner('Fenda das Cinzas','Saia da linha de fogo ou interrompa o golpe!',1.45);
      hooks.setCasting({skillIdx:2,name:'Fenda das Cinzas',element:'fogo',remaining:1.34,duration:1.34});
      // Lock the target on cast. No homing after the warning appears.
      for(let i=-1;i<=1;i++){
        const d=dist+2.95*i;
        if(d<.5)continue;
        const x=bossPos.x+Math.sin(toHeroYaw)*d,z=bossPos.z+Math.cos(toHeroYaw)*d;
        if(Math.hypot(x,z)>16)continue;
        hooks.spawnTelegraph(x,z,1.58,1.57+i*.22,boss.atk*dmgScale*.93,'fogo');
      }
      // When the player is touching the boss, retain the centre warning.
      if(dist<.5)hooks.spawnTelegraph(heroPos.x,heroPos.z,1.58,1.57,boss.atk*dmgScale*.93,'fogo');
    }
    switch (this.state) {
      case 'ashRift': {
        yaw=this.riftYaw;
        const before=this.timer;
        this.timer-=dt*slowMod;
        pose=this.timer>.82?'cast':'recover';
        if(before>.82 && this.timer<=.82){
          hooks.setCasting(null);
          hooks.spawnSlash(bossPos,yaw,elemHex,2.4);
          hooks.spawnBurst(bossPos,elemHex,18,4);
          hooks.addShake(.21);
        }
        if(this.timer<=0){this.state='recover';this.timer=1.35}
        break;
      }
      case 'strafe': {
        this.timer -= effDt;
        const desiredDist = 6.8;
        const radPull = dist > desiredDist + 1.6 ? 0.65 : dist < desiredDist - 1.6 ? -0.55 : 0;
        const fx = Math.sin(toHeroYaw);
        const fz = Math.cos(toHeroYaw);
        const rx = Math.cos(toHeroYaw) * this.strafeDir;
        const rz = -Math.sin(toHeroYaw) * this.strafeDir;
        const mx = fx * radPull + rx * 0.92;
        const mz = fz * radPull + rz * 0.92;
        const mLen = Math.hypot(mx, mz) || 1;
        bossPos.x += (mx / mLen) * baseSpeed * dt;
        bossPos.z += (mz / mLen) * baseSpeed * dt;
        moving = true;
        speed = baseSpeed;
        pose = 'strafe';

        if (this.timer <= 0) {
          if (Math.random() < 0.25 && dist > 7.5) {
            this.state = 'chase';
            this.timer = 1.7;
          } else {
            enterAttack(this.chooseAttack(dist, phase, boss));
          }
        }
        break;
      }

      case 'chase': {
        this.timer -= effDt;
        const chaseSpd = baseSpeed * 1.28;
        bossPos.x += Math.sin(toHeroYaw) * chaseSpd * dt;
        bossPos.z += Math.cos(toHeroYaw) * chaseSpd * dt;
        moving = true;
        speed = chaseSpd;
        pose = 'chase';
        if (dist <= 5.0 || this.timer <= 0) {
          enterAttack(this.chooseAttack(dist, phase, boss));
        }
        break;
      }

      case 'evade': {
        this.timer -= dt * slowMod;
        // Integrate a smooth push-off and deceleration, preserving the original travel distance.
        const ease=(v:number)=>THREE.MathUtils.smoothstep(v,0,1);
        const advance=7.4*.48*(ease(1-this.timer/.48)-ease(1-(this.timer+dt*slowMod)/.48));
        bossPos.x += this.dashDir.x * advance;
        bossPos.z += this.dashDir.z * advance;
        moving = true;
        speed = dt>0?advance/dt:0;
        pose = 'evade';
        if (this.timer <= 0) {
          this.strafeDir *= -1;
          if (Math.random() < 0.45) {
            enterAttack(dist > 5.4 ? 'dashStrike' : 'leapSlam');
          } else {
            this.state = 'strafe';
            this.timer = 1.5;
          }
        }
        break;
      }

      case 'combo3': {
        // Steps 1 -> 2 -> 3 with heavy forward lunges and escalating slash arcs!
        this.stepTimer -= dt * slowMod;
        const impact=this.step===3?.13/phaseSpd:0;
        if(this.stepTimer<=impact && this.stepTimer+dt*slowMod>impact){
          hooks.spawnSlash(bossPos,toHeroYaw+(this.step===2?.35:0),elemHex,this.step===3?2.35:1.8);
          if(this.step===3){hooks.spawnBurst(bossPos,elemHex,14,5.2);hooks.addShake(.32)}
        }
        pose = 'chase';
        const swingTime=[0,.78,.72,1.05][this.step]/phaseSpd;
        const pct=THREE.MathUtils.clamp(1-this.stepTimer/swingTime,0,1);
        const lungeSpd = (this.step === 3 ? 3.6 : 2.4) *
          (boss.number===1 ? .22+1.56*Math.sin(Math.PI*pct)**2 : 1);
        if (dist > 3.0) {
          const advance=Math.min(dist-3,lungeSpd*dt*slowMod);
          bossPos.x += Math.sin(toHeroYaw)*advance;
          bossPos.z += Math.cos(toHeroYaw)*advance;
          moving = true;
          speed = lungeSpd;
        }
        if (this.stepTimer <= 0) {
          if (this.step === 1) {
            // Hit 2: heavy cross-hook follow-up
            this.step = 2;
            this.stepTimer = 0.72 / phaseSpd;
            hooks.playAnim('attack1', 0.88);

            hooks.spawnTelegraph(
              heroPos.x,
              heroPos.z,
              2.95,
              0.72 / phaseSpd,
              boss.atk * 0.84 * dmgScale,
              boss.primaryElement,
            );
          } else if (this.step === 2) {
            // Hit 3: colossal overhead finisher!
            this.step = 3;
            this.stepTimer = 1.05 / phaseSpd;
            hooks.playAnim('attack2', 0.74);

            hooks.spawnTelegraph(
              heroPos.x,
              heroPos.z,
              3.7,
              0.92 / phaseSpd,
              boss.atk * 1.25 * dmgScale,
              boss.primaryElement,
            );

          } else {
            // Combo finished -> chance to backstep or generous punish window
            this.state = Math.random() < 0.3 ? 'evade' : 'recover';
            this.timer = this.state === 'evade' ? 0.45 : Math.max(1.25, 1.75 / phaseSpd);
            if (this.state === 'evade') enterAttack('evade');
          }
        }
        break;
      }

      case 'dashStrike': {
        this.stepTimer -= dt * slowMod;
        if (this.step === 0) {
          // Readable telegraph windup crouch
          pose = 'windup';
          if (this.stepTimer <= 0) {
            this.step = 1;
            this.stepTimer = 0.48;
            hooks.setCasting(null);
            hooks.playAnim('dash', 0.98);
            hooks.spawnSlash(bossPos, Math.atan2(this.dashDir.x, this.dashDir.z), elemHex, 2.15);
          }
        } else {
          // Heavy sweeping lunge across arena
          pose = 'dash';
          const dashEase=(u:number)=>1-Math.pow(1-THREE.MathUtils.clamp(u,0,1),1.6);
          const travel=11.8*.48*(dashEase(1-this.stepTimer/.48)-dashEase(1-(this.stepTimer+dt*slowMod)/.48));
          bossPos.x += this.dashDir.x * travel;
          bossPos.z += this.dashDir.z * travel;
          yaw = Math.atan2(this.dashDir.x, this.dashDir.z);
          moving = true;
          speed = dt>0?travel/dt:0;
          if (Math.random() < 0.55) hooks.spawnBurst(bossPos, elemHex, 2, 2.5);
          if (this.stepTimer <= 0) {
            hooks.addShake(0.3);
            // Smooth follow-up directly into combo3 if close to the player
            if (Math.hypot(heroPos.x - bossPos.x, heroPos.z - bossPos.z) < 5.6 && Math.random() < 0.45) {
              enterAttack('combo3');
            } else {
              this.state = 'recover';
              this.timer = Math.max(1.15, 1.65 / phaseSpd);
            }
          }
        }
        break;
      }

      case 'leapSlam': {
        this.leapElapsed += dt * slowMod;
        const elapsedFraction=this.leapElapsed/this.leapDuration;
        const u=THREE.MathUtils.clamp((elapsedFraction-.17)/.83,0,1);
        bossPos.x = THREE.MathUtils.lerp(this.leapStart.x, this.leapEnd.x, u);
        bossPos.z = THREE.MathUtils.lerp(this.leapStart.z, this.leapEnd.z, u);
        const apex=boss.archetype==='golem'?1.85:boss.archetype==='draco'||boss.archetype==='serafim'?4.4:3.05;
        bossPos.y=4*apex*u*(1-u);
        pose=elapsedFraction<.17?'windup':'leapAir';
        if (u > 0.22 && u < 0.88 && !this.leapAirTriggered) {
          this.leapAirTriggered = true;
          hooks.playAnim('leapAir', 0.8);
        }
        if (u >= 1) {
          bossPos.y = 0;
          this.landSquashTimer = 0.32;
          hooks.playAnim('leapLand', 0.9);
          hooks.setCasting(null);
          hooks.spawnBurst(bossPos, elemHex, 30, 7.8);
          hooks.addShake(0.65);
          this.state = 'recover';
          this.timer = Math.max(1.35, 1.85 / phaseSpd);
        }
        break;
      }

      case 'spinWhirl': {
        this.timer -= dt * slowMod;
        this.stepTimer -= dt * slowMod;
        this.spinAngle += dt * 7.2 * slowMod;
        yaw = this.spinAngle;
        pose = 'spin';
        // Drift heavily toward player while spinning!
        bossPos.x += Math.sin(toHeroYaw) * baseSpeed * 0.55 * dt;
        bossPos.z += Math.cos(toHeroYaw) * baseSpeed * 0.55 * dt;
        moving = true;
        speed = baseSpeed;
        if (this.stepTimer <= 0) {
          this.stepTimer = 0.52 / phaseSpd;
          hooks.spawnSlash(bossPos, this.spinAngle, elemHex, 2.35);
          hooks.spawnTelegraph(
            bossPos.x,
            bossPos.z,
            3.85,
            0.48 / phaseSpd,
            boss.atk * 0.62 * dmgScale,
            boss.primaryElement,
          );
          hooks.playAnim('spin', 0.95);
        }
        if (this.timer <= 0) {
          this.state = 'recover';
          this.timer = Math.max(1.25, 1.75 / phaseSpd);
        }
        break;
      }

      case 'novaBarrage': {
        pose = 'cast';
        this.timer -= dt * slowMod;
        if (this.timer <= 0) {
          hooks.setCasting(null);
          this.state = 'strafe';
          this.timer = Math.max(1.5, 2.1 / phaseSpd);
          this.strafeDir *= -1;
        }
        break;
      }

      case 'recover':
      default: {
        // Clear readable punish window before switching back to slow stalking footwork
        pose = this.landSquashTimer > 0 ? 'leapLand' : 'recover';
        this.timer -= dt * slowMod;
        if (this.timer <= 0) {
          this.strafeDir *= Math.random() < 0.5 ? -1 : 1;
          this.state = dist > 8.5 ? 'chase' : 'strafe';
          this.timer = Math.max(1.4, 2.1 / phaseSpd);
        }
        break;
      }
    }

    this.clampArena(bossPos);
    return { yaw, moving, speed, pose, strafeDir: this.strafeDir };
  }
}

