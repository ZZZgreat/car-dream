export const COMBO_STEP = 0.1;
export const COMBO_MAX = 1.5;

export const BOOSTER_META = {
  undo: { name: '撤销', price: 80, icon: 'undo', desc: '回退上一步' },
  hammer: { name: '铁锤', price: 120, icon: 'hammer', desc: '敲掉任意一个方块' },
  shuffle: { name: '洗牌', price: 100, icon: 'shuffle', desc: '重排棋盘上的方块' },
  hourglass: { name: '沙漏', price: 60, icon: 'hourglass', desc: '本局步数 +5' }
};

export const BOOSTER_ORDER = ['undo', 'hammer', 'shuffle', 'hourglass'];

export function levelCoinReward(levelId, stars) {
  return 50 + levelId * 10 + stars * 30;
}

export function progressScore(progress) {
  const clearedMain = Object.keys(progress.clearedLevels || {})
    .map(Number)
    .filter((id) => id <= 20 && (progress.clearedLevels[id]?.stars || 0) > 0).length;
  const stars = progress.totalStars || 0;
  const maxTier = progress.maxTier || 1;
  return clearedMain * 10000000 + stars * 100000 + maxTier;
}

export function runScoreLabel(progress) {
  const clearedMain = Object.keys(progress.clearedLevels || {})
    .map(Number)
    .filter((id) => id <= 20 && (progress.clearedLevels[id]?.stars || 0) > 0).length;
  return `第 ${clearedMain} 关 · ${progress.totalStars || 0}★ · T${progress.maxTier || 1}`;
}
