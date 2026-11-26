import React, { useState } from 'react';
import { ArrowLeft, Check, Coins, Lock, Shield, Sparkles, Trophy, Zap } from 'lucide-react';
import {
  CUPS_CATALOG,
  KITS_CATALOG,
  PLAYERS_CATALOG,
  getKitById,
  getPlayerById,
} from '../game/catalog';
import { MUTATORS } from '../game/mutators';
import { CareerProfile, CupSpec, KitSpec, PlayerProfile } from '../game/types';

interface CareerHubProps {
  profile: CareerProfile;
  onBack: () => void;
  onStartCupStage: (cupId: string, stageIndex: number) => void;
  onUnlockPlayer: (player: PlayerProfile) => void;
  onEquipPlayer: (player: PlayerProfile) => void;
  onSetPowerupRole: (role: 'striker' | 'keeper') => void;
  onUnlockKit: (kit: KitSpec) => void;
  onEquipKit: (kitId: string) => void;
}

type HubTab = 'cups' | 'squad' | 'kits';

const TROPHY_PALETTE: Record<CupSpec['trophyTier'], { fill: string; stroke: string; label: string }> = {
  bronze: { fill: '#d97706', stroke: '#fde68a', label: 'Bronze Tier' },
  silver: { fill: '#94a3b8', stroke: '#f8fafc', label: 'Silver Tier' },
  gold: { fill: '#fbbf24', stroke: '#fef9c3', label: 'Gold Tier' },
  diamond: { fill: '#38bdf8', stroke: '#e0f2fe', label: 'Diamond Tier' },
};

const TrophySvg: React.FC<{ tier: CupSpec['trophyTier']; earned: boolean }> = ({
  tier,
  earned,
}) => {
  const pal = TROPHY_PALETTE[tier];
  return (
    <svg
      viewBox="0 0 64 64"
      className={`w-12 h-12 shrink-0 ${earned ? '' : 'opacity-35 grayscale'}`}
      aria-hidden="true"
    >
      <path
        d="M18 12 H46 V24 C46 34 39 40 32 42 C25 40 18 34 18 24 Z"
        fill={pal.fill}
        stroke={pal.stroke}
        strokeWidth="2.5"
      />
      <path
        d="M18 16 H10 C10 26 14 30 18 30 M46 16 H54 C54 26 50 30 46 30"
        fill="none"
        stroke={pal.stroke}
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <rect x="29" y="41" width="6" height="9" fill={pal.fill} />
      <rect
        x="20"
        y="50"
        width="24"
        height="7"
        rx="2"
        fill="#1e293b"
        stroke={pal.stroke}
        strokeWidth="2"
      />
    </svg>
  );
};

const KitPreviewSvg: React.FC<{ kit: KitSpec }> = ({ kit }) => (
  <svg viewBox="0 0 72 72" className="w-14 h-14 shrink-0" aria-hidden="true">
    <path
      d="M22 14 L10 22 L15 34 L22 30 V52 H50 V30 L57 34 L62 22 L50 14 L42 18 C38 20 34 20 30 18 Z"
      fill={kit.primary}
      stroke="#0f172a"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    <path d="M22 14 L22 52 H29 V17 Z" fill={kit.secondary} />
    <path d="M30 18 Q36 22 42 18" fill="none" stroke={kit.trim} strokeWidth="3" />
    <rect x="23" y="54" width="26" height="10" rx="2" fill={kit.shorts} stroke="#0f172a" strokeWidth="2" />
    <circle cx="56" cy="59" r="5" fill={kit.boot} stroke="#0f172a" strokeWidth="1.5" />
  </svg>
);

