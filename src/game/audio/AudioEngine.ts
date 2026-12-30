import { ElementId, RarityId } from '../types';

/** 100% procedural Web Audio API sound & dark-fantasy music engine. */
class AudioEngineImpl {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicVol = 0.45;
  private sfxVol = 0.72;
  private currentTrack: 'none' | 'lobby' | 'combat' | 'boss2' = 'none';
  private chordTimer: number | null = null;
  private step = 0;

  ensureStarted(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicVol * 0.24;
      this.sfxGain.gain.value = this.sfxVol * 0.35;
      this.musicGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setVolumes(music: number, sfx: number): void {
    this.musicVol = music;
    this.sfxVol = sfx;
    if (this.musicGain) this.musicGain.gain.value = music * 0.24;
    if (this.sfxGain) this.sfxGain.gain.value = sfx * 0.35;
  }

  setTrack(track: 'none' | 'lobby' | 'combat' | 'boss2'): void {
    if (this.currentTrack === track) return;
    this.currentTrack = track;
    if (this.chordTimer !== null) {
      window.clearInterval(this.chordTimer);
      this.chordTimer = null;
    }
    if (track === 'none') return;
    const tempoMs = track === 'lobby' ? 3200 : track === 'combat' ? 1400 : 1050;
    this.step = 0;
    this.chordTimer = window.setInterval(() => this.playMusicPulse(), tempoMs);
    this.playMusicPulse();
  }

  private playMusicPulse(): void {
    if (!this.ctx || !this.musicGain || this.ctx.state !== 'running' || this.musicVol <= 0.01) return;
    const now = this.ctx.currentTime;
    const lobbyChords = [
      [110, 130.81, 164.81, 220], // Am
      [98, 123.47, 146.83, 196],  // G
      [87.31, 110, 130.81, 174.61], // F
      [82.41, 103.83, 123.47, 164.81], // E
    ];
    const combatRoots = [82.41, 82.41, 98, 87.31, 73.42, 82.41];
    const boss2Roots = [73.42, 82.41, 87.31, 92.5, 73.42, 110];

    if (this.currentTrack === 'lobby') {
      const chord = lobbyChords[this.step % lobbyChords.length];
      chord.forEach((freq, i) => {
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        const filter = this.ctx!.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 520;
        osc.type = i === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(i === 0 ? 0.16 : 0.09, now + 0.8);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 3.1);
        osc.connect(filter);
        filter.connect(g);
        g.connect(this.musicGain!);
        osc.start(now);
        osc.stop(now + 3.15);
      });
    } else {
      const roots = this.currentTrack === 'boss2' ? boss2Roots : combatRoots;
      const root = roots[this.step % roots.length];
      // Deep rhythmic pulse bass
      const bass = this.ctx.createOscillator();
      const bg = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = this.currentTrack === 'boss2' ? 780 : 480;
      bass.type = 'sawtooth';
      bass.frequency.value = root;
      bg.gain.setValueAtTime(0.0001, now);
      bg.gain.exponentialRampToValueAtTime(0.24, now + 0.08);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + 1.0);
      bass.connect(filter);
      filter.connect(bg);
      bg.connect(this.musicGain);
      bass.start(now);
      bass.stop(now + 1.05);

      // High minor fifth tension hit
      const lead = this.ctx.createOscillator();
      const lg = this.ctx.createGain();
      lead.type = 'triangle';
      lead.frequency.value = root * (this.step % 2 === 0 ? 3 : 4);
      lg.gain.setValueAtTime(0.0001, now + 0.25);
      lg.gain.exponentialRampToValueAtTime(0.08, now + 0.35);
      lg.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
      lead.connect(lg);
      lg.connect(this.musicGain);
      lead.start(now + 0.25);
      lead.stop(now + 0.95);
    }
    this.step += 1;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume = 0.25,
  ): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.sfxVol <= 0.01) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, freqEnd), now + duration);
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playHit(isCrit: boolean, element?: ElementId): void {
    if (isCrit) {
      this.playTone(340, 62, 0.26, 'sawtooth', 0.42);
      this.playTone(880, 220, 0.14, 'triangle', 0.3);
    } else {
      this.playTone(190, 58, 0.13, 'square', 0.18);
    }
    if (element === 'eletricidade') this.playTone(1240, 240, 0.1, 'sawtooth', 0.14);
    if (element === 'gelo') this.playTone(1480, 920, 0.12, 'sine', 0.12);
    if (element === 'fogo') this.playTone(260, 75, 0.18, 'sawtooth', 0.15);
    if (element === 'luz') this.playTone(720, 1180, 0.18, 'triangle', 0.14);
    if (element === 'trevas') this.playTone(140, 44, 0.24, 'sawtooth', 0.18);
  }

  playParry(): void {
    this.playTone(1120, 640, 0.28, 'triangle', 0.35);
    this.playTone(1680, 980, 0.22, 'sine', 0.24);
  }

  playDodge(): void {
    this.playTone(240, 90, 0.14, 'triangle', 0.18);
  }

  playInterrupt(): void {
    this.playTone(540, 120, 0.32, 'sawtooth', 0.38);
    this.playTone(1080, 520, 0.2, 'square', 0.22);
  }

  playLootDrop(rarity: RarityId): void {
    const pitchMap: Record<RarityId, number> = {
      comum: 392,
      incomum: 440,
      raro: 523.25,
      epico: 659.25,
      lendario: 783.99,
      mitico: 880,
      divino: 1046.5,
    };
    const f = pitchMap[rarity];
    this.playTone(f, f * 1.25, 0.32, 'triangle', 0.28);
    this.playTone(f * 1.5, f * 2, 0.48, 'sine', 0.2);
  }

  playUiClick(): void {
    this.playTone(520, 320, 0.055, 'triangle', 0.1);
  }

  playVictory(): void {
    [261.63, 329.63, 392, 523.25].forEach((n, idx) => {
      window.setTimeout(() => this.playTone(n, n * 1.02, 0.65, 'triangle', 0.28), idx * 120);
    });
  }

  playDefeat(): void {
    this.playTone(164.81, 55, 0.95, 'sawtooth', 0.35);
    this.playTone(110, 40, 1.2, 'triangle', 0.25);
  }
}

export const audioEngine = new AudioEngineImpl();
