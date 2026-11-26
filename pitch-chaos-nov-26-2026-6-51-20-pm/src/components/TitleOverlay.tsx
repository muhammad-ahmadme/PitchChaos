import React, { useState } from 'react';
import { Coins, Shuffle, Trophy, Volume2, VolumeX } from 'lucide-react';
import { CUPS_CATALOG, getCupById, getKitById, getPlayerById } from '../game/catalog';
import {
  CareerProfile,
  CpuDifficulty,
  MatchConfig,
  PlayMode,
  TwistMode,
} from '../game/types';
import { DeviceMode } from '../hooks/useDeviceMode';

interface TitleOverlayProps {
  config: MatchConfig;
  profile: CareerProfile;
  deviceMode: DeviceMode;
  muted: boolean;
  onChangeConfig: (next: MatchConfig) => void;
  onStart: () => void;
  onOpenCareerHub: () => void;
  onToggleMute: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  config,
  profile,
  deviceMode,
  muted,
  onChangeConfig,
  onStart,
  onOpenCareerHub,
  onToggleMute,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const updateMode = (mode: PlayMode) => onChangeConfig({ ...config, mode });
  const updateDifficulty = (difficulty: CpuDifficulty) =>
    onChangeConfig({ ...config, difficulty });
  const updateTwist = (twistMode: TwistMode) =>
    onChangeConfig({ ...config, twistMode });
  const updateTarget = (targetScore: 3 | 5 | 7) =>
    onChangeConfig({ ...config, targetScore });

  const equippedStriker = getPlayerById(profile.selectedStrikerId);
  const equippedKeeper = getPlayerById(profile.selectedKeeperId);
  const equippedKit = getKitById(profile.selectedKitId);
  const activeAbility =
    profile.selectedPowerupRole === 'keeper' ? equippedKeeper : equippedStriker;
  const activeCup = profile.activeCupId ? getCupById(profile.activeCupId) : null;