const PlayerBustSvg: React.FC<{ player: PlayerProfile; kit: KitSpec }> = ({ player, kit }) => (
  <svg viewBox="0 0 64 64" className="w-12 h-12 shrink-0" aria-hidden="true">
    <rect x="14" y="42" width="36" height="18" rx="6" fill={kit.primary} stroke="#0f172a" strokeWidth="2" />
    <rect x="14" y="42" width="10" height="18" rx="3" fill={kit.secondary} />
    {player.hairStyle === 'afro' && (
      <circle cx="32" cy="24" r="18" fill={player.hairColor} />
    )}
    <circle cx="32" cy="26" r="14" fill={player.skinColor} stroke="#0f172a" strokeWidth="2" />
    {player.hairStyle === 'spiky' && (
      <path d="M18 20 L22 9 L29 16 L34 7 L40 16 L46 11 L46 21 Z" fill={player.hairColor} />
    )}
    {player.hairStyle === 'mohawk' && (
      <rect x="29" y="6" width="6" height="13" rx="2" fill={player.hairColor} />
    )}
    {player.hairStyle === 'crown' && (
      <path d="M21 15 L19 5 L27 11 L32 3 L37 11 L45 5 L43 15 Z" fill="#fbbf24" stroke="#78350f" strokeWidth="1.5" />
    )}
    {(player.hairStyle === 'classic' || player.hairStyle === 'afro') && (
      <path d="M18 22 A14 14 0 0 1 46 22 Z" fill={player.hairColor} />
    )}
    {player.hairStyle === 'visor' ? (
      <rect x="20" y="21" width="24" height="6" rx="2" fill="#38bdf8" />
    ) : (
      <>
        <rect x="18" y="19" width="28" height="3.5" fill={kit.trim} />
        <circle cx="27" cy="27" r="2.2" fill="#0f172a" />
        <circle cx="37" cy="27" r="2.2" fill="#0f172a" />
      </>
    )}
  </svg>
);

