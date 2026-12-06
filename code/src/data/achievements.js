const clearedRecords = (save) => save.progress?.clearedLevels || {};

export function clearedCount(save) {
  return Object.values(clearedRecords(save)).filter((item) => (item?.stars || 0) > 0).length;
}

function clearedMainCount(save) {
  return Object.entries(clearedRecords(save))
    .filter(([id, item]) => Number(id) <= 20 && (item?.stars || 0) > 0).length;
}

function clearedChallengeCount(save) {
  return Object.entries(clearedRecords(save))
    .filter(([id, item]) => Number(id) > 20 && (item?.stars || 0) > 0).length;
}

function perfectCount(save) {
  return Object.values(clearedRecords(save)).filter((item) => (item?.stars || 0) >= 3).length;
}

function tierCount(save) {
  return (save.collection?.unlockedTiers || []).length;
}

const stat = (save, key, fallback = 0) => Number(save.stats?.[key] ?? fallback);

export const ACHIEVEMENTS = [
  {
    id: 'first_merge', name: '初次点火', desc: '完成第一次车辆合成',
    target: 1, progress: (save) => stat(save, 'merges')
  },
  {
    id: 'first_clear', name: '初次上路', desc: '通关任意一关',
    target: 1, progress: (save) => clearedCount(save)
  },
  {
    id: 'clear_5', name: '车库学徒', desc: '累计通关 5 关',
    target: 5, progress: (save) => clearedCount(save)
  },
  {
    id: 'clear_12', name: '熟练技师', desc: '累计通关 12 关',
    target: 12, progress: (save) => clearedCount(save)
  },
  {
    id: 'clear_main', name: '主线完成', desc: '通关全部 20 个主线关卡',
    target: 20, progress: (save) => clearedMainCount(save)
  },
  {
    id: 'clear_all', name: '风见町传说', desc: '通关全部 24 个关卡',
    target: 24, progress: (save) => clearedCount(save)
  },
  {
    id: 'stars_15', name: '拾星者', desc: '累计获得 15 颗星',
    target: 15, progress: (save) => save.progress?.totalStars || 0
  },
  {
    id: 'stars_36', name: '满天星', desc: '累计获得 36 颗星',
    target: 36, progress: (save) => save.progress?.totalStars || 0
  },
  {
    id: 'perfect_6', name: '完美主义', desc: '6 个关卡拿到三星',
    target: 6, progress: (save) => perfectCount(save)
  },
  {
    id: 'perfect_12', name: '精益求精', desc: '12 个关卡拿到三星',
    target: 12, progress: (save) => perfectCount(save)
  },
  {
    id: 'combo_4', name: '连击巧手', desc: '一次滑动合成 4 组',
    target: 4, progress: (save) => stat(save, 'bestCombo', 1)
  },
  {
    id: 'combo_6', name: '连击大师', desc: '一次滑动合成 6 组',
    target: 6, progress: (save) => stat(save, 'bestCombo', 1)
  },
  {
    id: 'tier_10', name: '车阶跃进', desc: '最高车阶达到 T10',
    target: 10, progress: (save) => save.progress?.maxTier || 1
  },
  {
    id: 'tier_15', name: '高岭之车', desc: '最高车阶达到 T15',
    target: 15, progress: (save) => save.progress?.maxTier || 1
  },
  {
    id: 'tier_19', name: '云端制造', desc: '最高车阶达到 T19',
    target: 19, progress: (save) => save.progress?.maxTier || 1
  },
  {
    id: 'collection_10', name: '图鉴收集家', desc: '解锁 10 款车辆',
    target: 10, progress: (save) => tierCount(save)
  },
  {
    id: 'collection_20', name: '全车图鉴', desc: '解锁全部 20 款车辆',
    target: 20, progress: (save) => tierCount(save)
  },
  {
    id: 'challenge_1', name: '挑战者', desc: '通关任意一个挑战关',
    target: 1, progress: (save) => clearedChallengeCount(save)
  },
  {
    id: 'challenge_4', name: '挑战大师', desc: '通关全部 4 个挑战关',
    target: 4, progress: (save) => clearedChallengeCount(save)
  },
  {
    id: 'merges_600', name: '千锤百炼', desc: '累计合成 600 次',
    target: 600, progress: (save) => stat(save, 'merges')
  },
  {
    id: 'no_booster', name: '徒手修车', desc: '不使用道具通关一关',
    target: 1, progress: (save) => stat(save, 'noBoosterClears')
  }
];

export function achievementProgress(item, save) {
  return Math.max(0, Math.min(item.target, item.progress(save) || 0));
}

export function achievementUnlockedCount(save) {
  const unlocked = save.achievements?.unlocked || {};
  return ACHIEVEMENTS.filter((item) => unlocked[item.id]).length;
}

export function checkAchievements(save) {
  if (!save.achievements) save.achievements = { unlocked: {} };
  if (!save.achievements.unlocked) save.achievements.unlocked = {};
  const unlocked = save.achievements.unlocked;
  const fresh = [];
  for (const item of ACHIEVEMENTS) {
    if (unlocked[item.id]) continue;
    if ((item.progress(save) || 0) >= item.target) {
      unlocked[item.id] = Date.now();
      fresh.push(item);
    }
  }
  return fresh;
}
