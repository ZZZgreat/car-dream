import { CONFIG } from '../config.js';
import { cloudLoad, cloudSave } from './TapAdapter.js';

function defaultSave() {
  return {
    version: CONFIG.version,
    player: {
      createdAt: Date.now(),
      totalPlaySeconds: 0,
      lastPlayedAt: Date.now()
    },
    progress: {
      unlockedLevel: 1,
      clearedLevels: {},
      totalStars: 0,
      maxTier: 1,
      maxTierValue: 2
    },
    wallet: { coins: 0 },
    boosters: { undo: 3, hammer: 1, shuffle: 1, hourglass: 1 },
    stats: {
      moves: 0,
      merges: 0,
      boostersUsed: 0,
      adsWatched: 0,
      bestCombo: 1,
      noBoosterClears: 0
    },
    achievements: {
      unlocked: {}
    },
    collection: {
      unlockedTiers: [1],
      firstUnlockAt: {}
    },
    settings: {
      bgm: 0.75,
      sfx: 0.85,
      vibrate: true,
      quality: 'auto',
      tutorialDone: false
    },
    leaderboard: {
      bestSubmitted: 0
    },
    cloud: {
      uuid: null,
      lastUploadAt: 0
    },
    run: null,
    updatedAt: Date.now()
  };
}

function mergeSave(base, incoming) {  if (!incoming || typeof incoming !== 'object') return base;
  return {
    ...base,
    ...incoming,
    player: { ...base.player, ...(incoming.player || {}) },
    progress: {
      ...base.progress,
      ...(incoming.progress || {}),
      clearedLevels: { ...(incoming.progress?.clearedLevels || {}) }
    },
    wallet: { ...base.wallet, ...(incoming.wallet || {}) },
    boosters: { ...base.boosters, ...(incoming.boosters || {}) },
    stats: { ...base.stats, ...(incoming.stats || {}) },
    achievements: {
      ...base.achievements,
      ...(incoming.achievements || {}),
      unlocked: { ...(incoming.achievements?.unlocked || {}) }
    },
    collection: {
      ...base.collection,
      ...(incoming.collection || {}),
      unlockedTiers: Array.isArray(incoming.collection?.unlockedTiers)
        ? incoming.collection.unlockedTiers
        : base.collection.unlockedTiers,
      firstUnlockAt: { ...(incoming.collection?.firstUnlockAt || {}) }
    },
    settings: { ...base.settings, ...(incoming.settings || {}) },
    leaderboard: { ...base.leaderboard, ...(incoming.leaderboard || {}) },
    cloud: { ...base.cloud, ...(incoming.cloud || {}) }
  };
}

export class SaveService {
  constructor() {
    this.memory = null;
    this.uploading = false;
  }

  loadLocal() {
    let parsed = null;
    try {
      const raw = localStorage.getItem(CONFIG.storageKey);
      if (raw) parsed = JSON.parse(raw);
    } catch (error) {
      console.warn('读取本地存档失败', error);
    }
    const save = mergeSave(defaultSave(), parsed);
    this.memory = save;
    return save;
  }

  saveLocal(save) {
    save.updatedAt = Date.now();
    save.player.lastPlayedAt = Date.now();
    this.memory = save;
    try {
      localStorage.setItem(CONFIG.storageKey, JSON.stringify(save));
      return true;
    } catch (error) {
      console.warn('写入本地存档失败', error);
      return false;
    }
  }

  async loadCloudRemote() {
    try {
      return await cloudLoad();
    } catch (error) {
      console.warn('云存档读取失败', error);
      return null;
    }
  }

  async syncCloud(save, force = false) {
    if (this.uploading) return false;
    const now = Date.now();
    const last = save.cloud?.lastUploadAt || 0;
    if (!force && now - last < 60000) return false;
    this.uploading = true;
    try {
      const uuid = await cloudSave(save, save.cloud?.uuid || null);
      if (!uuid) return false;
      save.cloud.uuid = uuid;
      save.cloud.lastUploadAt = Date.now();
      this.saveLocal(save);
      return true;
    } catch (error) {
      console.warn('云存档上传失败', error);
      return false;
    } finally {
      this.uploading = false;
    }
  }

  reset() {
    try {
      localStorage.removeItem(CONFIG.storageKey);
    } catch (error) {
      // ignore
    }
    this.memory = defaultSave();
    return this.memory;
  }
}

export { defaultSave, mergeSave };
