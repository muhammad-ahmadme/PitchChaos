import { soundEngine } from './audio';
import { getKitById, getPlayerById, pickRandomKit, pickRandomSquad } from './catalog';
import {
  BASE_GOAL_HEIGHT,
  GOAL_DEPTH,
  GROUND_Y,
  MUTATORS,
  PITCH_LEFT,
  PITCH_RIGHT,
  WORLD_WIDTH,
  pickNextMutator,
} from './mutators';
import {
  ActivePowerup,
  BallEntity,
  ChaosOrb,
  CpuDifficulty,
  FloatingCallout,
  GamePhase,
  HudSnapshot,
  KitSpec,
  MatchConfig,
  MatchStats,
  MutatorSpec,
  NetNode,
  OrbType,
  Particle,
  PlayerAbilityId,
  PlayerEntity,
  PlayerProfile,
  ShockwaveRing,
  SkidMark,
  TeamInput,
  TeamSide,
} from './types';

function clamp(val: number, min: number, max: number): number {
  return val < min ? min : val > max ? max : val;
}

const ORB_META: Record<OrbType, { label: string; color: string }> = {
  golden_ball: { label: 'Golden Ball +2', color: '#fbbf24' },
  giant_goal: { label: 'Giant Enemy Goal', color: '#a855f7' },
  magnet: { label: 'Magnet Boots', color: '#38bdf8' },
  freeze: { label: 'Cryo Freeze', color: '#22d3ee' },
};

