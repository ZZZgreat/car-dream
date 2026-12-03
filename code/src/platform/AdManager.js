// TapTap 激励视频接入：广告位来自 TapTap 后台当前应用（车梦工坊）配置
// 不在 TapTap 小游戏环境运行时自动跳过，由 AdsService 返回 unavailable
import { getTap } from './TapAdapter.js';
import { setRewardedAdProvider } from './AdsService.js';

// 横屏 / 竖屏激励位（check_ads_status 返回）
const PLACEMENTS = { landscape: '1054323', portrait: '1054324' };

let rewardAd = null;
let currentOrientation = null;
let pendingPromise = null;
let pendingResolve = null;

function finish(result) {
  const resolve = pendingResolve;
  pendingResolve = null;
  pendingPromise = null;
  if (resolve) resolve(result);
}

function resolveOrientation(tap) {
  let width = globalThis.innerWidth;
  let height = globalThis.innerHeight;
  if (!(width > 0 && height > 0)) {
    const info = tap.getSystemInfoSync?.() || {};
    width = info.windowWidth || info.screenWidth || 0;
    height = info.windowHeight || info.screenHeight || 0;
  }
  if (!(width > 0 && height > 0)) return null;
  return width > height ? 'landscape' : 'portrait';
}

function createAd(tap, orientation) {
  const adUnitId = PLACEMENTS[orientation];
  if (!adUnitId) return false;

  rewardAd = tap.createRewardedVideoAd({ adUnitId, orientation });
  currentOrientation = orientation;

  rewardAd.onLoad(() => console.log('[Ads] 激励视频已就绪'));

  rewardAd.onError((error) => {
    console.warn('[Ads] 激励视频错误', error?.errCode, error?.errMsg);
    finish({ ok: false, reason: 'error' });
  });

  // 奖励只由 onClose 的 isEnded 决定，完整观看才发放
  rewardAd.onClose((res) => {
    if (res && res.isEnded) finish({ ok: true });
    else finish({ ok: false, reason: 'canceled' });
  });

  rewardAd.load().catch((error) => console.warn('[Ads] 预加载失败', error));
  return true;
}

function destroyAd() {
  if (!rewardAd) return;
  try {
    rewardAd.destroy?.();
  } catch (error) {
    // 忽略销毁异常
  }
  rewardAd = null;
  currentOrientation = null;
}

// 供 AdsService 调用的 provider：返回 Promise<{ok, reason?}>
function requestAd() {
  if (!rewardAd) return Promise.resolve({ ok: false, reason: 'unavailable' });
  if (pendingPromise) return pendingPromise;

  pendingPromise = new Promise((resolve) => {
    pendingResolve = resolve;
  });

  // show() 失败时重新加载并只重试一次；奖励仍由 onClose 判定
  Promise.resolve()
    .then(() => rewardAd.show())
    .catch((showError) => {
      console.warn('[Ads] 激励视频未就绪，重新加载后重试一次', showError);
      return rewardAd.load()
        .then(() => rewardAd.show())
        .catch((retryError) => {
          console.error('[Ads] 激励视频重试失败', retryError);
          finish({ ok: false, reason: 'error' });
        });
    });

  return pendingPromise;
}

export function initRewardedAds() {
  try {
    const tap = getTap();
    if (!tap || typeof tap.createRewardedVideoAd !== 'function') return;

    const orientation = resolveOrientation(tap);
    if (!orientation || !createAd(tap, orientation)) return;

    setRewardedAdProvider(requestAd);

    // 切换横竖屏后按新方向重建广告位（广告播放中不重建）
    window.addEventListener('orientationchange', () => {
      setTimeout(() => {
        if (pendingPromise) return;
        const next = resolveOrientation(tap);
        if (!next || next === currentOrientation) return;
        destroyAd();
        createAd(tap, next);
      }, 200);
    });
  } catch (error) {
    console.warn('[Ads] 广告初始化失败，广告不可用', error);
  }
}