  return (
    <div className="absolute inset-0 z-10 overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950">
      {!imgFailed && (
        <img
          src="/src/assets/images/stadium_title_backdrop_1795703448365.jpg"
          alt="Floodlit championship soccer stadium at night"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
      )}

      <div className="relative z-10 w-full h-full flex flex-col justify-between p-5 sm:p-6 md:p-10 bg-gradient-to-r from-slate-950/95 via-slate-950/80 to-slate-950/25">
        {/* Top utility & career summary row */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium text-slate-300 tabular-nums">
            <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
              <Coins className="w-3.5 h-3.5" />
              {profile.coins} Coins
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="inline-flex items-center gap-1 text-sky-300 font-semibold">
              <Trophy className="w-3.5 h-3.5" />
              {profile.earnedTrophyIds.length}/{CUPS_CATALOG.length} Trophies
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>{profile.careerWins} Career Wins</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>
              2P: {profile.blue2PWins}–{profile.red2PWins}
            </span>
            {profile.fastestShotKmh > 0 && (
              <>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="text-amber-300">{profile.fastestShotKmh} km/h Record</span>
              </>
            )}
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="text-slate-400">
              {deviceMode === 'mobile' ? 'Touch Controls' : 'Keyboard Controls'}
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-slate-900/90 border border-slate-700/70 text-slate-200 hover:bg-slate-800 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 cursor-pointer shrink-0"
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
        </div>

        {/* Main Title Lockup & Match Setup */}
        <div className="max-w-xl my-auto">
          <div className="mb-5">
            <svg
              viewBox="0 0 430 112"
              className="w-full max-w-[390px] h-auto overflow-visible"
              role="img"
              aria-label="Pitch Chaos Arcade Soccer"
            >
              <g transform="translate(4, 12)">
                <rect
                  x="0"
                  y="6"
                  width="68"
                  height="76"
                  rx="10"
                  fill="#0f172a"
                  stroke="#fbbf24"
                  strokeWidth="3"
                />
                <path
                  d="M12 44 H56 M34 16 V72"
                  stroke="#334155"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle cx="20" cy="44" r="7" fill="#38bdf8" />
                <circle cx="48" cy="44" r="7" fill="#fb7185" />
                <circle
                  cx="34"
                  cy="44"
                  r="11"
                  fill="#f8fafc"
                  stroke="#0f172a"
                  strokeWidth="2.5"
                />
              </g>

              <text
                x="88"
                y="56"
                fill="#f8fafc"
                fontFamily="'Barlow Condensed', sans-serif"
                fontWeight="800"
                fontStyle="italic"
                fontSize="58"
                letterSpacing="1"
              >
                PITCH
              </text>
              <text
                x="220"
                y="56"
                fill="#fbbf24"
                fontFamily="'Barlow Condensed', sans-serif"
                fontWeight="800"
                fontStyle="italic"
                fontSize="58"
                letterSpacing="1"
              >
                CHAOS
              </text>
              <text
                x="90"
                y="86"
                fill="#cbd5e1"
                fontFamily="'Plus Jakarta Sans', sans-serif"
                fontWeight="600"
                fontSize="14.5"
                letterSpacing="0.3"
              >
                Physics ragdoll soccer · Career Cups, AI &amp; 2P Chaos
              </text>
            </svg>
          </div>

          {/* Match Configuration Controls */}
          <div className="space-y-3.5 mb-6">
            <div className="flex flex-wrap items-center gap-3">
              <span className="w-24 text-xs font-semibold text-slate-300">Match Mode</span>
              <div className="inline-flex flex-wrap p-1 rounded-lg bg-slate-900/95 border border-slate-800">
                <button
                  type="button"
                  onClick={() => updateMode('career')}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    config.mode === 'career'
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Career Cup (1P)
                </button>
                <button
                  type="button"
                  onClick={() => updateMode('1P')}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    config.mode === '1P'
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Quick CPU (1P)
                </button>
                <button
                  type="button"
                  onClick={() => updateMode('2P')}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    config.mode === '2P'
                      ? 'bg-rose-500 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  2P vs Friend
                </button>
              </div>
            </div>

            {config.mode === 'career' ? (
              <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-4 space-y-2 max-w-md">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Club Squad</span>
                  <span className="font-semibold text-white">
                    {equippedKeeper.nickname} &amp; {equippedStriker.nickname} · {equippedKit.name}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Team Power-Up</span>
                  <span className="font-semibold text-amber-300">{activeAbility.abilityName}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Cup Status</span>
                  <span className="font-semibold text-sky-300">
                    {activeCup
                      ? `${activeCup.name} (${activeCup.stages[profile.activeCupStage]?.stageName ?? 'Next'})`
                      : 'Select a Trophy Cup in Career Hub'}
                  </span>
                </div>
              </div>
            ) : (
              <>
                {config.mode === '1P' && (
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="w-24 text-xs font-semibold text-slate-300">CPU Skill</span>
                    <div className="inline-flex p-1 rounded-lg bg-slate-900/95 border border-slate-800">
                      {(['casual', 'pro', 'chaos'] as CpuDifficulty[]).map((diff) => (
                        <button
                          key={diff}
                          type="button"
                          onClick={() => updateDifficulty(diff)}
                          className={`px-3.5 py-2 text-xs font-semibold rounded-md capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            config.difficulty === diff
                              ? 'bg-slate-100 text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {diff}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {config.mode === '2P' && (
                  <div className="flex items-center gap-2 text-xs font-medium text-rose-300/95">
                    <Shuffle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Players, kits &amp; signature Power-Ups randomly shuffle every match
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <span className="w-24 text-xs font-semibold text-slate-300">Arena Rules</span>
                  <div className="inline-flex p-1 rounded-lg bg-slate-900/95 border border-slate-800">
                    <button
                      type="button"
                      onClick={() => updateTwist('random')}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        config.twistMode === 'random'
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Random Rounds
                    </button>
                    <button
                      type="button"
                      onClick={() => updateTwist('classic')}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        config.twistMode === 'classic'
                          ? 'bg-slate-100 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Classic Turf
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <span className="w-24 text-xs font-semibold text-slate-300">First To</span>
                  <div className="inline-flex p-1 rounded-lg bg-slate-900/95 border border-slate-800">
                    {([3, 5, 7] as const).map((goals) => (
                      <button
                        key={goals}
                        type="button"
                        onClick={() => updateTarget(goals)}
                        className={`px-3.5 py-2 text-xs font-semibold rounded-md tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          config.targetScore === goals
                            ? 'bg-slate-100 text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {goals} Goals
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {config.mode === 'career' ? (
              <button
                type="button"
                onClick={onOpenCareerHub}
                className="px-7 py-3.5 rounded-lg bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 font-display font-extrabold text-2xl tracking-wide transition-transform focus-visible:outline-2 focus-visible:outline-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Career Hub
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onStart}
                  className="px-8 py-3.5 rounded-lg bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 font-display font-extrabold text-2xl tracking-wide transition-transform focus-visible:outline-2 focus-visible:outline-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {config.mode === '2P' ? 'Shuffle & Kick Off' : 'Kick Off'}
                </button>
                <button
                  type="button"
                  onClick={onOpenCareerHub}
                  className="px-5 py-3.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-slate-100 font-display font-bold text-lg tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Locker &amp; Cups
                </button>
              </>
            )}

            {deviceMode === 'pc' && config.mode !== 'career' && (
              <span className="text-xs font-medium text-slate-300">
                Press Enter or Space
              </span>
            )}
          </div>
        </div>

        {/* Adaptive single-line control hint */}
        <div className="text-xs font-medium text-slate-300">
          {deviceMode === 'mobile'
            ? config.mode === '2P'
              ? 'Touch Controls · Left Pad: Blue ◀ ▶ Kick & Power-Up · Right Pad: Red ◀ ▶ Kick & Power-Up'
              : 'Touch Controls · Left Pad: Move ◀ ▶ · Right Pad: Jump/Kick & Power-Up'
            : config.mode === '2P'
              ? 'Blue: A / D Move, W Kick, S Power-Up · Red: ← / → Move, ↑ Kick, ↓ Power-Up · P Pause · M Mute'
              : 'A / D or ← / → Move · W / Space / ↑ Kick · S / E / ↓ Power-Up · P Pause · M Mute'}
        </div>
      </div>
    </div>
  );
};
