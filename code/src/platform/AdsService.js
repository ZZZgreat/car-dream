// 激励视频广告服务：由 TapTap 广告接入代码注册 provider（AdManager 生成后调用 setRewardedAdProvider）
// 未注册 provider 时（浏览器预览 / 广告未开通）返回不可用，避免误发奖励

let provider = null;

export function setRewardedAdProvider(fn) {
  provider = typeof fn === 'function' ? fn : null;
}

export function hasRewardedAd() {
  return !!provider;
}

/**
 * 播放一次激励视频
 * @returns {Promise<{ok: boolean, reason?: string}>} ok 仅在完整观看后为 true
 */
export async function showRewardedAd() {
  if (!provider) return { ok: false, reason: 'unavailable' };
  try {
    const result = await provider();
    if (result === true) return { ok: true };
    if (result?.ok) return { ok: true };
    return { ok: false, reason: result?.reason || 'canceled' };
  } catch (error) {
    return { ok: false, reason: 'error' };
  }
}
