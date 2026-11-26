import { CareerProfile } from './types';

const STORAGE_KEY = 'pitch_chaos_career_profile_v1';

export const DEFAULT_PROFILE: CareerProfile = {
  coins: 120,
  unlockedPlayerIds: ['leo_spark', 'sam_wall'],
  unlockedKitIds: ['azure_club', 'crimson_united'],
  selectedStrikerId: 'leo_spark',
  selectedKeeperId: 'sam_wall',
  selectedKitId: 'azure_club',
  selectedPowerupRole: 'striker',
  earnedTrophyIds: [],
  activeCupId: null,
  activeCupStage: 0,
  careerWins: 0,
  totalGoals: 0,
  blue2PWins: 0,
  red2PWins: 0,
  fastestShotKmh: 0,
};

export function loadCareerProfile(): CareerProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE };
    const parsed = JSON.parse(raw) as Partial<CareerProfile>;
    return {
      coins: typeof parsed.coins === 'number' ? parsed.coins : DEFAULT_PROFILE.coins,
      unlockedPlayerIds: Array.isArray(parsed.unlockedPlayerIds)
        ? parsed.unlockedPlayerIds
        : [...DEFAULT_PROFILE.unlockedPlayerIds],
      unlockedKitIds: Array.isArray(parsed.unlockedKitIds)
        ? parsed.unlockedKitIds
        : [...DEFAULT_PROFILE.unlockedKitIds],
      selectedStrikerId:
        typeof parsed.selectedStrikerId === 'string'
          ? parsed.selectedStrikerId
          : DEFAULT_PROFILE.selectedStrikerId,
      selectedKeeperId:
        typeof parsed.selectedKeeperId === 'string'
          ? parsed.selectedKeeperId
          : DEFAULT_PROFILE.selectedKeeperId,
      selectedKitId:
        typeof parsed.selectedKitId === 'string'
          ? parsed.selectedKitId
          : DEFAULT_PROFILE.selectedKitId,
      selectedPowerupRole:
        parsed.selectedPowerupRole === 'keeper' ? 'keeper' : 'striker',
      earnedTrophyIds: Array.isArray(parsed.earnedTrophyIds)
        ? parsed.earnedTrophyIds
        : [],
      activeCupId: typeof parsed.activeCupId === 'string' ? parsed.activeCupId : null,
      activeCupStage:
        typeof parsed.activeCupStage === 'number' ? parsed.activeCupStage : 0,
      careerWins: typeof parsed.careerWins === 'number' ? parsed.careerWins : 0,
      totalGoals: typeof parsed.totalGoals === 'number' ? parsed.totalGoals : 0,
      blue2PWins: typeof parsed.blue2PWins === 'number' ? parsed.blue2PWins : 0,
      red2PWins: typeof parsed.red2PWins === 'number' ? parsed.red2PWins : 0,
      fastestShotKmh:
        typeof parsed.fastestShotKmh === 'number' ? parsed.fastestShotKmh : 0,
    };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export function saveCareerProfile(profile: CareerProfile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage errors
  }
}
