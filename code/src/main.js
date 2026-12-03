import { App } from './App.js';
import { initRewardedAds } from './platform/AdManager.js';

function showFatal(error) {
  console.error(error);
  document.documentElement.dataset.gameError = error?.message || String(error);
  // 游戏已启动后，运行期异常只记录，不再盖住整个游戏
  if (document.documentElement.dataset.gameReady) return;
  const box = document.getElementById('fatal');
  const msg = document.getElementById('fatal-msg');
  if (msg) msg.textContent = error?.message || String(error);
  box?.classList.remove('hidden');
}

window.addEventListener('error', (event) => {
  if (event.error) showFatal(event.error);
});
window.addEventListener('unhandledrejection', (event) => {
  showFatal(event.reason);
});

try {
  const canvas = document.getElementById('scene');
  const app = new App(canvas);
  window.__CAR_DREAM__ = app;
  initRewardedAds();
  console.log('CarDream ready');
} catch (error) {
  showFatal(error);
}
