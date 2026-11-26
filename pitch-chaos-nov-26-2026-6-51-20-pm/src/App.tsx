import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CareerHub } from './components/CareerHub';
import { GameCanvas, TouchControlState } from './components/GameCanvas';
import { GameHud, TouchAction } from './components/GameHud';
import { CareerMatchOutcome, ModalOverlays } from './components/ModalOverlays';
import { TitleOverlay } from './components/TitleOverlay';
import { soundEngine } from './game/audio';
import { getCupById, getKitById, getPlayerById } from './game/catalog';
import { SoccerEngine } from './game/engine';
import { MUTATORS } from './game/mutators';
import { loadCareerProfile, saveCareerProfile } from './game/progression';
import {
  CareerProfile,
  GamePhase,
  HudSnapshot,
  KitSpec,
  MatchConfig,
  PlayerProfile,
  TeamSide,
} from './game/types';
import { useDeviceMode } from './hooks/useDeviceMode';

export default function App() {
  const deviceMode = useDeviceMode();

  const [config, setConfig] = useState<MatchConfig>({
    mode: 'career',
    difficulty: 'pro',
    twistMode: 'random',
    targetScore: 5,
  });

  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [profile, setProfile] = useState<CareerProfile>(() => loadCareerProfile());
  const [careerOutcome, setCareerOutcome] = useState<CareerMatchOutcome | null>(null);

  const profileRef = useRef<CareerProfile>(profile);
  profileRef.current = profile;

  const touchInputRef = useRef<TouchControlState>({
    blueJumpHeld: false,
    blueJumpPressed: false,
    blueLeftHeld: false,
    blueRightHeld: false,
    blueAbilityPressed: false,
    redJumpHeld: false,
    redJumpPressed: false,
    redLeftHeld: false,
    redRightHeld: false,
    redAbilityPressed: false,
  });

  const engine = useMemo(() => {
    return new SoccerEngine({
      onHudChange: (snapshot) => {
        setHud(snapshot);
      },
      onGoalScored: (_scorer, snapshot) => {
        setProfile((prev) => {
          const next: CareerProfile = {
            ...prev,
            totalGoals: prev.totalGoals + 1,
            fastestShotKmh: Math.max(prev.fastestShotKmh, snapshot.stats.fastestShotKmh),
          };
          saveCareerProfile(next);
          return next;
        });
      },
      onMatchEnd: (winner: TeamSide, snapshot) => {
        setPhase('GAME_OVER');
        const activeConfig = engineRef.current?.config;

        if (activeConfig?.mode === 'career' && activeConfig.cupId) {
          const cup = getCupById(activeConfig.cupId);
          const stageIdx = activeConfig.cupStageIndex ?? 0;
          const stage = cup.stages[stageIdx] ?? cup.stages[0];
          const isFinal = stageIdx >= cup.stages.length - 1;

          if (winner === 'blue') {
            const stageCoins = 45;
            const bonusCoins = isFinal ? cup.rewardCoins : 0;
            const totalCoins = stageCoins + bonusCoins;

            setProfile((prev) => {
              const alreadyTrophy = prev.earnedTrophyIds.includes(cup.id);
              const nextTrophies =
                isFinal && !alreadyTrophy
                  ? [...prev.earnedTrophyIds, cup.id]
                  : prev.earnedTrophyIds;

              let nextKits = prev.unlockedKitIds;
              let unlockedKitName: string | undefined;
              if (isFinal && cup.unlockKitId && !prev.unlockedKitIds.includes(cup.unlockKitId)) {
                nextKits = [...prev.unlockedKitIds, cup.unlockKitId];
                unlockedKitName = getKitById(cup.unlockKitId).name;
              }

              let nextPlayers = prev.unlockedPlayerIds;
              let unlockedPlayerName: string | undefined;
              if (
                isFinal &&
                cup.unlockPlayerId &&
                !prev.unlockedPlayerIds.includes(cup.unlockPlayerId)
              ) {
                nextPlayers = [...prev.unlockedPlayerIds, cup.unlockPlayerId];
                unlockedPlayerName = getPlayerById(cup.unlockPlayerId).name;
              }

              setCareerOutcome({
                coinsEarned: totalCoins,
                cupName: cup.name,
                stageName: stage.stageName,
                hasNextStage: !isFinal,
                isCupChampion: isFinal,
                trophyAwarded: isFinal && !alreadyTrophy,
                unlockedKitName,
                unlockedPlayerName,
              });

              const next: CareerProfile = {
                ...prev,
                coins: prev.coins + totalCoins,
                unlockedKitIds: nextKits,
                unlockedPlayerIds: nextPlayers,
                earnedTrophyIds: nextTrophies,
                activeCupId: isFinal ? null : cup.id,
                activeCupStage: isFinal ? 0 : stageIdx + 1,
                careerWins: prev.careerWins + 1,
                fastestShotKmh: Math.max(prev.fastestShotKmh, snapshot.stats.fastestShotKmh),
              };
              saveCareerProfile(next);
              return next;
            });
          } else {
            setCareerOutcome({
              coinsEarned: 15,
              cupName: cup.name,
              stageName: stage.stageName,
              hasNextStage: false,
              isCupChampion: false,
              trophyAwarded: false,
            });
            setProfile((prev) => {
              const next: CareerProfile = {
                ...prev,
                coins: prev.coins + 15,
                activeCupId: null,
                activeCupStage: 0,
                fastestShotKmh: Math.max(prev.fastestShotKmh, snapshot.stats.fastestShotKmh),
              };
              saveCareerProfile(next);
              return next;
            });
          }
          return;
        }

        if (activeConfig?.mode === '1P') {
          const coinsEarned = winner === 'blue' ? 25 : 5;
          setCareerOutcome({
            coinsEarned,
            hasNextStage: false,
            isCupChampion: false,
            trophyAwarded: false,
          });
          setProfile((prev) => {
            const next: CareerProfile = {
              ...prev,
              coins: prev.coins + coinsEarned,
              careerWins: winner === 'blue' ? prev.careerWins + 1 : prev.careerWins,
              fastestShotKmh: Math.max(prev.fastestShotKmh, snapshot.stats.fastestShotKmh),
            };
            saveCareerProfile(next);
            return next;
          });
          return;
        }

        setCareerOutcome(null);
        setProfile((prev) => {
          const next: CareerProfile = {
            ...prev,
            blue2PWins: winner === 'blue' ? prev.blue2PWins + 1 : prev.blue2PWins,
            red2PWins: winner === 'red' ? prev.red2PWins + 1 : prev.red2PWins,
            fastestShotKmh: Math.max(prev.fastestShotKmh, snapshot.stats.fastestShotKmh),
          };
          saveCareerProfile(next);
          return next;
        });
      },
    });
  }, []);

  const engineRef = useRef<SoccerEngine>(engine);
  engineRef.current = engine;

  const [hud, setHud] = useState<HudSnapshot>(() => engine.getHudSnapshot());

  useEffect(() => {
    setPhase(engine.phase);
  }, [hud, engine]);

  const startCupStage = useCallback(
    (cupId: string, stageIndex: number) => {
      soundEngine.unlock();
      soundEngine.playClick();
      const cup = getCupById(cupId);
      const clampedIdx = Math.max(0, Math.min(stageIndex, cup.stages.length - 1));
      const stage = cup.stages[clampedIdx];
      const curProfile = profileRef.current;

      setProfile((prev) => {
        const next: CareerProfile = {
          ...prev,
          activeCupId: cup.id,
          activeCupStage: clampedIdx,
        };
        saveCareerProfile(next);
        return next;
      });

      const matchCfg: MatchConfig = {
        mode: 'career',
        difficulty: stage.difficulty,
        twistMode: stage.mutatorId ? 'classic' : 'random',
        targetScore: stage.targetScore,
        cupId: cup.id,
        cupStageIndex: clampedIdx,
        blueKit: getKitById(curProfile.selectedKitId),
        blueLineup: {
          keeper: getPlayerById(curProfile.selectedKeeperId),
          striker: getPlayerById(curProfile.selectedStrikerId),
        },
        bluePowerupRole: curProfile.selectedPowerupRole,
        redKit: getKitById(stage.opponentKitId),
        redLineup: {
          keeper: getPlayerById(stage.opponentKeeperId),
          striker: getPlayerById(stage.opponentStrikerId),
        },
        opponentName: stage.opponentName,
      };

      setConfig(matchCfg);
      setCareerOutcome(null);
      const fixedMutator = stage.mutatorId ? MUTATORS[stage.mutatorId] : undefined;
      engine.startNewMatch(matchCfg, fixedMutator);
      setPhase('PLAYING');
      setHud(engine.getHudSnapshot());
    },
    [engine]
  );

  const handleStartQuickMatch = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playClick();
    setCareerOutcome(null);
    const curProfile = profileRef.current;

    const matchCfg: MatchConfig =
      config.mode === '2P'
        ? {
            mode: '2P',
            difficulty: config.difficulty,
            twistMode: config.twistMode,
            targetScore: config.targetScore,
          }
        : {
            mode: '1P',
            difficulty: config.difficulty,
            twistMode: config.twistMode,
            targetScore: config.targetScore,
            blueKit: getKitById(curProfile.selectedKitId),
            blueLineup: {
              keeper: getPlayerById(curProfile.selectedKeeperId),
              striker: getPlayerById(curProfile.selectedStrikerId),
            },
            bluePowerupRole: curProfile.selectedPowerupRole,
          };

    engine.startNewMatch(matchCfg);
    setPhase('PLAYING');
    setHud(engine.getHudSnapshot());
  }, [config, engine]);

  const handleOpenCareerHub = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playClick();
    setCareerOutcome(null);
    engine.setPhase('CAREER_HUB');
    setPhase('CAREER_HUB');
  }, [engine]);

  const handlePause = useCallback(() => {
    if (engine.phase === 'PLAYING' || engine.phase === 'GOAL_CELEBRATION') {
      soundEngine.playClick();
      engine.setPhase('PAUSED');
      setPhase('PAUSED');
    } else if (engine.phase === 'PAUSED') {
      soundEngine.playClick();
      engine.setPhase('PLAYING');
      setPhase('PLAYING');
    }
  }, [engine]);

  const handleResume = useCallback(() => {
    soundEngine.playClick();
    engine.setPhase('PLAYING');
    setPhase('PLAYING');
  }, [engine]);

  const handleRestart = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playClick();
    setCareerOutcome(null);
    if (config.mode === 'career' && config.cupId) {
      startCupStage(config.cupId, config.cupStageIndex ?? 0);
      return;
    }
    handleStartQuickMatch();
  }, [config, handleStartQuickMatch, startCupStage]);

  const handleNextCupStage = useCallback(() => {
    const cupId = config.cupId ?? profileRef.current.activeCupId;
    if (!cupId) {
      handleOpenCareerHub();
      return;
    }
    const nextIdx = (config.cupStageIndex ?? 0) + 1;
    startCupStage(cupId, nextIdx);
  }, [config.cupId, config.cupStageIndex, handleOpenCareerHub, startCupStage]);

  const handleMainMenu = useCallback(() => {
    soundEngine.playClick();
    setCareerOutcome(null);
    engine.returnToTitle();
    setPhase('TITLE_MENU');
    setHud(engine.getHudSnapshot());
  }, [engine]);

  const handleToggleMute = useCallback(() => {
    soundEngine.unlock();
    const nextMuted = soundEngine.toggleMute();
    setMuted(nextMuted);
  }, []);

  const handleUnlockPlayer = useCallback((player: PlayerProfile) => {
    soundEngine.unlock();
    soundEngine.playPowerup();
    setProfile((prev) => {
      if (prev.unlockedPlayerIds.includes(player.id) || prev.coins < player.cost) {
        return prev;
      }
      const next: CareerProfile = {
        ...prev,
        coins: prev.coins - player.cost,
        unlockedPlayerIds: [...prev.unlockedPlayerIds, player.id],
        selectedStrikerId: player.role === 'striker' ? player.id : prev.selectedStrikerId,
        selectedKeeperId: player.role === 'keeper' ? player.id : prev.selectedKeeperId,
        selectedPowerupRole: player.role,
      };
      saveCareerProfile(next);
      return next;
    });
  }, []);

  const handleEquipPlayer = useCallback((player: PlayerProfile) => {
    soundEngine.unlock();
    soundEngine.playClick();
    setProfile((prev) => {
      if (!prev.unlockedPlayerIds.includes(player.id)) return prev;
      const next: CareerProfile = {
        ...prev,
        selectedStrikerId: player.role === 'striker' ? player.id : prev.selectedStrikerId,
        selectedKeeperId: player.role === 'keeper' ? player.id : prev.selectedKeeperId,
        selectedPowerupRole: player.role,
      };
      saveCareerProfile(next);
      return next;
    });
  }, []);

  const handleSetPowerupRole = useCallback((role: 'striker' | 'keeper') => {
    soundEngine.unlock();
    soundEngine.playClick();
    setProfile((prev) => {
      const next: CareerProfile = {
        ...prev,
        selectedPowerupRole: role,
      };
      saveCareerProfile(next);
      return next;
    });
  }, []);

  const handleUnlockKit = useCallback((kit: KitSpec) => {
    soundEngine.unlock();
    soundEngine.playPowerup();
    setProfile((prev) => {
      if (prev.unlockedKitIds.includes(kit.id) || prev.coins < kit.cost) {
        return prev;
      }
      const next: CareerProfile = {
        ...prev,
        coins: prev.coins - kit.cost,
        unlockedKitIds: [...prev.unlockedKitIds, kit.id],
        selectedKitId: kit.id,
      };
      saveCareerProfile(next);
      return next;
    });
  }, []);

  const handleEquipKit = useCallback((kitId: string) => {
    soundEngine.unlock();
    soundEngine.playClick();
    setProfile((prev) => {
      if (!prev.unlockedKitIds.includes(kitId)) return prev;
      const next: CareerProfile = {
        ...prev,
        selectedKitId: kitId,
      };
      saveCareerProfile(next);
      return next;
    });
  }, []);

  const handleTouchControl = useCallback(
    (team: 'blue' | 'red', action: TouchAction, active: boolean) => {
      soundEngine.unlock();
      const t = touchInputRef.current;
      if (team === 'blue') {
        if (action === 'kick') {
          if (active && !t.blueJumpHeld) t.blueJumpPressed = true;
          t.blueJumpHeld = active;
        } else if (action === 'ability') {
          if (active) t.blueAbilityPressed = true;
        } else if (action === 'left') {
          t.blueLeftHeld = active;
        } else {
          t.blueRightHeld = active;
        }
      } else {
        if (action === 'kick') {
          if (active && !t.redJumpHeld) t.redJumpPressed = true;
          t.redJumpHeld = active;
        } else if (action === 'ability') {
          if (active) t.redAbilityPressed = true;
        } else if (action === 'left') {
          t.redLeftHeld = active;
        } else {
          t.redRightHeld = active;
        }
      }
    },
    []
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyM') {
        handleToggleMute();
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (
          engine.phase === 'PLAYING' ||
          engine.phase === 'GOAL_CELEBRATION' ||
          engine.phase === 'PAUSED'
        ) {
          e.preventDefault();
          handlePause();
        }
        return;
      }

      if (e.code === 'Enter' || e.code === 'Space') {
        if (engine.phase === 'TITLE_MENU') {
          if (document.activeElement?.tagName !== 'BUTTON') {
            e.preventDefault();
            if (config.mode === 'career') {
              handleOpenCareerHub();
            } else {
              handleStartQuickMatch();
            }
          }
        } else if (engine.phase === 'GAME_OVER') {
          if (document.activeElement?.tagName !== 'BUTTON') {
            e.preventDefault();
            if (config.mode === 'career') {
              if (careerOutcome?.hasNextStage) {
                handleNextCupStage();
              } else {
                handleOpenCareerHub();
              }
            } else {
              handleRestart();
            }
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    careerOutcome?.hasNextStage,
    config.mode,
    engine,
    handleNextCupStage,
    handleOpenCareerHub,
    handlePause,
    handleRestart,
    handleStartQuickMatch,
    handleToggleMute,
  ]);

  const showMatchCanvas = phase !== 'TITLE_MENU' && phase !== 'CAREER_HUB';

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-slate-950">
      {showMatchCanvas && (
        <GameCanvas engine={engine} touchInputRef={touchInputRef} />
      )}

      {phase === 'TITLE_MENU' && (
        <TitleOverlay
          config={config}
          profile={profile}
          deviceMode={deviceMode}
          muted={muted}
          onChangeConfig={setConfig}
          onStart={handleStartQuickMatch}
          onOpenCareerHub={handleOpenCareerHub}
          onToggleMute={handleToggleMute}
        />
      )}

      {phase === 'CAREER_HUB' && (
        <CareerHub
          profile={profile}
          onBack={handleMainMenu}
          onStartCupStage={startCupStage}
          onUnlockPlayer={handleUnlockPlayer}
          onEquipPlayer={handleEquipPlayer}
          onSetPowerupRole={handleSetPowerupRole}
          onUnlockKit={handleUnlockKit}
          onEquipKit={handleEquipKit}
        />
      )}

      {(phase === 'PLAYING' || phase === 'GOAL_CELEBRATION') && (
        <GameHud
          phase={phase}
          mode={config.mode}
          deviceMode={deviceMode}
          targetScore={config.targetScore}
          hud={hud}
          muted={muted}
          onPause={handlePause}
          onToggleMute={handleToggleMute}
          onTouchControl={handleTouchControl}
        />
      )}

      <ModalOverlays
        phase={phase}
        mode={config.mode}
        deviceMode={deviceMode}
        hud={hud}
        careerOutcome={careerOutcome}
        onResume={handleResume}
        onRestart={handleRestart}
        onNextCupStage={handleNextCupStage}
        onOpenCareerHub={handleOpenCareerHub}
        onMainMenu={handleMainMenu}
      />
    </main>
  );
}
