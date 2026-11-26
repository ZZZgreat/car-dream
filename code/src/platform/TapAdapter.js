import { CONFIG } from '../config.js';

export function getTap() {
  if (typeof window === 'undefined') return null;
  if (window.__FORCE_MOCK__) return null;
  return window.tap || null;
}

export function hasTap() {
  return !!getTap();
}

function withTimeout(promise, ms = 10000) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('tap timeout')), ms))
  ]);
}

function invoke(fn) {
  return withTimeout(new Promise((resolve, reject) => {
    let settled = false;
    const ok = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error instanceof Error ? error : new Error(JSON.stringify(error)));
    };
    try {
      const result = fn({ success: ok, fail, complete: () => {} });
      if (result && typeof result.then === 'function') result.then(ok, fail);
    } catch (error) {
      fail(error);
    }
  }));
}

export function vibrate(type = 'light') {
  const tap = getTap();
  if (tap && typeof tap.vibrateShort === 'function') {
    try {
      const result = tap.vibrateShort({ type });
      if (result && result.catch) result.catch(() => {});
    } catch (error) {
      // 忽略不支持震动的环境
    }
    return;
  }
  if (typeof navigator !== 'undefined' && navigator.vibrate) {
    const duration = type === 'heavy' ? 35 : type === 'medium' ? 20 : 10;
    try { navigator.vibrate(duration); } catch (error) { /* ignore */ }
  }
}

export function vibrateLong() {
  const tap = getTap();
  if (tap && typeof tap.vibrateLong === 'function') {
    try {
      const result = tap.vibrateLong();
      if (result && result.catch) result.catch(() => {});
    } catch (error) { /* ignore */ }
    return;
  }
  if (typeof navigator !== 'undefined' && navigator.vibrate) {
    try { navigator.vibrate(400); } catch (error) { /* ignore */ }
  }
}

export function hasNativeLeaderboard() {
  const tap = getTap();
  return !!tap && typeof tap.getLeaderboardManager === 'function';
}

export function submitNativeScore(score) {
  if (!hasNativeLeaderboard() || !CONFIG.leaderboardId) return Promise.resolve({ mock: true });
  return withTimeout(new Promise((resolve, reject) => {
    let settled = false;
    const ok = (value) => { if (!settled) { settled = true; resolve(value); } };
    const fail = (code, message) => {
      if (!settled) { settled = true; reject(new Error(`${code}: ${message}`)); }
    };
    try {
      const manager = tap.getLeaderboardManager();
      manager.submitScores({
        scores: [{ leaderboardId: CONFIG.leaderboardId, score }],
        callback: { onSuccess: ok, onFailure: fail }
      });
    } catch (error) {
      fail('exception', error?.message || String(error));
    }
  }));
}

export function openNativeLeaderboard() {
  if (!hasNativeLeaderboard() || !CONFIG.leaderboardId) return false;
  try {
    const manager = tap.getLeaderboardManager();
    manager.openLeaderboard({
      leaderboardId: CONFIG.leaderboardId,
      collection: 'public',
      callback: {
        onSuccess: () => {},
        onFailure: (code, message) => console.warn('openLeaderboard failed', code, message)
      }
    });
    return true;
  } catch (error) {
    console.warn('openLeaderboard exception', error);
    return false;
  }
}

function cloudEnv() {
  const tap = getTap();
  if (!tap || typeof tap.getCloudSaveManager !== 'function' || typeof tap.getFileSystemManager !== 'function') {
    return null;
  }
  const dir = tap.env?.USER_DATA_PATH;
  if (!dir) return null;
  return {
    tap,
    cloud: tap.getCloudSaveManager(),
    fs: tap.getFileSystemManager(),
    dir
  };
}

export async function cloudLoad() {
  const env = cloudEnv();
  if (!env) return null;
  const list = await invoke((opts) => env.cloud.getArchiveList(opts));
  const archives = list?.saves || list?.archives || [];
  const archive = archives.find((item) => item.name === CONFIG.cloudArchiveName);
  if (!archive) return null;
  const targetFilePath = `${env.dir}/cardream_cloud_download.json`;
  await invoke((opts) => env.cloud.getArchiveData({
    ...opts,
    archiveUUID: archive.uuid,
    archiveFileId: archive.fileId,
    targetFilePath
  }));
  const file = await invoke((opts) => env.fs.readFile({
    ...opts,
    filePath: targetFilePath,
    encoding: 'utf8'
  }));
  if (!file?.data) return null;
  return JSON.parse(file.data);
}

export async function cloudSave(save, uuid = null) {
  const env = cloudEnv();
  if (!env) return null;
  const filePath = `${env.dir}/${CONFIG.cloudFileName}`;
  await invoke((opts) => env.fs.writeFile({
    ...opts,
    filePath,
    data: JSON.stringify(save),
    encoding: 'utf8'
  }));

  let archiveUuid = uuid;
  if (!archiveUuid) {
    try {
      const list = await invoke((opts) => env.cloud.getArchiveList(opts));
      const archives = list?.saves || list?.archives || [];
      const found = archives.find((item) => item.name === CONFIG.cloudArchiveName);
      if (found) archiveUuid = found.uuid;
    } catch (error) {
      // 列表失败时继续尝试创建
    }
  }

  const archiveMetaData = {
    name: CONFIG.cloudArchiveName,
    summary: `Level ${save.progress?.unlockedLevel || 1}`,
    playtime: save.player?.totalPlaySeconds || 0
  };

  if (archiveUuid) {
    await invoke((opts) => env.cloud.updateArchive({
      ...opts,
      archiveUUID: archiveUuid,
      archiveMetaData,
      archiveFilePath: filePath
    }));
    return archiveUuid;
  }

  const created = await invoke((opts) => env.cloud.createArchive({
    ...opts,
    archiveMetaData,
    archiveFilePath: filePath
  }));
  return created?.uuid || null;
}
