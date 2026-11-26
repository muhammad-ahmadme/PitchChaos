import React from 'react';
import { Coins, Trophy } from 'lucide-react';
import { GamePhase, HudSnapshot, PlayMode } from '../game/types';
import { DeviceMode } from '../hooks/useDeviceMode';

export interface CareerMatchOutcome {
  coinsEarned: number;
  cupName?: string;
  stageName?: string;
  hasNextStage: boolean;
  isCupChampion: boolean;
  trophyAwarded: boolean;
  unlockedKitName?: string;
  unlockedPlayerName?: string;
}

interface ModalOverlaysProps {
  phase: GamePhase;
  mode: PlayMode;
  deviceMode: DeviceMode;
  hud: HudSnapshot;
  careerOutcome: CareerMatchOutcome | null;
  onResume: () => void;
  onRestart: () => void;
  onNextCupStage: () => void;
  onOpenCareerHub: () => void;
  onMainMenu: () => void;
}

export const ModalOverlays: React.FC<ModalOverlaysProps> = ({
  phase,
  mode,
  deviceMode,
  hud,
  careerOutcome,
  onResume,
  onRestart,
  onNextCupStage,
  onOpenCareerHub,
  onMainMenu,
}) => {
  if (phase !== 'PAUSED' && phase !== 'GAME_OVER') return null;

  const isGameOver = phase === 'GAME_OVER';
  const blueWon = hud.winner === 'blue';
  const winnerLabel = blueWon
    ? careerOutcome?.isCupChampion
      ? `${careerOutcome.cupName} Champions!`
      : 'Blue Team Wins'
    : mode === '2P'
      ? 'Red Team Wins'
      : `${hud.opponentLabel} Wins`;

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center p-6 bg-slate-950/80">
      <div className="w-full max-w-md rounded-xl bg-slate-900 border border-slate-800 p-6 md:p-8 shadow-2xl">
        {isGameOver ? (
          <>
            <div className="text-xs font-semibold text-slate-400 mb-1">
              {mode === 'career' && careerOutcome?.cupName
                ? `${careerOutcome.cupName} · ${careerOutcome.stageName}`
                : `Full Time · Round ${hud.roundNumber}`}
            </div>
            <h2
              className={`font-display font-extrabold italic text-4xl tracking-wide ${
                careerOutcome?.isCupChampion && blueWon
                  ? 'text-amber-300'
                  : blueWon
                    ? 'text-sky-400'
                    : 'text-rose-400'
              }`}
            >
              {winnerLabel}
            </h2>

            <div className="mt-5 flex items-center justify-between py-4 px-5 rounded-lg bg-slate-950 border border-slate-800">
              <div className="text-center">
                <div className="text-xs font-semibold text-sky-400">Blue</div>
                <div className="font-display font-extrabold text-4xl text-white tabular-nums">
                  {hud.blueScore}
                </div>
              </div>
              <div className="font-display font-bold text-2xl text-slate-500">–</div>
              <div className="text-center">
                <div className="text-xs font-semibold text-rose-400 truncate max-w-[140px]">
                  {hud.opponentLabel}
                </div>
                <div className="font-display font-extrabold text-4xl text-white tabular-nums">
                  {hud.redScore}
                </div>
              </div>
            </div>

            {careerOutcome && careerOutcome.coinsEarned > 0 && (
              <div className="mt-4 rounded-lg bg-amber-400/10 border border-amber-400/35 px-4 py-3 space-y-1">
                <div className="flex items-center justify-between text-sm font-bold text-amber-300 tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <Coins className="w-4 h-4" />
                    Match Rewards
                  </span>
                  <span>+{careerOutcome.coinsEarned} Coins</span>
                </div>
                {careerOutcome.trophyAwarded && (
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                    <Trophy className="w-3.5 h-3.5" />
                    <span>Cup Trophy Added to Club Cabinet!</span>
                  </div>
                )}
                {careerOutcome.unlockedKitName && (
                  <div className="text-xs text-slate-200">
                    Unlocked Kit: <strong className="text-white">{careerOutcome.unlockedKitName}</strong>
                  </div>
                )}
                {careerOutcome.unlockedPlayerName && (
                  <div className="text-xs text-slate-200">
                    Signed Free Agent:{' '}
                    <strong className="text-sky-300">{careerOutcome.unlockedPlayerName}</strong>
                  </div>
                )}
              </div>
            )}

            <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2.5 py-3 text-sm border-b border-slate-800">
              <div className="flex justify-between text-slate-300">
                <span>Blue Shots</span>
                <span className="font-semibold text-white tabular-nums">{hud.stats.blueShots}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>{mode === '2P' ? 'Red Shots' : 'CPU Shots'}</span>
                <span className="font-semibold text-white tabular-nums">{hud.stats.redShots}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Fastest Shot</span>
                <span className="font-semibold text-amber-400 tabular-nums">
                  {hud.stats.fastestShotKmh} km/h
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Crossbar Hits</span>
                <span className="font-semibold text-white tabular-nums">{hud.stats.crossbarHits}</span>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-3">
              {mode === 'career' ? (
                <>
                  {blueWon && careerOutcome?.hasNextStage ? (
                    <button
                      type="button"
                      onClick={onNextCupStage}
                      className="flex-1 py-2.5 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Next Cup Match
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onOpenCareerHub}
                      className="flex-1 py-2.5 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Career Hub
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onMainMenu}
                    className="py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Main Menu
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onRestart}
                    className="flex-1 py-2.5 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {mode === '2P' ? 'Shuffle & Rematch' : 'Play Again'}
                  </button>
                  <button
                    type="button"
                    onClick={onMainMenu}
                    className="py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Main Menu
                  </button>
                </>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="text-xs font-semibold text-slate-400 mb-1">
              {hud.mutator.name} · Round {hud.roundNumber}
            </div>
            <h2 className="font-display font-extrabold text-3xl text-white tracking-wide">
              Match Paused
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              {deviceMode === 'mobile'
                ? mode === '2P'
                  ? 'Left pad controls Blue (move, kick & power-up). Right pad controls Red.'
                  : 'Use bottom-left ◀ ▶ to move, and bottom-right buttons to jump/kick and activate Power-Ups.'
                : mode === '2P'
                  ? 'Blue: A / D Move, W Kick, S Power-Up. Red: ← / → Move, ↑ Kick, ↓ Power-Up.'
                  : 'Move: A / D or ← / →. Jump & Kick: W / Space / ↑. Activate Power-Up: S / E / ↓.'}
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onResume}
                className="w-full py-2.5 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
              >
                Resume Match
              </button>
              {mode === 'career' ? (
                <button
                  type="button"
                  onClick={onOpenCareerHub}
                  className="w-full py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm transition-colors cursor-pointer"
                >
                  Abandon to Career Hub
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onRestart}
                  className="w-full py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm transition-colors cursor-pointer"
                >
                  {mode === '2P' ? 'Shuffle & Restart' : 'Restart Match'}
                </button>
              )}
              <button
                type="button"
                onClick={onMainMenu}
                className="w-full py-2.5 px-4 rounded-lg bg-transparent border border-slate-700 hover:bg-slate-800 text-slate-300 font-semibold text-sm transition-colors cursor-pointer"
              >
                Main Menu
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