interface BallSimPoint {
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export class SoccerEngine {
  public phase: GamePhase = 'TITLE_MENU';
  public config: MatchConfig = {
    mode: '2P',
    difficulty: 'pro',
    twistMode: 'random',
    targetScore: 5,
  };

  public mutator: MutatorSpec = MUTATORS.classic_turf;
  public nextMutator: MutatorSpec = MUTATORS.classic_turf;
  public roundNumber: number = 1;
  public blueScore: number = 0;
  public redScore: number = 0;
  public blueOverdrive: number = 0;
  public redOverdrive: number = 0;
  public blueAbilityCharge: number = 100;
  public redAbilityCharge: number = 100;
  public blueRocketReady: boolean = false;
  public redRocketReady: boolean = false;
  public rallyCount: number = 0;

  public blueKit: KitSpec = getKitById('azure_club');
  public redKit: KitSpec = getKitById('crimson_united');
  public blueLineup: { keeper: PlayerProfile; striker: PlayerProfile } = {
    keeper: getPlayerById('sam_wall'),
    striker: getPlayerById('leo_spark'),
  };
  public redLineup: { keeper: PlayerProfile; striker: PlayerProfile } = {
    keeper: getPlayerById('sam_wall'),
    striker: getPlayerById('leo_spark'),
  };
  public opponentLabel: string = 'RED';

  public lastScorer: TeamSide | null = null;
  public lastGoalPoints: number = 1;
  public lastGoalSpeedKmh: number = 0;
  public isOwnGoal: boolean = false;
  public goalTypeLabel: string = 'GOAL!';
  public winner: TeamSide | null = null;

  public players: PlayerEntity[] = [];
  public balls: BallEntity[] = [];
  public orbs: ChaosOrb[] = [];
  public activePowerup: ActivePowerup | null = null;

  public leftGoalHeight: number = BASE_GOAL_HEIGHT;
  public rightGoalHeight: number = BASE_GOAL_HEIGHT;
  public leftNet: NetNode[] = [];
  public rightNet: NetNode[] = [];

  public particles: Particle[] = [];
  public shockwaves: ShockwaveRing[] = [];
  public skidMarks: SkidMark[] = [];
  public callouts: FloatingCallout[] = [];
  public ambientParticles: Array<{ x: number; y: number; vx: number; vy: number; size: number; alpha: number }> = [];
  public dustMotes: Array<{ x: number; y: number; r: number; speed: number; phase: number }> = [];

  public stats: MatchStats = {
    blueShots: 0,
    redShots: 0,
    crossbarHits: 0,
    airGoals: 0,
    longestVolley: 0,
    fastestShotKmh: 0,
  };

  public time: number = 0;
  public roundElapsed: number = 0;
  public hitstopTimer: number = 0;
  public goalTimer: number = 0;
  public shakeTime: number = 0;
  public shakeMagnitude: number = 0;
  public flashAlpha: number = 0;
  public crowdExcitement: number = 0;

  private aiRedJumpCooldown: number = 0;
  private orbSpawnCooldown: number = 5.0;
  private currentVolleyCount: number = 0;
  private kickSoundCooldown: number = 0;
  private bounceSoundCooldown: number = 0;
  private hudSyncCooldown: number = 0;

  private onHudChange?: (snapshot: HudSnapshot) => void;
  private onMatchEnd?: (winner: TeamSide, snapshot: HudSnapshot) => void;
  private onGoalScored?: (scorer: TeamSide, snapshot: HudSnapshot) => void;

  constructor(callbacks?: {
    onHudChange?: (snapshot: HudSnapshot) => void;
    onMatchEnd?: (winner: TeamSide, snapshot: HudSnapshot) => void;
    onGoalScored?: (scorer: TeamSide, snapshot: HudSnapshot) => void;
  }) {
    this.onHudChange = callbacks?.onHudChange;
    this.onMatchEnd = callbacks?.onMatchEnd;
    this.onGoalScored = callbacks?.onGoalScored;

    this.balls = [this.createBall('main', false)];
    this.initAmbientParticles();
    this.initDustMotes();
    this.setupRound(MUTATORS.classic_turf, false);
  }

  public get ball(): BallEntity {
    return this.balls[0];
  }

  private createBall(id: string, isGolden: boolean): BallEntity {
    return {
      id,
      isGolden,
      x: WORLD_WIDTH / 2,
      y: 190,
      vx: 0,
      vy: 0,
      r: isGolden ? 20 : this.mutator.ballRadius,
      angle: 0,
      omega: 0,
      mass: isGolden ? 0.85 : this.mutator.ballMass,
      restitution: isGolden ? 0.88 : this.mutator.ballRestitution,
      drag: this.mutator.ballDrag,
      squashX: 1,
      squashY: 1,
      squashAngle: 0,
      hitFlash: 0,
      lastTouchTeam: null,
      lastTouchTime: 0,
      trail: [],
    };
  }

  private initAmbientParticles(): void {
    this.ambientParticles = [];
    for (let i = 0; i < 65; i++) {
      this.ambientParticles.push({
        x: Math.random() * WORLD_WIDTH,
        y: Math.random() * GROUND_Y,
        vx: (Math.random() - 0.5) * 40,
        vy: 20 + Math.random() * 52,
        size: 1.5 + Math.random() * 2.8,
        alpha: 0.25 + Math.random() * 0.65,
      });
    }
  }

  private initDustMotes(): void {
    this.dustMotes = [];
    for (let i = 0; i < 28; i++) {
      this.dustMotes.push({
        x: 120 + Math.random() * (WORLD_WIDTH - 240),
        y: 80 + Math.random() * (GROUND_Y - 140),
        r: 1.2 + Math.random() * 2.2,
        speed: 0.4 + Math.random() * 0.9,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private buildNetNodes(side: 'left' | 'right', goalHeight: number): NetNode[] {
    const nodes: NetNode[] = [];
    const topY = GROUND_Y - goalHeight;
    const segmentsBack = 7;
    const segmentsTop = 4;

    if (side === 'left') {
      const frontX = PITCH_LEFT;
      const backX = PITCH_LEFT - GOAL_DEPTH;
      for (let i = 0; i <= segmentsTop; i++) {
        const t = i / segmentsTop;
        const x = frontX - t * GOAL_DEPTH;
        const y = topY + t * 8;
        nodes.push({
          x,
          y,
          restX: x,
          restY: y,
          vx: 0,
          vy: 0,
          pinned: i === 0 || i === segmentsTop,
        });
      }
      for (let j = 1; j <= segmentsBack; j++) {
        const t = j / segmentsBack;
        const x = backX;
        const y = topY + 8 + t * (goalHeight - 8);
        nodes.push({
          x,
          y,
          restX: x,
          restY: y,
          vx: 0,
          vy: 0,
          pinned: j === segmentsBack,
        });
      }
    } else {
      const frontX = PITCH_RIGHT;
      const backX = PITCH_RIGHT + GOAL_DEPTH;
      for (let i = 0; i <= segmentsTop; i++) {
        const t = i / segmentsTop;
        const x = frontX + t * GOAL_DEPTH;
        const y = topY + t * 8;
        nodes.push({
          x,
          y,
          restX: x,
          restY: y,
          vx: 0,
          vy: 0,
          pinned: i === 0 || i === segmentsTop,
        });
      }
      for (let j = 1; j <= segmentsBack; j++) {
        const t = j / segmentsBack;
        const x = backX;
        const y = topY + 8 + t * (goalHeight - 8);
        nodes.push({
          x,
          y,
          restX: x,
          restY: y,
          vx: 0,
          vy: 0,
          pinned: j === segmentsBack,
        });
      }
    }
    return nodes;
  }

  public startNewMatch(config: MatchConfig, fixedMutator?: MutatorSpec): void {
    this.config = { ...config };
    this.blueScore = 0;
    this.redScore = 0;
    this.blueOverdrive = 0;
    this.redOverdrive = 0;
    this.blueAbilityCharge = 100;
    this.redAbilityCharge = 100;
    this.blueRocketReady = false;
    this.redRocketReady = false;
    this.roundNumber = 1;
    this.lastScorer = null;
    this.winner = null;

    if (config.mode === '2P') {
      // Randomly shuffle players & kits for both teams in 2P mode!
      const bSquad = pickRandomSquad();
      const rSquad = pickRandomSquad([bSquad.keeper.id, bSquad.striker.id]);
      const bKit = pickRandomKit();
      const rKit = pickRandomKit(bKit.id);
      this.blueLineup = config.blueLineup ?? bSquad;
      this.redLineup = config.redLineup ?? rSquad;
      this.blueKit = config.blueKit ?? bKit;
      this.redKit = config.redKit ?? rKit;
      this.opponentLabel = 'RED';
    } else {
      this.blueLineup = config.blueLineup ?? {
        keeper: getPlayerById('sam_wall'),
        striker: getPlayerById('leo_spark'),
      };
      this.redLineup = config.redLineup ?? pickRandomSquad([this.blueLineup.striker.id]);
      this.blueKit = config.blueKit ?? getKitById('azure_club');
      this.redKit = config.redKit ?? pickRandomKit(this.blueKit.id);
      this.opponentLabel = config.opponentName ?? 'CPU';
    }

    this.stats = {
      blueShots: 0,
      redShots: 0,
      crossbarHits: 0,
      airGoals: 0,
      longestVolley: 0,
      fastestShotKmh: 0,
    };

    const initialMutator = fixedMutator ?? MUTATORS.classic_turf;
    this.nextMutator =
      config.twistMode === 'random'
        ? pickNextMutator(initialMutator.id)
        : initialMutator;

    this.phase = 'PLAYING';
    this.setupRound(initialMutator, true);
    soundEngine.playWhistle('kickoff');
    this.emitHud();
  }

  public returnToTitle(): void {
    this.phase = 'TITLE_MENU';
    this.blueScore = 0;
    this.redScore = 0;
    this.blueOverdrive = 0;
    this.redOverdrive = 0;
    this.roundNumber = 1;
    this.winner = null;
    this.setupRound(MUTATORS.classic_turf, false);
    this.emitHud();
  }

  public setPhase(nextPhase: GamePhase): void {
    this.phase = nextPhase;
    this.emitHud();
  }

  public setupRound(mutator: MutatorSpec, announce: boolean): void {
    this.mutator = mutator;
    const groundRestY = GROUND_Y - 44;

    this.players = [
      this.createPlayer(
        'blue-keeper',
        this.blueLineup.keeper,
        this.blueKit,
        'blue',
        'keeper',
        265,
        groundRestY,
        1
      ),
      this.createPlayer(
        'blue-striker',
        this.blueLineup.striker,
        this.blueKit,
        'blue',
        'striker',
        495,
        groundRestY,
        1
      ),
      this.createPlayer(
        'red-striker',
        this.redLineup.striker,
        this.redKit,
        'red',
        'striker',
        WORLD_WIDTH - 495,
        groundRestY,
        -1
      ),
      this.createPlayer(
        'red-keeper',
        this.redLineup.keeper,
        this.redKit,
        'red',
        'keeper',
        WORLD_WIDTH - 265,
        groundRestY,
        -1
      ),
    ];

    const mainBall = this.createBall('main', false);
    mainBall.y = 175;
    mainBall.vx = (Math.random() - 0.5) * 90;
    mainBall.vy = 20;
    mainBall.omega = (Math.random() - 0.5) * 4;
    this.balls = [mainBall];

    this.orbs = [];
    this.activePowerup = null;
    this.blueAbilityCharge = 100;
    this.redAbilityCharge = 100;
    this.blueRocketReady = false;
    this.redRocketReady = false;
    this.orbSpawnCooldown = 5.2 + Math.random() * 2.5;
    this.roundElapsed = 0;
    this.rallyCount = 0;

    this.leftGoalHeight = mutator.goalHeight || BASE_GOAL_HEIGHT;
    this.rightGoalHeight = mutator.goalHeight || BASE_GOAL_HEIGHT;
    this.leftNet = this.buildNetNodes('left', this.leftGoalHeight);
    this.rightNet = this.buildNetNodes('right', this.rightGoalHeight);

    this.skidMarks = [];
    this.shockwaves = [];
    this.particles = [];
    this.callouts = [];
    this.currentVolleyCount = 0;
    this.goalTimer = 0;
    this.hitstopTimer = 0;
    this.aiRedJumpCooldown = 0;

    if (announce) {
      this.addCallout(
        this.isMatchPoint()
          ? 'MATCH POINT · ' + mutator.name.toUpperCase()
          : mutator.name.toUpperCase(),
        WORLD_WIDTH / 2,
        140,
        this.isMatchPoint() ? '#fbbf24' : '#f8fafc',
        1.4
      );
    }
  }

  public isMatchPoint(): boolean {
    const t = this.config.targetScore;
    return this.blueScore >= t - 1 || this.redScore >= t - 1;
  }

  private createPlayer(
    id: string,
    profile: PlayerProfile,
    kit: KitSpec,
    team: TeamSide,
    role: 'keeper' | 'striker',
    x: number,
    y: number,
    facing: 1 | -1
  ): PlayerEntity {
    return {
      id,
      profile,
      kit,
      team,
      role,
      number: profile.number,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: facing * 0.05,
      omega: 0,
      legAngle: 0,
      legOmega: 0,
      kickTimer: 0,
      headBobAngle: 0,
      headBobOmega: 0,
      grounded: true,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      squashX: 1,
      squashY: 1,
      hitFlash: 0,
      homeX: x,
      facing,
    };
  }

  public getTeamActiveAbility(team: TeamSide): {
    player: PlayerProfile;
    abilityId: PlayerAbilityId;
    abilityName: string;
  } {
    const lineup = team === 'blue' ? this.blueLineup : this.redLineup;
    const useKeeper =
      team === 'blue' && this.config.bluePowerupRole === 'keeper';
    const captain = useKeeper ? lineup.keeper : lineup.striker;
    return {
      player: captain,
      abilityId: captain.abilityId,
      abilityName: captain.abilityName,
    };
  }

  public getHudSnapshot(): HudSnapshot {
    const blueAb = this.getTeamActiveAbility('blue');
    const redAb = this.getTeamActiveAbility('red');
    return {
      blueScore: this.blueScore,
      redScore: this.redScore,
      blueOverdrive: Math.round(this.blueOverdrive),
      redOverdrive: Math.round(this.redOverdrive),
      blueAbilityCharge: Math.round(this.blueAbilityCharge),
      redAbilityCharge: Math.round(this.redAbilityCharge),
      blueAbilityName: blueAb.abilityName,
      redAbilityName: redAb.abilityName,
      blueLineupNames: `${this.blueLineup.keeper.nickname} & ${this.blueLineup.striker.nickname}`,
      redLineupNames: `${this.redLineup.keeper.nickname} & ${this.redLineup.striker.nickname}`,
      opponentLabel: this.opponentLabel,
      rallyCount: this.rallyCount,
      roundNumber: this.roundNumber,
      mutator: this.mutator,
      activePowerup: this.activePowerup ? { ...this.activePowerup } : null,
      isMatchPoint: this.isMatchPoint(),
      lastScorer: this.lastScorer,
      lastGoalPoints: this.lastGoalPoints,
      lastGoalSpeedKmh: this.lastGoalSpeedKmh,
      isOwnGoal: this.isOwnGoal,
      goalTypeLabel: this.goalTypeLabel,
      nextMutator: this.nextMutator,
      stats: { ...this.stats },
      winner: this.winner,
    };
  }

  private emitHud(): void {
    this.onHudChange?.(this.getHudSnapshot());
  }

  public step(rawDt: number, blueInput: TeamInput, redInput: TeamInput): void {
    const clampedDt = Math.min(rawDt, 0.05);
    if (
      this.phase === 'TITLE_MENU' ||
      this.phase === 'CAREER_HUB' ||
      this.phase === 'PAUSED' ||
      this.phase === 'GAME_OVER'
    ) {
      return;
    }

    this.time += clampedDt;
    this.roundElapsed += clampedDt;
    this.kickSoundCooldown = Math.max(0, this.kickSoundCooldown - clampedDt);
    this.bounceSoundCooldown = Math.max(0, this.bounceSoundCooldown - clampedDt);
    this.crowdExcitement = Math.max(0, this.crowdExcitement - clampedDt * 0.52);
    this.flashAlpha = Math.max(0, this.flashAlpha - clampedDt * 2.8);

    // Recharge activatable team power-ups steadily (100% every ~9s, faster on ball touches)
    if (this.phase === 'PLAYING') {
      this.blueAbilityCharge = Math.min(100, this.blueAbilityCharge + clampedDt * 11);
      this.redAbilityCharge = Math.min(100, this.redAbilityCharge + clampedDt * 11);
    }

    for (const b of this.balls) {
      const ballSpeed = Math.hypot(b.vx, b.vy);
      if (ballSpeed > 520 && (b.x < 340 || b.x > WORLD_WIDTH - 340)) {
        this.crowdExcitement = Math.max(this.crowdExcitement, 0.52);
      }
    }
    if (this.rallyCount >= 4) {
      this.crowdExcitement = Math.max(this.crowdExcitement, 0.35);
    }

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - clampedDt);
    }

    this.updateParticles(clampedDt);
    this.updateShockwaves(clampedDt);
    this.updateSkidMarks(clampedDt);
    this.updateCallouts(clampedDt);
    this.updateAmbientParticles(clampedDt);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - clampedDt);
      return;
    }

    if (this.phase === 'GOAL_CELEBRATION') {
      this.goalTimer += clampedDt;
      const slowDt = clampedDt * 0.42;
      this.stepSimulation(
        slowDt,
        { jumpHeld: false, jumpJustPressed: false, lean: 0, abilityJustPressed: false },
        { jumpHeld: false, jumpJustPressed: false, lean: 0, abilityJustPressed: false }
      );

      if (this.goalTimer >= 1.85) {
        if (this.blueScore >= this.config.targetScore || this.redScore >= this.config.targetScore) {
          this.winner = this.blueScore > this.redScore ? 'blue' : 'red';
          this.phase = 'GAME_OVER';
          soundEngine.playWhistle('fulltime');
          this.emitHud();
          this.onMatchEnd?.(this.winner, this.getHudSnapshot());
        } else {
          this.roundNumber += 1;
          const activeMutator = this.nextMutator;
          this.nextMutator =
            this.config.twistMode === 'random'
              ? pickNextMutator(activeMutator.id)
              : activeMutator;
          this.phase = 'PLAYING';
          this.setupRound(activeMutator, true);
          soundEngine.playWhistle('kickoff');
          this.emitHud();
        }
      }
      return;
    }

    this.stepEngagementDirector(clampedDt);
    this.stepGoalHeights(clampedDt);

    const isCpu = this.config.mode === '1P' || this.config.mode === 'career';
    const resolvedRed = isCpu
      ? this.computeCalculatedCpuInput('red', this.config.difficulty, clampedDt)
      : redInput;

    // Handle Activatable Team Power-Ups
    if (blueInput.abilityJustPressed && this.blueAbilityCharge >= 100) {
      this.activatePlayerAbility('blue');
    }
    if (resolvedRed.abilityJustPressed && this.redAbilityCharge >= 100) {
      this.activatePlayerAbility('red');
    }

    this.stepSimulation(clampedDt, blueInput, resolvedRed);

    this.hudSyncCooldown -= clampedDt;
    if (this.hudSyncCooldown <= 0) {
      this.hudSyncCooldown = 0.1;
      this.emitHud();
    }
  }

  private activatePlayerAbility(team: TeamSide): void {
    const { player, abilityId, abilityName } = this.getTeamActiveAbility(team);
    if (team === 'blue') this.blueAbilityCharge = 0;
    else this.redAbilityCharge = 0;

    soundEngine.playPowerup();
    const myPlayers = this.players.filter((p) => p.team === team);
    const striker = myPlayers.find((p) => p.role === 'striker') ?? myPlayers[0];
    const teamColor = team === 'blue' ? this.blueKit.primary : this.redKit.primary;

    this.spawnShockwave(striker.x, striker.y, 110, teamColor, 4);
    this.addCallout(abilityName.toUpperCase() + '!', striker.x, striker.y - 54, '#fbbf24', 1.15);

    switch (abilityId) {
      case 'rocket_volley': {
        if (team === 'blue') this.blueRocketReady = true;
        else this.redRocketReady = true;
        break;
      }
      case 'titan_anchor': {
        this.activePowerup = {
          type: 'titan_anchor',
          owner: team,
          label: `${player.nickname}: Titan Anchor`,
          remaining: 6,
          duration: 6,
        };
        // Shockwave clears nearby balls away from own goal
        for (const b of this.balls) {
          const dist = Math.hypot(b.x - striker.x, b.y - striker.y);
          if (dist < 220) {
            b.vx += striker.facing * 420;
            b.vy -= 220;
          }
        }
        break;
      }
      case 'dash_surge': {
        for (const p of myPlayers) {
          const dir = Math.sign(this.ball.x - p.x) || p.facing;
          p.vx = dir * 560;
          p.vy = Math.min(p.vy, -180);
          p.kickTimer = 0.28;
          p.legOmega = 26;
        }
        break;
      }
      case 'sky_leap': {
        for (const p of myPlayers) {
          p.vy = -this.mutator.jumpPower * 1.25;
          p.grounded = false;
          p.kickTimer = 0.3;
          p.legOmega = 28;
          p.omega += -p.facing * 6;
        }
        break;
      }
      case 'hammer_header': {
        this.activePowerup = {
          type: 'hammer_header',
          owner: team,
          label: `${player.nickname}: Hammer Header`,
          remaining: 6.5,
          duration: 6.5,
        };
        break;
      }
      case 'cryo_pulse': {
        this.activePowerup = {
          type: 'freeze',
          owner: team,
          label: `${player.nickname}: Cryo Freeze`,
          remaining: 5.5,
          duration: 5.5,
        };
        break;
      }
      case 'magnet_boot': {
        this.activePowerup = {
          type: 'magnet',
          owner: team,
          label: `${player.nickname}: Magnet Boot`,
          remaining: 6.5,
          duration: 6.5,
        };
        break;
      }
      case 'goal_shield': {
        this.activePowerup = {
          type: 'goal_shield',
          owner: team,
          label: `${player.nickname}: Goal Shield`,
          remaining: 7,
          duration: 7,
        };
        break;
      }
      case 'golden_strike': {
        if (this.balls.length < 2) {
          const golden = this.createBall('golden-' + Math.round(this.time * 10), true);
          golden.x = striker.x + striker.facing * 42;
          golden.y = striker.y - 36;
          golden.vx = striker.facing * 320;
          golden.vy = -260;
          this.balls.push(golden);
        }
        this.activePowerup = {
          type: 'golden_ball',
          owner: team,
          label: `${player.nickname}: Golden Ball (+2)`,
          remaining: 9,
          duration: 9,
        };
        break;
      }
      case 'overdrive_nova': {
        if (team === 'blue') this.blueOverdrive = 100;
        else this.redOverdrive = 100;
        for (const b of this.balls) {
          const dx = b.x - striker.x;
          const dy = b.y - striker.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 240 && dist > 1) {
            b.vx += (dx / dist) * 480;
            b.vy += (dy / dist) * 320 - 140;
          }
        }
        break;
      }
    }
    this.emitHud();
  }