export const CareerHub: React.FC<CareerHubProps> = ({
  profile,
  onBack,
  onStartCupStage,
  onUnlockPlayer,
  onEquipPlayer,
  onSetPowerupRole,
  onUnlockKit,
  onEquipKit,
}) => {
  const [tab, setTab] = useState<HubTab>('cups');

  const equippedStriker = getPlayerById(profile.selectedStrikerId);
  const equippedKeeper = getPlayerById(profile.selectedKeeperId);
  const equippedKit = getKitById(profile.selectedKitId);

  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-slate-950 text-slate-100 overflow-hidden">
      {/* Top Club Header */}
      <header className="shrink-0 border-b border-slate-800 bg-slate-900/90 px-4 sm:px-8 py-4">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-semibold text-slate-100 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Menu</span>
            </button>
            <div>
              <h1 className="font-display font-extrabold italic text-2xl sm:text-3xl tracking-wide text-white leading-none">
                CAREER MODE & CLUB LOCKER
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-2.5 text-xs text-slate-400 font-medium">
                <span>
                  Striker: <strong className="text-sky-300">{equippedStriker.name}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Keeper: <strong className="text-slate-200">{equippedKeeper.name}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Active Power-Up:{' '}
                  <strong className="text-amber-300">
                    {profile.selectedPowerupRole === 'keeper'
                      ? equippedKeeper.abilityName
                      : equippedStriker.abilityName}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Kit: <strong className="text-emerald-300">{equippedKit.name}</strong>
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-5 text-sm font-semibold tabular-nums">
            <div className="flex items-center gap-1.5 text-amber-300">
              <Coins className="w-4 h-4" />
              <span>{profile.coins} Coins</span>
            </div>
            <div className="flex items-center gap-1.5 text-sky-300">
              <Trophy className="w-4 h-4" />
              <span>{profile.earnedTrophyIds.length} / {CUPS_CATALOG.length} Trophies</span>
            </div>
            <span className="hidden md:inline text-slate-400">
              {profile.careerWins} Cup Wins
            </span>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-6xl mx-auto mt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('cups')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              tab === 'cups'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-slate-800/80 text-slate-300 hover:text-white'
            }`}
          >
            Trophy Cups
          </button>
          <button
            type="button"
            onClick={() => setTab('squad')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              tab === 'squad'
                ? 'bg-sky-500 text-slate-950'
                : 'bg-slate-800/80 text-slate-300 hover:text-white'
            }`}
          >
            Squad Roster ({profile.unlockedPlayerIds.length}/{PLAYERS_CATALOG.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('kits')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              tab === 'kits'
                ? 'bg-emerald-400 text-slate-950'
                : 'bg-slate-800/80 text-slate-300 hover:text-white'
            }`}
          >
            Club Kits ({profile.unlockedKitIds.length}/{KITS_CATALOG.length})
          </button>
        </div>
      </header>

      {/* Scrollable Hub Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-8">
        <div className="max-w-6xl mx-auto">
          {tab === 'cups' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {CUPS_CATALOG.map((cup) => {
                const isEarned = profile.earnedTrophyIds.includes(cup.id);
                const isActive = profile.activeCupId === cup.id;
                const stageIdx = isActive ? Math.min(profile.activeCupStage, cup.stages.length - 1) : 0;
                const nextStage = cup.stages[stageIdx];
                const rewardKit = cup.unlockKitId ? getKitById(cup.unlockKitId) : null;
                const rewardPlayer = cup.unlockPlayerId ? getPlayerById(cup.unlockPlayerId) : null;

                return (
                  <div
                    key={cup.id}
                    className={`rounded-xl border p-5 flex flex-col justify-between bg-slate-900/90 ${
                      isActive
                        ? 'border-amber-400/70'
                        : isEarned
                          ? 'border-emerald-500/40'
                          : 'border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-center gap-3.5">
                          <TrophySvg tier={cup.trophyTier} earned={isEarned} />
                          <div>
                            <div className="text-xs font-semibold text-amber-300">
                              {TROPHY_PALETTE[cup.trophyTier].label}
                              {isEarned ? ' · Trophy Won' : ''}
                            </div>
                            <h2 className="font-display font-extrabold text-2xl text-white tracking-wide">
                              {cup.name}
                            </h2>
                            <p className="text-xs text-slate-400">{cup.subtitle}</p>
                          </div>
                        </div>
                      </div>

                      {/* Stage Bracket */}
                      <div className="mt-4 grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {cup.stages.map((st, idx) => {
                          const completed = isActive && idx < stageIdx;
                          const current = isActive && idx === stageIdx;
                          const mutatorName = st.mutatorId
                            ? MUTATORS[st.mutatorId].name
                            : 'Random Arena';
                          return (
                            <div
                              key={st.stageName}
                              className={`rounded-lg border p-2 text-xs ${
                                current
                                  ? 'border-amber-400 bg-amber-400/10 text-white'
                                  : completed
                                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                                    : 'border-slate-800 bg-slate-950/60 text-slate-400'
                              }`}
                            >
                              <div className="font-semibold truncate">{st.stageName}</div>
                              <div className="truncate text-[11px] opacity-85">{st.opponentName}</div>
                              <div className="truncate text-[10px] opacity-65 mt-0.5">{mutatorName}</div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                        <span className="text-amber-300 font-semibold tabular-nums">
                          Champion Prize: +{cup.rewardCoins} Coins
                        </span>
                        {rewardKit && <span>Unlocks Kit: {rewardKit.name}</span>}
                        {rewardPlayer && <span>Unlocks Player: {rewardPlayer.name}</span>}
                      </div>
                    </div>

                    <div className="mt-5 pt-4 border-t border-slate-800 flex items-center justify-between gap-3">
                      <div className="text-xs text-slate-300">
                        {isActive ? (
                          <span>
                            Next: <strong className="text-white">{nextStage.stageName}</strong> vs{' '}
                            <strong className="text-rose-300">{nextStage.opponentName}</strong> · First to{' '}
                            {nextStage.targetScore}
                          </span>
                        ) : (
                          <span>
                            Opener: <strong className="text-white">{cup.stages[0].opponentName}</strong> ·{' '}
                            {cup.stages.length} Matches
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onStartCupStage(cup.id, stageIdx)}
                        className="px-5 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-lg tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {isActive ? 'Continue Cup' : isEarned ? 'Replay Cup' : 'Enter Cup'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'squad' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3">
                <div className="text-xs sm:text-sm text-slate-300 flex items-center gap-2">
                  <Zap className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>
                    Choose which equipped player provides your activatable in-match Power-Up:
                  </span>
                </div>
                <div className="inline-flex p-1 rounded-lg bg-slate-950 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => onSetPowerupRole('striker')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      profile.selectedPowerupRole !== 'keeper'
                        ? 'bg-sky-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Striker: {equippedStriker.abilityName}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetPowerupRole('keeper')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      profile.selectedPowerupRole === 'keeper'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Keeper: {equippedKeeper.abilityName}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {PLAYERS_CATALOG.map((player) => {
                  const unlocked = profile.unlockedPlayerIds.includes(player.id);
                  const isEquipped =
                    player.role === 'striker'
                      ? profile.selectedStrikerId === player.id
                      : profile.selectedKeeperId === player.id;
                  const canAfford = profile.coins >= player.cost;

                  return (
                    <div
                      key={player.id}
                      className={`rounded-xl border p-4 bg-slate-900/90 flex flex-col justify-between ${
                        isEquipped ? 'border-sky-400' : 'border-slate-800'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <PlayerBustSvg player={player} kit={equippedKit} />
                            <div>
                              <div className="text-xs font-semibold text-slate-400">
                                #{player.number} · {player.role === 'striker' ? 'Striker' : 'Goalkeeper'}
                              </div>
                              <h3 className="font-display font-extrabold text-xl text-white tracking-wide leading-tight">
                                {player.name}
                              </h3>
                              <div className="text-xs font-semibold text-sky-300">
                                &ldquo;{player.nickname}&rdquo;
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Stats */}
                        <div className="mt-3.5 grid grid-cols-3 gap-2 text-xs tabular-nums">
                          <div className="bg-slate-950/70 rounded p-2 border border-slate-800/80">
                            <div className="text-slate-400">Speed</div>
                            <div className="font-bold text-white">
                              {Math.round(player.speedMult * 100)}
                            </div>
                          </div>
                          <div className="bg-slate-950/70 rounded p-2 border border-slate-800/80">
                            <div className="text-slate-400">Jump</div>
                            <div className="font-bold text-white">
                              {Math.round(player.jumpMult * 100)}
                            </div>
                          </div>
                          <div className="bg-slate-950/70 rounded p-2 border border-slate-800/80">
                            <div className="text-slate-400">Kick</div>
                            <div className="font-bold text-amber-300">
                              {Math.round(player.kickMult * 100)}
                            </div>
                          </div>
                        </div>

                        {/* Signature Ability */}
                        <div className="mt-3 rounded-lg bg-slate-950/80 border border-slate-800 p-2.5">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                            {player.role === 'striker' ? (
                              <Sparkles className="w-3.5 h-3.5" />
                            ) : (
                              <Shield className="w-3.5 h-3.5" />
                            )}
                            <span>{player.abilityName}</span>
                          </div>
                          <p className="mt-1 text-xs text-slate-300 leading-snug">
                            {player.abilityDesc}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4">
                        {unlocked ? (
                          <button
                            type="button"
                            disabled={isEquipped}
                            onClick={() => onEquipPlayer(player)}
                            className={`w-full py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                              isEquipped
                                ? 'bg-sky-500/20 text-sky-300 border border-sky-400/50 cursor-default'
                                : 'bg-slate-800 hover:bg-sky-500 hover:text-slate-950 text-white cursor-pointer'
                            }`}
                          >
                            {isEquipped ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Equipped {player.role === 'striker' ? 'Striker' : 'Keeper'}</span>
                              </>
                            ) : (
                              <span>Equip as {player.role === 'striker' ? 'Striker' : 'Keeper'}</span>
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => onUnlockPlayer(player)}
                            className={`w-full py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors tabular-nums ${
                              canAfford
                                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                                : 'bg-slate-800/70 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>Sign Player · {player.cost} Coins</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'kits' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {KITS_CATALOG.map((kit) => {
                const unlocked = profile.unlockedKitIds.includes(kit.id);
                const equipped = profile.selectedKitId === kit.id;
                const canAfford = profile.coins >= kit.cost;

                return (
                  <div
                    key={kit.id}
                    className={`rounded-xl border p-4 bg-slate-900/90 flex flex-col justify-between ${
                      equipped ? 'border-emerald-400' : 'border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <KitPreviewSvg kit={kit} />
                      <div>
                        <h3 className="font-display font-extrabold text-xl text-white tracking-wide">
                          {kit.name}
                        </h3>
                        <div className="mt-1 flex items-center gap-1.5">
                          <span
                            className="w-3.5 h-3.5 rounded-sm border border-slate-700"
                            style={{ backgroundColor: kit.primary }}
                          />
                          <span
                            className="w-3.5 h-3.5 rounded-sm border border-slate-700"
                            style={{ backgroundColor: kit.secondary }}
                          />
                          <span
                            className="w-3.5 h-3.5 rounded-sm border border-slate-700"
                            style={{ backgroundColor: kit.trim }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="mt-4">
                      {unlocked ? (
                        <button
                          type="button"
                          disabled={equipped}
                          onClick={() => onEquipKit(kit.id)}
                          className={`w-full py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                            equipped
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50 cursor-default'
                              : 'bg-slate-800 hover:bg-emerald-400 hover:text-slate-950 text-white cursor-pointer'
                          }`}
                        >
                          {equipped ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Equipped Kit</span>
                            </>
                          ) : (
                            <span>Wear Kit</span>
                          )}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => onUnlockKit(kit)}
                          className={`w-full py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors tabular-nums ${
                            canAfford
                              ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                              : 'bg-slate-800/70 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Unlock Kit · {kit.cost} Coins</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
