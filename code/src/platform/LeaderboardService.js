import { progressScore, runScoreLabel } from '../data/balance.js';
import { hasNativeLeaderboard, openNativeLeaderboard, submitNativeScore } from './TapAdapter.js';

const MOCK_NAMES = [
  '风见町的小满', '扳手猫', '铁皮罐头', '云朵收集者', '山谷邮差',
  '阿海', '豆豆号司机', '车库夜灯', '慢半拍', '三叶草'
];

export class LeaderboardService {
  constructor(save, onUpdate) {
    this.save = save;
    this.onUpdate = onUpdate;
  }

  calcScore() {
    return progressScore(this.save.progress);
  }

  label() {
    return runScoreLabel(this.save.progress);
  }

  async submitIfBetter() {
    const score = this.calcScore();
    const best = this.save.leaderboard?.bestSubmitted || 0;
    if (score <= best) return false;
    this.save.leaderboard.bestSubmitted = score;
    this.save.updatedAt = Date.now();
    this.onUpdate?.();
    if (!hasNativeLeaderboard()) return true;
    try {
      await submitNativeScore(score);
      return true;
    } catch (error) {
      console.warn('排行榜提交失败', error);
      return false;
    }
  }

  openNative() {
    return openNativeLeaderboard();
  }

  mockRows() {
    const ownScore = this.calcScore();
    const ownLabel = this.label();
    const rows = MOCK_NAMES.map((name, index) => {
      const base = Math.max(0, ownScore + (6 - index) * 1000000);
      return {
        name,
        score: Math.max(0, base),
        label: base > 0 ? `第 ${Math.max(1, Math.floor(base / 10000000))} 关 · ${Math.floor((base % 10000000) / 100000)}★` : '第 0 关'
      };
    });
    rows.push({ name: '我', score: ownScore, label: ownLabel, me: true });
    rows.sort((a, b) => b.score - a.score);
    return rows.slice(0, 20).map((row, index) => ({ ...row, rank: index + 1 }));
  }
}