  private stepEngagementDirector(dt: number): void {
    if (this.activePowerup) {
      this.activePowerup.remaining -= dt;
      if (this.activePowerup.remaining <= 0) {
        this.activePowerup = null;
        this.emitHud();
      }
    }

    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.life += dt;
      o.phase += dt * 3.2;
      o.y = o.baseY + Math.sin(o.phase) * 14;
      if (o.life >= o.maxLife) {
        this.orbs.splice(i, 1);
      }
    }

    this.orbSpawnCooldown -= dt;
    if (this.orbSpawnCooldown <= 0 && this.orbs.length === 0 && !this.activePowerup) {
      const pool: OrbType[] = ['golden_ball', 'giant_goal', 'magnet', 'freeze'];
      const chosen = pool[Math.floor(Math.random() * pool.length)];

      const scoreDiff = this.blueScore - this.redScore;
      const biasX = clamp(scoreDiff * 45, -140, 140);
      const x = WORLD_WIDTH / 2 + biasX + (Math.random() - 0.5) * 160;
      const baseY = 260 + Math.random() * 140;

      this.orbs.push({
        type: chosen,
        label: ORB_META[chosen].label,
        x,
        y: baseY,
        baseY,
        r: 22,
        phase: 0,
        life: 0,
        maxLife: 11,
      });
      this.spawnShockwave(x, baseY, 55, ORB_META[chosen].color, 2.5);
      this.orbSpawnCooldown = 9.0 + Math.random() * 3.5;
    }
  }

  private stepGoalHeights(dt: number): void {
    const baseH = this.mutator.goalHeight || BASE_GOAL_HEIGHT;
    let targetLeft = baseH;
    let targetRight = baseH;

    if (this.activePowerup?.type === 'giant_goal') {
      if (this.activePowerup.owner === 'red') targetLeft = baseH + 78;
      else targetRight = baseH + 78;
    } else if (this.activePowerup?.type === 'goal_shield') {
      if (this.activePowerup.owner === 'blue') targetLeft = Math.max(105, baseH * 0.68);
      else targetRight = Math.max(105, baseH * 0.68);
    }

    const prevLeft = this.leftGoalHeight;
    const prevRight = this.rightGoalHeight;
    this.leftGoalHeight += (targetLeft - this.leftGoalHeight) * Math.min(1, dt * 6);
    this.rightGoalHeight += (targetRight - this.rightGoalHeight) * Math.min(1, dt * 6);

    if (Math.abs(this.leftGoalHeight - prevLeft) > 0.2) {
      this.leftNet = this.buildNetNodes('left', this.leftGoalHeight);
    }
    if (Math.abs(this.rightGoalHeight - prevRight) > 0.2) {
      this.rightNet = this.buildNetNodes('right', this.rightGoalHeight);
    }
  }

  /**
   * Real Engine Physics Simulation for AI Decision-Making:
   * Simulates the ball's exact trajectory (gravity, Magnus spin, drag, ground & ceiling bounces,
   * and goal-line crossing time/height) over a 0.72s horizon.
   */
  private simulateBallPath(ball: BallEntity, horizonSec: number): {
    points: BallSimPoint[];
    goalCrossT: number | null;
    goalCrossY: number | null;
  } {
    const steps = 36;
    const dt = horizonSec / steps;
    const g = this.mutator.gravity;
    const dragPow = Math.pow(ball.drag, dt * 60);
    const rightTopY = GROUND_Y - this.rightGoalHeight;

    let x = ball.x;
    let y = ball.y;
    let vx = ball.vx;
    let vy = ball.vy;
    const points: BallSimPoint[] = [];
    let goalCrossT: number | null = null;
    let goalCrossY: number | null = null;

    for (let i = 1; i <= steps; i++) {
      const t = i * dt;
      const ax = ball.omega * vy * 0.00032;
      const ay = g - ball.omega * vx * 0.00032;
      vx = (vx + ax * dt) * dragPow;
      vy = (vy + ay * dt) * dragPow;
      x += vx * dt;
      y += vy * dt;

      if (y + ball.r > GROUND_Y) {
        y = GROUND_Y - ball.r;
        vy = -Math.abs(vy) * ball.restitution;
      }
      if (y - ball.r < 24) {
        y = 24 + ball.r;
        vy = Math.abs(vy) * ball.restitution;
      }
      if (x + ball.r > PITCH_RIGHT && y < rightTopY - 6) {
        x = PITCH_RIGHT - ball.r;
        vx = -Math.abs(vx) * ball.restitution;
      }
      if (x >= PITCH_RIGHT - ball.r && y > rightTopY && goalCrossT === null) {
        goalCrossT = t;
        goalCrossY = y;
      }

      points.push({ t, x, y, vx, vy });
    }

    return { points, goalCrossT, goalCrossY };
  }

  /**
   * Evaluates whether jumping now for a given player intersects the simulated ball path
   * at a valid strike/save window while minimizing own-goal risk.
   */
  private willJumpInterceptBall(
    p: PlayerEntity,
    ballPath: BallSimPoint[],
    minT: number,
    maxT: number,
    isDefending: boolean
  ): boolean {
    if (!p.grounded && p.coyoteTimer <= 0) return false;
    const g = this.mutator.gravity;
    const jumpVy = -this.mutator.jumpPower * p.profile.jumpMult;
    const jumpVx = clamp(p.vx + Math.sin(p.angle) * 280 + p.facing * 95, -440, 440);

    for (const pt of ballPath) {
      if (pt.t < minT || pt.t > maxT) continue;
      const px = clamp(p.x + jumpVx * pt.t, PITCH_LEFT - 18, PITCH_RIGHT + 18);
      const py = Math.min(GROUND_Y - 44, p.y + jumpVy * pt.t + 0.5 * g * pt.t * pt.t);

      // Estimate foot/head reach zone
      const reachDist = Math.hypot(pt.x - (px + p.facing * 12), pt.y - (py - 8));
      const strikeRadius = isDefending ? 56 : 48;

      if (reachDist <= strikeRadius) {
        // Avoid kicking backward into own goal unless making a desperate save near goal line
        const ballBehindPlayer = pt.x > px + 24;
        if (!ballBehindPlayer || isDefending) {
          return true;
        }
      }
    }
    return false;
  }

  private computeCalculatedCpuInput(
    team: TeamSide,
    difficulty: CpuDifficulty,
    dt: number
  ): TeamInput {
    this.aiRedJumpCooldown = Math.max(0, this.aiRedJumpCooldown - dt);

    const myPlayers = this.players.filter((p) => p.team === team);
    const striker = myPlayers.find((p) => p.role === 'striker') ?? myPlayers[0];
    const keeper = myPlayers.find((p) => p.role === 'keeper') ?? myPlayers[0];

    // Evaluate all active balls and select highest threat / opportunity
    let primarySim = this.simulateBallPath(this.balls[0], 0.72);
    let targetBall = this.balls[0];
    let bestScore = -Infinity;

    for (const b of this.balls) {
      const sim = this.simulateBallPath(b, 0.72);
      const threatBonus = sim.goalCrossT !== null ? 800 / Math.max(0.1, sim.goalCrossT) : 0;
      const goldenBonus = b.isGolden ? 260 : 0;
      const score = b.x + b.vx * 0.25 + threatBonus + goldenBonus;
      if (score > bestScore) {
        bestScore = score;
        primarySim = sim;
        targetBall = b;
      }
    }

    const horizonIdx = difficulty === 'chaos' ? 14 : difficulty === 'pro' ? 11 : 8;
    const lookPoint =
      primarySim.points[Math.min(horizonIdx, primarySim.points.length - 1)] ?? {
        t: 0.2,
        x: targetBall.x,
        y: targetBall.y,
        vx: targetBall.vx,
        vy: targetBall.vy,
      };

    const isThreat = primarySim.goalCrossT !== null || targetBall.x > WORLD_WIDTH * 0.66;

    // 1. Directional Lean Optimization (Minimizing intercept error + preventing own-goals)
    let lean: -1 | 0 | 1 = 0;
    if (isThreat) {
      // Keeper aligns between ball & Red goal mouth; Striker falls behind ball
      const desiredKeeperX = clamp(lookPoint.x + 28, WORLD_WIDTH * 0.65, PITCH_RIGHT - 42);
      const err = desiredKeeperX - keeper.x;
      if (Math.abs(err) > 14) lean = err > 0 ? 1 : -1;
    } else if (
      this.orbs.length > 0 &&
      difficulty !== 'casual' &&
      Math.abs(this.orbs[0].x - striker.x) < 175
    ) {
      // Grab Chaos Orb
      const err = this.orbs[0].x - striker.x;
      if (Math.abs(err) > 14) lean = err > 0 ? 1 : -1;
    } else {
      // Position behind ball so forward kick vector points at Blue's goal
      const strikeOffset = difficulty === 'chaos' ? 32 : 38;
      const desiredStrikerX = clamp(
        lookPoint.x + strikeOffset,
        PITCH_LEFT + 115,
        PITCH_RIGHT - 95
      );
      const err = desiredStrikerX - striker.x;
      if (Math.abs(err) > 14) lean = err > 0 ? 1 : -1;
    }

    // 2. Real Physics Intercept Jump Evaluation
    let shouldJump = false;
    const reactionCadence =
      difficulty === 'chaos' ? 0.12 : difficulty === 'pro' ? 0.21 : 0.36;

    if (this.aiRedJumpCooldown <= 0) {
      const minWindow = difficulty === 'chaos' ? 0.04 : 0.08;
      const maxWindow = difficulty === 'chaos' ? 0.42 : difficulty === 'pro' ? 0.34 : 0.26;

      if (
        this.willJumpInterceptBall(keeper, primarySim.points, minWindow, maxWindow, true) ||
        this.willJumpInterceptBall(striker, primarySim.points, minWindow, maxWindow, isThreat)
      ) {
        shouldJump = true;
      } else if (
        targetBall.y < GROUND_Y - 110 &&
        Math.hypot(targetBall.x - striker.x, targetBall.y - striker.y) < 108 &&
        targetBall.x <= striker.x + 20
      ) {
        // Mid-air volley follow-up
        shouldJump = true;
      }

      if (shouldJump) {
        this.aiRedJumpCooldown = reactionCadence * (0.8 + Math.random() * 0.4);
      }
    }

    // 3. Tactical Power-Up Activation Decision
    let abilityJustPressed = false;
    if (this.redAbilityCharge >= 100 && difficulty !== 'casual') {
      const ab = this.getTeamActiveAbility('red').abilityId;
      if (
        (ab === 'titan_anchor' || ab === 'goal_shield') &&
        (primarySim.goalCrossT !== null || targetBall.x > WORLD_WIDTH * 0.72)
      ) {
        abilityJustPressed = true;
      } else if (
        (ab === 'rocket_volley' || ab === 'magnet_boot' || ab === 'dash_surge') &&
        Math.hypot(targetBall.x - striker.x, targetBall.y - striker.y) < 170 &&
        targetBall.x < striker.x + 15
      ) {
        abilityJustPressed = true;
      } else if (
        ab === 'sky_leap' &&
        targetBall.y < GROUND_Y - 120 &&
        Math.abs(targetBall.x - striker.x) < 110
      ) {
        abilityJustPressed = true;
      } else if (
        (ab === 'cryo_pulse' || ab === 'golden_strike' || ab === 'overdrive_nova' || ab === 'hammer_header') &&
        this.roundElapsed > 2.2
      ) {
        abilityJustPressed = true;
      }
    }

    return {
      jumpHeld: shouldJump,
      jumpJustPressed: shouldJump,
      lean,
      abilityJustPressed,
    };
  }

  private stepSimulation(
    dt: number,
    blueInput: TeamInput,
    redInput: TeamInput
  ): void {
    const subSteps = 4;
    const subDt = dt / subSteps;

    for (const p of this.players) {
      const input = p.team === 'blue' ? blueInput : redInput;
      if (input.jumpJustPressed) {
        p.jumpBufferTimer = 0.12;
      } else {
        p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
      }
    }

    for (let step = 0; step < subSteps; step++) {
      this.stepPlayers(subDt, blueInput, redInput);
      this.stepBalls(subDt);
      this.resolvePlayerPlayerCollisions();
      this.resolveBallBallCollisions();
      this.resolveBallPlayerCollisions();
      this.resolveBallArenaCollisions();
      this.resolveOrbPickups();
      this.stepNet(this.leftNet, subDt);
      this.stepNet(this.rightNet, subDt);

      if (this.phase === 'PLAYING') {
        const scored = this.checkGoal();
        if (scored) break;
      }
    }

    for (const b of this.balls) {
      const speed = Math.hypot(b.vx, b.vy);
      if (speed > 430) {
        b.trail.push({ x: b.x, y: b.y, alpha: 0.85, speed });
        if (b.trail.length > 14) {
          b.trail.shift();
        }
      }
      for (let i = b.trail.length - 1; i >= 0; i--) {
        b.trail[i].alpha -= dt * 3.4;
        if (b.trail[i].alpha <= 0) {
          b.trail.splice(i, 1);
        }
      }
    }
  }

  private stepPlayers(dt: number, blueInput: TeamInput, redInput: TeamInput): void {
    const g = this.mutator.gravity;

    for (const p of this.players) {
      const input = p.team === 'blue' ? blueInput : redInput;
      const isFrozen =
        this.activePowerup?.type === 'freeze' && this.activePowerup.owner !== p.team;
      const hasMagnet =
        (this.activePowerup?.type === 'magnet' || this.activePowerup?.type === 'magnet_boot') &&
        this.activePowerup.owner === p.team;

      const friction = isFrozen ? 0.99 : this.mutator.groundFriction;
      const swayOffset = Math.sin(this.time * 4.4 + (p.role === 'keeper' ? 0 : 1.7)) * 0.14;
      const targetLean = input.lean !== 0 ? input.lean * 0.28 : swayOffset;

      const springK = p.grounded ? 56 : 26;
      const damping = p.grounded ? 8.8 : 5.2;
      const torque = -springK * (p.angle - targetLean) - damping * p.omega;
      p.omega += torque * dt;
      p.angle = clamp(p.angle + p.omega * dt, -1.35, 1.35);

      if (input.lean !== 0) {
        if (p.grounded) {
          const baseWalk = (this.mutator.id === 'beach_volley' ? 215 : 275) * p.profile.speedMult;
          const targetWalkSpeed = isFrozen ? baseWalk * 0.55 : baseWalk;
          const desiredVx = input.lean * targetWalkSpeed;
          const traction = isFrozen || this.mutator.id === 'ice_rink' ? 3.2 : 12.0;
          if (input.lean > 0 && p.vx < desiredVx) {
            p.vx = Math.min(
              desiredVx,
              p.vx + (desiredVx - p.vx) * Math.min(1, traction * dt) + 380 * dt
            );
          } else if (input.lean < 0 && p.vx > desiredVx) {
            p.vx = Math.max(
              desiredVx,
              p.vx + (desiredVx - p.vx) * Math.min(1, traction * dt) - 380 * dt
            );
          }
        } else {
          p.vx = clamp(p.vx + input.lean * 460 * p.profile.speedMult * dt, -460, 460);
        }
      }

      if (hasMagnet) {
        const parts = this.getPlayerParts(p);
        for (const b of this.balls) {
          const dx = parts.foot.x - b.x;
          const dy = parts.foot.y - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 10 && dist < 245) {
            const pull = (1 - dist / 245) * 880;
            b.vx += (dx / dist) * pull * dt;
            b.vy += (dy / dist) * pull * dt;
          }
        }
      }

      if (p.grounded) {
        p.coyoteTimer = 0.095;
      } else {
        p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
      }

      if (p.jumpBufferTimer > 0) {
        p.jumpBufferTimer = 0;
        p.kickTimer = 0.22;
        p.legOmega = 24;

        if (p.coyoteTimer > 0) {
          p.coyoteTimer = 0;
          p.grounded = false;
          const jumpScale =
            (p.role === 'keeper' ? 1.03 : 1.0) * p.profile.jumpMult * (isFrozen ? 0.85 : 1.0);
          p.vy = -this.mutator.jumpPower * jumpScale * (0.95 + Math.random() * 0.1);

          const leanImpulse =
            input.lean !== 0
              ? input.lean * 220 * p.profile.speedMult
              : Math.sin(p.angle) * 320 + p.facing * 95;
          p.vx = clamp(p.vx + leanImpulse, -460, 460);
          p.omega += -p.facing * 3.4;

          p.squashX = 0.82;
          p.squashY = 1.22;

          if (this.phase === 'PLAYING') {
            soundEngine.playJump();
          }
          this.spawnDustBurst(p.x, GROUND_Y - 2, 6, this.mutator.turfPrimary);
        } else {
          p.omega += -p.facing * 4.5;
        }
      }

      if (p.kickTimer > 0) {
        p.kickTimer = Math.max(0, p.kickTimer - dt);
        p.legAngle = clamp(p.legAngle + p.legOmega * dt, -0.35, 1.48);
      } else {
        const legTorque = -52 * p.legAngle - 9.5 * p.legOmega;
        p.legOmega += legTorque * dt;
        p.legAngle = clamp(p.legAngle + p.legOmega * dt, -0.45, 1.48);
      }

      const headTorque = -68 * p.headBobAngle - 6.5 * p.headBobOmega;
      p.headBobOmega += headTorque * dt;
      p.headBobAngle = clamp(p.headBobAngle + p.headBobOmega * dt, -0.8, 0.8);

      p.vy += g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const footRestY = GROUND_Y - 44;
      if (p.y >= footRestY) {
        if (!p.grounded && p.vy > 180) {
          p.squashX = 1.24;
          p.squashY = 0.78;
          this.spawnDustBurst(p.x, GROUND_Y - 2, 5, this.mutator.turfPrimary);
          if (Math.abs(p.vx) > 140) {
            this.addSkidMark(p.x, 22);
          }
        }
        p.y = footRestY;
        p.vy = 0;
        p.grounded = true;
        if (input.lean === 0 || Math.sign(p.vx) !== input.lean) {
          p.vx *= Math.pow(friction, dt * 60);
        } else {
          p.vx *= Math.pow(0.97, dt * 60);
        }
      } else {
        p.grounded = false;
        p.vx *= Math.pow(0.992, dt * 60);
      }

      const minX = PITCH_LEFT - 18;
      const maxX = PITCH_RIGHT + 18;
      if (p.x < minX) {
        p.x = minX;
        p.vx = Math.abs(p.vx) * 0.45;
      } else if (p.x > maxX) {
        p.x = maxX;
        p.vx = -Math.abs(p.vx) * 0.45;
      }

      p.squashX += (1 - p.squashX) * Math.min(1, dt * 14);
      p.squashY += (1 - p.squashY) * Math.min(1, dt * 14);
      p.hitFlash = Math.max(0, p.hitFlash - dt * 5);
    }
  }

  private stepBalls(dt: number): void {
    const g = this.mutator.gravity;
    for (const b of this.balls) {
      const magnusFactor = 0.00032;
      const ax = b.omega * b.vy * magnusFactor;
      const ay = g - b.omega * b.vx * magnusFactor;

      b.vx += ax * dt;
      b.vy += ay * dt;

      const dragPow = Math.pow(b.drag, dt * 60);
      b.vx *= dragPow;
      b.vy *= dragPow;
      b.omega *= Math.pow(0.99, dt * 60);

      const speed = Math.hypot(b.vx, b.vy);
      const maxSpeed = 1650;
      if (speed > maxSpeed) {
        const scale = maxSpeed / speed;
        b.vx *= scale;
        b.vy *= scale;
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.omega * dt;

      b.squashX += (1 - b.squashX) * Math.min(1, dt * 14);
      b.squashY += (1 - b.squashY) * Math.min(1, dt * 14);
      b.hitFlash = Math.max(0, b.hitFlash - dt * 6);
    }
  }

  private resolveBallBallCollisions(): void {
    for (let i = 0; i < this.balls.length; i++) {
      for (let j = i + 1; j < this.balls.length; j++) {
        const a = this.balls[i];
        const b = this.balls[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = a.r + b.r;
        if (dist > 0.001 && dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minDist - dist;
          const totalMass = a.mass + b.mass;
          a.x -= nx * overlap * (b.mass / totalMass);
          a.y -= ny * overlap * (b.mass / totalMass);
          b.x += nx * overlap * (a.mass / totalMass);
          b.y += ny * overlap * (a.mass / totalMass);

          const relVx = b.vx - a.vx;
          const relVy = b.vy - a.vy;
          const vn = relVx * nx + relVy * ny;
          if (vn < 0) {
            const e = 0.9;
            const imp = (-(1 + e) * vn) / (1 / a.mass + 1 / b.mass);
            a.vx -= (imp / a.mass) * nx;
            a.vy -= (imp / a.mass) * ny;
            b.vx += (imp / b.mass) * nx;
            b.vy += (imp / b.mass) * ny;

            if (Math.abs(vn) > 160 && this.phase === 'PLAYING') {
              this.triggerImpactJuice((a.x + b.x) / 2, (a.y + b.y) / 2, 0.7, '#fbbf24', true);
              soundEngine.playBounce(Math.abs(vn));
            }
          }
        }
      }
    }
  }

  private resolvePlayerPlayerCollisions(): void {
    for (let i = 0; i < this.players.length; i++) {
      for (let j = i + 1; j < this.players.length; j++) {
        const a = this.players[i];
        const b = this.players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = 36;
        if (dist > 0.001 && dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) * 0.5;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;

          const relVx = b.vx - a.vx;
          const relVy = b.vy - a.vy;
          const sepVel = relVx * nx + relVy * ny;
          if (sepVel < 0) {
            const imp = -sepVel * 0.55;
            a.vx -= nx * imp;
            a.vy -= ny * imp;
            b.vx += nx * imp;
            b.vy += ny * imp;
          }
        }
      }
    }
  }

  public getPlayerParts(p: PlayerEntity): {
    head: { x: number; y: number; r: number };
    torso: { x: number; y: number; r: number };
    foot: { x: number; y: number; r: number };
    hip: { x: number; y: number };
  } {
    const cos = Math.cos(p.angle);
    const sin = Math.sin(p.angle);
    const localToWorld = (lx: number, ly: number) => ({
      x: p.x + lx * cos - ly * sin,
      y: p.y + lx * sin + ly * cos,
    });

    const titanScale =
      this.activePowerup?.type === 'titan_anchor' &&
      this.activePowerup.owner === p.team &&
      p.role === 'keeper'
        ? 1.28
        : 1.0;

    const hammerHeadScale =
      this.activePowerup?.type === 'hammer_header' && this.activePowerup.owner === p.team
        ? 1.38
        : 1.0;

    const headCenter = localToWorld(
      Math.sin(p.headBobAngle) * 6,
      -34 * p.squashY
    );
    const torsoCenter = localToWorld(0, -2);
    const hip = localToWorld(0, 14);

    const kickTotalAngle = p.angle - p.facing * p.legAngle;
    const footX = hip.x - Math.sin(kickTotalAngle) * 30;
    const footY = hip.y + Math.cos(kickTotalAngle) * 30;

    return {
      head: {
        x: headCenter.x,
        y: headCenter.y,
        r: 17 * this.mutator.headScale * p.profile.headScaleMult * hammerHeadScale,
      },
      torso: { x: torsoCenter.x, y: torsoCenter.y, r: 17 * titanScale },
      foot: { x: footX, y: footY, r: 14 * titanScale },
      hip,
    };
  }

  private addCharge(team: TeamSide, overdriveAmt: number, abilityAmt: number): void {
    if (this.phase !== 'PLAYING') return;
    if (team === 'blue') {
      this.blueOverdrive = Math.min(100, this.blueOverdrive + overdriveAmt);
      this.blueAbilityCharge = Math.min(100, this.blueAbilityCharge + abilityAmt);
    } else {
      this.redOverdrive = Math.min(100, this.redOverdrive + overdriveAmt);
      this.redAbilityCharge = Math.min(100, this.redAbilityCharge + abilityAmt);
    }
  }

  private resolveBallPlayerCollisions(): void {
    for (const b of this.balls) {
      for (const p of this.players) {
        const parts = this.getPlayerParts(p);

        const checks: Array<{ part: 'foot' | 'head' | 'torso'; x: number; y: number; r: number }> = [
          { part: 'foot', ...parts.foot },
          { part: 'head', ...parts.head },
          { part: 'torso', ...parts.torso },
        ];

        for (const c of checks) {
          const dx = b.x - c.x;
          const dy = b.y - c.y;
          const dist = Math.hypot(dx, dy);
          const minDist = b.r + c.r;

          if (dist < minDist) {
            const nx = dist > 0.001 ? dx / dist : p.facing;
            const ny = dist > 0.001 ? dy / dist : -1;
            const overlap = minDist - dist;

            const playerMass = 2.6;
            const totalMass = b.mass + playerMass;
            b.x += nx * overlap * (playerMass / totalMass);
            b.y += ny * overlap * (playerMass / totalMass);
            p.x -= nx * overlap * (b.mass / totalMass) * 0.5;

            const relVx = b.vx - p.vx;
            const relVy = b.vy - p.vy;
            const velAlongNormal = relVx * nx + relVy * ny;

            const isActiveKick = c.part === 'foot' && p.kickTimer > 0.02;

            if (velAlongNormal < 0 || isActiveKick) {
              const restitution = c.part === 'head' ? 0.94 : 0.78;
              const jImpulse =
                velAlongNormal < 0
                  ? (-(1 + restitution) * velAlongNormal) / (1 / b.mass + 1 / playerMass)
                  : 0;

              b.vx += (jImpulse / b.mass) * nx;
              b.vy += (jImpulse / b.mass) * ny;
              p.vx -= (jImpulse / playerMass) * nx * 0.45;

              const teamCharge = p.team === 'blue' ? this.blueOverdrive : this.redOverdrive;
              const rocketFlag = p.team === 'blue' ? this.blueRocketReady : this.redRocketReady;
              const isOverdriveKick = isActiveKick && (teamCharge >= 100 || rocketFlag);

              if (isActiveKick) {
                const powerMult = (isOverdriveKick ? 1.44 : 1.0) * p.profile.kickMult;
                const kickStrength = (770 * powerMult) / Math.sqrt(b.mass);
                const kickDirX = p.facing * 0.84 + nx * 0.3;
                const kickDirY = -0.56 + ny * 0.25;
                const len = Math.hypot(kickDirX, kickDirY) || 1;
                b.vx = (kickDirX / len) * kickStrength + p.vx * 0.4;
                b.vy = (kickDirY / len) * kickStrength + Math.min(0, p.vy * 0.35);
                b.omega = p.facing * (isOverdriveKick ? 18 : 9 + Math.random() * 6);
                p.kickTimer = 0;

                if (b.mass > 1.8) {
                  p.vx -= p.facing * 240;
                  p.omega -= p.facing * 4.5;
                }

                const speedKmh = Math.round(Math.hypot(b.vx, b.vy) * 0.145);
                if (this.phase === 'PLAYING') {
                  if (speedKmh > this.stats.fastestShotKmh) {
                    this.stats.fastestShotKmh = speedKmh;
                  }
                  if (p.team === 'blue') this.stats.blueShots++;
                  else this.stats.redShots++;
                }

                if (isOverdriveKick) {
                  if (p.team === 'blue') {
                    if (rocketFlag) this.blueRocketReady = false;
                    else this.blueOverdrive = 0;
                  } else {
                    if (rocketFlag) this.redRocketReady = false;
                    else this.redOverdrive = 0;
                  }
                  this.triggerImpactJuice(b.x, b.y, 1.45, '#fbbf24', true);
                  if (this.phase === 'PLAYING') {
                    soundEngine.playOverdriveKick();
                    this.addCallout(
                      `${rocketFlag ? 'ROCKET' : 'OVERDRIVE'}! ${speedKmh} KM/H`,
                      b.x,
                      b.y - 38,
                      '#fbbf24',
                      1.05
                    );
                  }
                } else {
                  this.addCharge(p.team, 26, 12);
                  this.triggerImpactJuice(b.x, b.y, 1.05, p.kit.primary, true);
                  if (this.phase === 'PLAYING') {
                    if (this.kickSoundCooldown <= 0) {
                      soundEngine.playKick(1.0);
                      this.kickSoundCooldown = 0.08;
                    }
                    if (speedKmh > 114) {
                      this.addCallout(`${speedKmh} KM/H!`, b.x, b.y - 34, '#fbbf24', 0.85);
                    }
                  }
                }
              } else if (c.part === 'head') {
                const hasHammer =
                  this.activePowerup?.type === 'hammer_header' &&
                  this.activePowerup.owner === p.team;
                const hammerMult = hasHammer ? 1.45 : 1.0;
                const headerBoost =
                  (!p.grounded ? 390 : 230) * hammerMult / Math.sqrt(b.mass);
                b.vx += nx * headerBoost * 0.65 + p.facing * 120 * hammerMult;
                b.vy = Math.min(b.vy, -240) + ny * headerBoost * 0.5;
                b.omega += -nx * 5;
                p.headBobOmega += nx * 18;
                this.addCharge(p.team, 20, 10);

                const impactSpeed = Math.abs(velAlongNormal);
                if (impactSpeed > 260) {
                  this.triggerImpactJuice(b.x, b.y, 0.65, '#f8fafc', impactSpeed > 420);
                  if (this.phase === 'PLAYING' && this.kickSoundCooldown <= 0) {
                    soundEngine.playKick(0.65);
                    this.kickSoundCooldown = 0.09;
                  }
                  if ((!p.grounded || hasHammer) && impactSpeed > 360 && this.phase === 'PLAYING') {
                    this.addCallout(
                      hasHammer ? 'HAMMER HEADER!' : 'HEADER!',
                      b.x,
                      b.y - 32,
                      '#e2e8f0',
                      0.75
                    );
                  }
                }
              } else {
                this.addCharge(p.team, 10, 5);
                if (
                  Math.abs(velAlongNormal) > 220 &&
                  this.phase === 'PLAYING' &&
                  this.bounceSoundCooldown <= 0
                ) {
                  soundEngine.playBounce(Math.abs(velAlongNormal));
                  this.bounceSoundCooldown = 0.08;
                }
              }

              if (b.lastTouchTeam && b.lastTouchTeam !== p.team) {
                this.rallyCount += 1;
                this.currentVolleyCount = 1;
                if (this.rallyCount >= 5 && this.rallyCount % 3 === 0 && this.phase === 'PLAYING') {
                  this.addCharge('blue', 12, 8);
                  this.addCharge('red', 12, 8);
                  this.addCallout(`${this.rallyCount}x RALLY!`, WORLD_WIDTH / 2, 165, '#38bdf8', 0.85);
                }
              } else if (this.time - b.lastTouchTime > 0.25) {
                this.currentVolleyCount += 1;
                if (this.currentVolleyCount > this.stats.longestVolley) {
                  this.stats.longestVolley = this.currentVolleyCount;
                }
              }
              b.lastTouchTeam = p.team;
              b.lastTouchTime = this.time;

              b.hitFlash = 1;
              p.hitFlash = 0.7;
              b.squashAngle = Math.atan2(ny, nx);
              b.squashX = 0.78;
              b.squashY = 1.26;
            }
            break;
          }
        }
      }
    }
  }

  private resolveOrbPickups(): void {
    if (this.phase !== 'PLAYING' || this.orbs.length === 0) return;

    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const orb = this.orbs[i];
      let claimedBy: TeamSide | null = null;

      for (const b of this.balls) {
        if (Math.hypot(b.x - orb.x, b.y - orb.y) < b.r + orb.r) {
          claimedBy = b.lastTouchTeam ?? (b.vx >= 0 ? 'blue' : 'red');
          break;
        }
      }

      if (!claimedBy) {
        for (const p of this.players) {
          if (Math.hypot(p.x - orb.x, p.y - 10 - orb.y) < 34 + orb.r) {
            claimedBy = p.team;
            break;
          }
        }
      }

      if (claimedBy) {
        this.activateOrb(orb, claimedBy);
        this.orbs.splice(i, 1);
      }
    }
  }

  private activateOrb(orb: ChaosOrb, owner: TeamSide): void {
    soundEngine.playPowerup();
    const color = ORB_META[orb.type].color;
    this.spawnShockwave(orb.x, orb.y, 120, color, 4);
    this.addCallout(orb.label.toUpperCase() + '!', orb.x, orb.y - 24, color, 1.25);

    if (orb.type === 'golden_ball') {
      if (this.balls.length < 2) {
        const golden = this.createBall('golden-' + Math.round(this.time * 10), true);
        golden.x = orb.x;
        golden.y = orb.y;
        golden.vx = (owner === 'blue' ? 1 : -1) * (180 + Math.random() * 140);
        golden.vy = -260;
        golden.omega = (Math.random() - 0.5) * 10;
        this.balls.push(golden);
      }
      this.activePowerup = {
        type: 'golden_ball',
        owner,
        label: 'Golden Ball Active (+2 Goals)',
        remaining: 9,
        duration: 9,
      };
    } else {
      const duration = orb.type === 'freeze' ? 6.5 : 8.5;
      this.activePowerup = {
        type: orb.type,
        owner,
        label:
          orb.type === 'giant_goal'
            ? `${owner === 'blue' ? 'Red' : 'Blue'} Goal Expanded`
            : orb.type === 'magnet'
              ? `${owner === 'blue' ? 'Blue' : 'Red'} Magnet Boots`
              : `${owner === 'blue' ? 'Red' : 'Blue'} Team Frozen`,
        remaining: duration,
        duration,
      };
    }
    this.emitHud();
  }

  private resolveBallArenaCollisions(): void {
    for (const b of this.balls) {
      if (b.y + b.r > GROUND_Y) {
        const impactVy = Math.abs(b.vy);
        b.y = GROUND_Y - b.r;
        b.vy = -Math.abs(b.vy) * b.restitution;
        if (Math.abs(b.vy) < 42) b.vy = 0;

        const groundFric = this.mutator.groundFriction;
        b.vx *= Math.pow(groundFric, 0.25);
        b.omega = b.vx / b.r;

        if (impactVy > 150) {
          b.squashAngle = Math.PI / 2;
          b.squashX = 0.84;
          b.squashY = 1.18;
          this.spawnDustBurst(b.x, GROUND_Y - 2, 5, this.mutator.turfPrimary);
          if (this.phase === 'PLAYING' && this.bounceSoundCooldown <= 0) {
            soundEngine.playBounce(impactVy);
            this.bounceSoundCooldown = 0.07;
          }
        }
      }

      if (b.y - b.r < 24) {
        b.y = 24 + b.r;
        b.vy = Math.abs(b.vy) * b.restitution;
      }

      const leftTopY = GROUND_Y - this.leftGoalHeight;
      const rightTopY = GROUND_Y - this.rightGoalHeight;

      const posts = [
        { x: PITCH_LEFT, y: leftTopY, r: 9 },
        { x: PITCH_RIGHT, y: rightTopY, r: 9 },
        { x: PITCH_LEFT - GOAL_DEPTH, y: leftTopY + 8, r: 7 },
        { x: PITCH_RIGHT + GOAL_DEPTH, y: rightTopY + 8, r: 7 },
      ];

      for (const post of posts) {
        const dx = b.x - post.x;
        const dy = b.y - post.y;
        const dist = Math.hypot(dx, dy);
        const minDist = b.r + post.r;
        if (dist < minDist && dist > 0.001) {
          const nx = dx / dist;
          const ny = dy / dist;
          b.x = post.x + nx * minDist;
          b.y = post.y + ny * minDist;

          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) {
            b.vx -= (1 + 0.88) * vn * nx;
            b.vy -= (1 + 0.88) * vn * ny;
            b.omega += (nx * b.vy - ny * b.vx) * 0.015;

            if (Math.abs(vn) > 190) {
              this.triggerImpactJuice(post.x, post.y, 0.95, '#fbbf24', true);
              if (this.phase === 'PLAYING') {
                this.stats.crossbarHits += 1;
                soundEngine.playCrossbar(Math.abs(vn) / 650);
                this.addCallout('CLANG!', post.x, post.y - 26, '#fbbf24', 0.8);
              }
            }
          }
        }
      }

      const resolveRoof = (x1: number, x2: number, topY: number, isLeft: boolean) => {
        if (b.x > x1 && b.x < x2) {
          const t = (b.x - x1) / (x2 - x1);
          const roofY = topY + (isLeft ? (1 - t) * 8 : t * 8);
          if (b.y + b.r > roofY - 4 && b.y - b.r < roofY + 6 && b.vy > 0 && b.y < roofY) {
            b.y = roofY - 4 - b.r;
            b.vy = -Math.abs(b.vy) * 0.65;
          }
        }
      };
      resolveRoof(PITCH_LEFT - GOAL_DEPTH, PITCH_LEFT, leftTopY, true);
      resolveRoof(PITCH_RIGHT, PITCH_RIGHT + GOAL_DEPTH, rightTopY, false);

      if (b.x < WORLD_WIDTH / 2 && b.y < leftTopY - 6 && b.x - b.r < PITCH_LEFT) {
        b.x = PITCH_LEFT + b.r;
        b.vx = Math.abs(b.vx) * b.restitution;
      } else if (b.x >= WORLD_WIDTH / 2 && b.y < rightTopY - 6 && b.x + b.r > PITCH_RIGHT) {
        b.x = PITCH_RIGHT - b.r;
        b.vx = -Math.abs(b.vx) * b.restitution;
      }

      if (b.x < WORLD_WIDTH / 2 && b.y > leftTopY && b.x - b.r < PITCH_LEFT - GOAL_DEPTH + 4) {
        b.x = PITCH_LEFT - GOAL_DEPTH + 4 + b.r;
        b.vx = Math.abs(b.vx) * 0.25;
        b.vy *= 0.72;
        this.pushNet(this.leftNet, b.x - b.r, b.y, -380);
      } else if (
        b.x >= WORLD_WIDTH / 2 &&
        b.y > rightTopY &&
        b.x + b.r > PITCH_RIGHT + GOAL_DEPTH - 4
      ) {
        b.x = PITCH_RIGHT + GOAL_DEPTH - 4 - b.r;
        b.vx = -Math.abs(b.vx) * 0.25;
        b.vy *= 0.72;
        this.pushNet(this.rightNet, b.x + b.r, b.y, 380);
      }
    }
  }

  private pushNet(net: NetNode[], x: number, y: number, impulseX: number): void {
    for (const node of net) {
      if (node.pinned) continue;
      const dist = Math.hypot(node.x - x, node.y - y);
      if (dist < 72) {
        const falloff = 1 - dist / 72;
        node.vx += impulseX * falloff * 0.55;
        node.vy += (Math.random() - 0.5) * 140 * falloff;
      }
    }
  }

  private stepNet(net: NetNode[], dt: number): void {
    for (let i = 0; i < net.length; i++) {
      const n = net[i];
      if (n.pinned) continue;
      const fx = (n.restX - n.x) * 110;
      const fy = (n.restY - n.y) * 110;
      n.vx = (n.vx + fx * dt) * Math.pow(0.86, dt * 60);
      n.vy = (n.vy + fy * dt) * Math.pow(0.86, dt * 60);

      if (i > 0) {
        n.vx += (net[i - 1].x - n.x) * 14 * dt;
        n.vy += (net[i - 1].y - n.y) * 14 * dt;
      }
      if (i < net.length - 1) {
        n.vx += (net[i + 1].x - n.x) * 14 * dt;
        n.vy += (net[i + 1].y - n.y) * 14 * dt;
      }

      n.x += n.vx * dt;
      n.y += n.vy * dt;
    }
  }

  private checkGoal(): boolean {
    const leftTopY = GROUND_Y - this.leftGoalHeight;
    const rightTopY = GROUND_Y - this.rightGoalHeight;

    for (const b of this.balls) {
      let scorer: TeamSide | null = null;
      if (b.x < PITCH_LEFT - b.r * 0.42 && b.y > leftTopY + 4) {
        scorer = 'red';
        this.pushNet(this.leftNet, b.x, b.y, -460);
      } else if (b.x > PITCH_RIGHT + b.r * 0.42 && b.y > rightTopY + 4) {
        scorer = 'blue';
        this.pushNet(this.rightNet, b.x, b.y, 460);
      }

      if (!scorer) continue;

      const points = b.isGolden ? 2 : 1;
      if (scorer === 'blue') this.blueScore += points;
      else this.redScore += points;

      this.lastScorer = scorer;
      this.lastGoalPoints = points;
      const speedKmh = Math.round(Math.hypot(b.vx, b.vy) * 0.145);
      this.lastGoalSpeedKmh = speedKmh;
      if (speedKmh > this.stats.fastestShotKmh) {
        this.stats.fastestShotKmh = speedKmh;
      }

      this.isOwnGoal = b.lastTouchTeam !== null && b.lastTouchTeam !== scorer;
      const isVolleyGoal = b.y < GROUND_Y - 125;
      if (isVolleyGoal) {
        this.stats.airGoals += 1;
      }

      if (b.isGolden) {
        this.goalTypeLabel = 'GOLDEN GOAL +2!';
      } else if (this.isOwnGoal) {
        this.goalTypeLabel = 'OWN GOAL!';
      } else if (isVolleyGoal) {
        this.goalTypeLabel = 'TOP-BIN VOLLEY!';
      } else if (speedKmh > 105) {
        this.goalTypeLabel = `ROCKET ${speedKmh} KM/H!`;
      } else {
        this.goalTypeLabel = 'GOAL!';
      }

      if (scorer === 'blue') this.redOverdrive = Math.min(100, this.redOverdrive + 35);
      else this.blueOverdrive = Math.min(100, this.blueOverdrive + 35);

      this.phase = 'GOAL_CELEBRATION';
      this.goalTimer = 0;
      this.hitstopTimer = 0.085;
      this.shakeTime = 0.46;
      this.shakeMagnitude = 14;
      this.flashAlpha = 0.45;
      this.crowdExcitement = 1.0;

      this.spawnShockwave(
        scorer === 'blue' ? PITCH_RIGHT : PITCH_LEFT,
        b.y,
        215,
        b.isGolden ? '#fbbf24' : scorer === 'blue' ? this.blueKit.primary : this.redKit.primary,
        5.5
      );
      this.spawnGoalConfetti(scorer, b.isGolden);
      soundEngine.playGoal();
      this.emitHud();
      this.onGoalScored?.(scorer, this.getHudSnapshot());
      return true;
    }

    return false;
  }

  private triggerImpactJuice(
    x: number,
    y: number,
    intensity: number,
    color: string,
    withShockwave: boolean
  ): void {
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.032 * intensity);
    this.shakeTime = Math.max(this.shakeTime, 0.16 * intensity);
    this.shakeMagnitude = Math.max(this.shakeMagnitude, 7.5 * intensity);

    if (withShockwave) {
      this.spawnShockwave(x, y, 65 * intensity, color, 3);
    }

    const count = Math.round(10 * intensity);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (140 + Math.random() * 280) * intensity;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 60,
        size: 2.5 + Math.random() * 3.5,
        color,
        alpha: 1,
        life: 0,
        maxLife: 0.28 + Math.random() * 0.22,
        gravityScale: 0.4,
        shape: 'spark',
        rotation: a,
        vRot: (Math.random() - 0.5) * 10,
      });
    }
  }

  private spawnShockwave(
    x: number,
    y: number,
    maxRadius: number,
    color: string,
    lineWidth: number
  ): void {
    this.shockwaves.push({
      x,
      y,
      radius: 10,
      maxRadius,
      color,
      life: 0,
      maxLife: 0.34,
      lineWidth,
    });
  }

  private addSkidMark(x: number, width: number): void {
    this.skidMarks.push({
      x,
      width,
      alpha: 0.38,
      color: this.mutator.id === 'ice_rink' ? '#ffffff' : '#0f172a',
    });
    if (this.skidMarks.length > 24) {
      this.skidMarks.shift();
    }
  }

  private spawnDustBurst(x: number, y: number, count: number, turfColor: string): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 18,
        y,
        vx: (Math.random() - 0.5) * 115,
        vy: -32 - Math.random() * 88,
        size: 3 + Math.random() * 4.5,
        color: turfColor === '#bae6fd' ? '#e0f2fe' : '#e2e8f0',
        alpha: 0.6,
        life: 0,
        maxLife: 0.34 + Math.random() * 0.2,
        gravityScale: 0.15,
        shape: 'circle',
        rotation: 0,
        vRot: 0,
      });
    }
  }

  private spawnGoalConfetti(scorer: TeamSide, golden: boolean): void {
    const kit = scorer === 'blue' ? this.blueKit : this.redKit;
    const palette = golden
      ? ['#fbbf24', '#fef08a', '#f59e0b', '#ffffff']
      : [kit.primary, kit.trim, '#f8fafc', '#fbbf24'];
    const originX = scorer === 'blue' ? PITCH_RIGHT - 15 : PITCH_LEFT + 15;
    const goalH = scorer === 'blue' ? this.rightGoalHeight : this.leftGoalHeight;
    const originY = GROUND_Y - goalH * 0.5;

    for (let i = 0; i < 85; i++) {
      const angle = (scorer === 'blue' ? Math.PI : 0) + (Math.random() - 0.5) * 2.1;
      const spd = 200 + Math.random() * 560;
      this.particles.push({
        x: originX,
        y: originY,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 260,
        size: 5 + Math.random() * 6.5,
        color: palette[i % palette.length],
        alpha: 1,
        life: 0,
        maxLife: 1.3 + Math.random() * 0.75,
        gravityScale: 0.35,
        shape: 'rect',
        rotation: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 14,
      });
    }
  }

  private addCallout(
    text: string,
    x: number,
    y: number,
    color: string,
    maxLife: number
  ): void {
    this.callouts.push({
      text,
      x: clamp(x, 140, WORLD_WIDTH - 140),
      y: clamp(y, 90, GROUND_Y - 80),
      vy: -48,
      color,
      life: 0,
      maxLife,
    });
  }

  private updateParticles(dt: number): void {
    const g = 980;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += g * p.gravityScale * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.vRot * dt;
      p.alpha = 1 - p.life / p.maxLife;
    }
  }

  private updateShockwaves(dt: number): void {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const t = s.life / s.maxLife;
      const eased = 1 - Math.pow(1 - t, 3);
      s.radius = 10 + (s.maxRadius - 10) * eased;
    }
  }

  private updateSkidMarks(dt: number): void {
    for (let i = this.skidMarks.length - 1; i >= 0; i--) {
      this.skidMarks[i].alpha -= dt * 0.08;
      if (this.skidMarks[i].alpha <= 0) {
        this.skidMarks.splice(i, 1);
      }
    }
  }

  private updateCallouts(dt: number): void {
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life += dt;
      if (c.life >= c.maxLife) {
        this.callouts.splice(i, 1);
        continue;
      }
      c.y += c.vy * dt;
      c.vy *= 0.94;
    }
  }

  private updateAmbientParticles(dt: number): void {
    const mode = this.mutator.ambientParticle;
    if (mode === 'none') return;
    for (const a of this.ambientParticles) {
      if (mode === 'stars') {
        a.alpha = 0.25 + 0.55 * Math.abs(Math.sin(this.time * 1.8 + a.x));
        continue;
      }
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      if (a.y > GROUND_Y) {
        a.y = -10;
        a.x = Math.random() * WORLD_WIDTH;
      }
      if (a.x < 0) a.x = WORLD_WIDTH;
      if (a.x > WORLD_WIDTH) a.x = 0;
    }
  }
}
