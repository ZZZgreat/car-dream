import { SceneManager } from './render/SceneManager.js';
import { GameSession } from './game/GameSession.js';
import { UIRoot } from './ui/UIRoot.js';
import { AudioManager } from './audio/AudioManager.js';
import { SaveService, defaultSave, mergeSave } from './platform/SaveService.js';
import { LeaderboardService } from './platform/LeaderboardService.js';
import { getLevel, LEVELS } from './data/levels.js';
import { getTier } from './data/tiers.js';
import { BOOSTER_META } from './data/balance.js';
import { vibrate } from './platform/TapAdapter.js';
import { showRewardedAd } from './platform/AdsService.js';
import { CONFIG } from './config.js';
import { preloadCars } from './render/CarAssets.js';
import { preloadScenes } from './render/SceneAssets.js';

const SCENE_THEMES = ['grass', 'city', 'lake', 'mountain', 'snow', 'desert'];

export class App {
  constructor(canvas) {
    this.canvas = canvas;
    this.params = new URLSearchParams(window.location.search);
    if (this.params.get('mock') === '1') window.__FORCE_MOCK__ = true;
    this.debug = this.params.get('debug') === '1';

    this.saveService = new SaveService();
    this.save = this.saveService.loadLocal();
    if (this.params.get('reset') === '1') this.save = this.saveService.reset();
    if (this.params.get('quality')) this.save.settings.quality = this.params.get('quality');

    this.audio = new AudioManager(this.save.settings);
    this.sceneManager = new SceneManager(canvas, this.save.settings.quality);
    this._lastQuality = this.save.settings.quality;
    this.ui = new UIRoot(this, this.save);
    this.leaderboard = new LeaderboardService(this.save, () => this.persist());
    this.session = null;
    this.currentLevelId = null;
    this.state = 'boot';
    this.pointer = null;
    this.persistTimer = null;
    this.lastTime = performance.now();
    this.fpsFrames = 0;
    this.fpsTime = 0;
    this.fps = 60;
    this.autoQualityStage = 0;
    this.pausedByHide = false;
    this.lastResult = null;

    this.bindInput();
    this.bindWindow();
    this.showTitle();
    this.loop();
    this.initCloud();
    this.preloadAssets();
    this.audio.setMood('title');
    this.updateDebug();

    const levelParam = Number(this.params.get('level'));
    if (levelParam) {
      setTimeout(() => this.startLevel(levelParam), 120);
    }

    document.documentElement.dataset.gameReady = '1';
  }

  async preloadAssets() {
    const tiers = [];
    for (let tier = 1; tier <= 20; tier += 1) tiers.push(tier);
    await Promise.allSettled([preloadScenes(SCENE_THEMES), preloadCars(tiers)]);
    if (this.state === 'title') {
      this.sceneManager.setShowcase(Math.max(7, this.save.progress.maxTier || 1));
    }
  }

  bindInput() {
    const canvas = this.canvas;
    canvas.addEventListener('pointerdown', (event) => {
      this.audio.unlock();
      if (this.state !== 'game' || !this.session) return;
      this.pointer = { x: event.clientX, y: event.clientY, time: performance.now() };
      canvas.setPointerCapture?.(event.pointerId);
    });

    canvas.addEventListener('pointerup', (event) => {
      if (!this.pointer || this.state !== 'game' || !this.session) {
        this.pointer = null;
        return;
      }
      const dx = event.clientX - this.pointer.x;
      const dy = event.clientY - this.pointer.y;
      const dist = Math.hypot(dx, dy);
      const elapsed = performance.now() - this.pointer.time;
      this.pointer = null;

      if (dist < 16 && elapsed < 600) {
        this.session.tapAt(event.clientX, event.clientY);
        return;
      }
      if (dist < 18) return;

      let dir;
      if (Math.abs(dx) > Math.abs(dy)) dir = dx > 0 ? 'right' : 'left';
      else dir = dy > 0 ? 'down' : 'up';

      this.hideTutorialAfterMove();
      this.session.move(dir);
    });

    canvas.addEventListener('contextmenu', (event) => event.preventDefault());

    window.addEventListener('keydown', (event) => {
      if (this.state !== 'game' || !this.session) return;
      const key = event.key.toLowerCase();
      const map = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down' };
      if (map[key]) {
        event.preventDefault();
        this.hideTutorialAfterMove();
        this.session.move(map[key]);
      } else if (key === 'escape') {
        this.pauseGame();
      } else if (key === 'u') this.handleBooster('undo');
      else if (key === 'h') this.handleBooster('hammer');
      else if (key === 'k') this.handleBooster('shuffle');
      else if (key === 't') this.handleBooster('hourglass');
    });
  }

  bindWindow() {
    window.addEventListener('resize', () => this.sceneManager.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.sceneManager.resize(), 200));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.persist();
        if (this.session) {
          this.session.setPaused(true);
          this.pausedByHide = true;
        }
        this.audio.pause();
      } else {
        this.audio.resume();
        if (this.pausedByHide && this.session && this.state === 'game') {
          this.pausedByHide = false;
          this.ui.openPause();
        }
      }
    });
    window.addEventListener('pagehide', () => this.persist());
  }

  hideTutorialAfterMove() {
    if (!this.save.settings.tutorialDone) {
      this.save.settings.tutorialDone = true;
      this.ui.hideTutorial();
      this.persist();
    }
  }

  showTitle() {
    if (this.session) {
      this.session.destroy();
      this.session = null;
    }
    this.currentLevelId = null;
    this.state = 'title';
    this.sceneManager.setMood('title');
    this.sceneManager.setMode('title');
    this.sceneManager.setShowcase(Math.max(7, this.save.progress.maxTier || 1));
    this.audio.setMood('title');
    this.ui.save = this.save;
    this.ui.showTitle();
  }

  showLevels() {
    if (this.session) {
      this.session.destroy();
      this.session = null;
    }
    this.state = 'levels';
    this.sceneManager.setMood('title');
    this.sceneManager.setMode('title');
    this.sceneManager.setShowcase(Math.max(7, this.save.progress.maxTier || 1));
    this.audio.setMood('title');
    this.ui.showLevels();
  }

  continueGame() {
    this.audio.play('tap');
    if (this.save.run && getLevel(this.save.run.levelId)) {
      this.startLevel(this.save.run.levelId, this.save.run);
    } else {
      this.startLevel(this.save.progress.unlockedLevel || 1);
    }
  }

  startLevel(id, run = null) {
    const level = getLevel(id);
    if (!level) return;
    this.ui.closeModal();
    if (this.session) {
      this.session.destroy();
      this.session = null;
    }
    this._levelToken = (this._levelToken || 0) + 1;
    const token = this._levelToken;
    this.currentLevelId = id;
    this.state = 'game';
    this.lastResult = null;

    const tiers = [];
    for (let tier = Math.max(1, level.spawnTier); tier <= Math.min(20, level.capTier); tier += 1) tiers.push(tier);
    const scene = level.scene || (
      level.id <= 4 ? 'grass'
        : level.id <= 8 ? 'city'
          : level.id <= 12 ? 'lake'
            : level.id <= 16 ? 'mountain'
              : level.id <= 20 ? 'snow'
                : 'desert'
    );

    Promise.allSettled([preloadCars(tiers), preloadScenes([scene])]).then(() => {
      if (token !== this._levelToken || this.currentLevelId !== id || this.state !== 'game') return;
      this.buildLevel(level, run);
    });
  }

  buildLevel(level, run) {
    this.sceneManager.setMode('game');
    this.sceneManager.fitBoard(level.cols, level.rows);
    this.sceneManager.setMood(level.mood);
    this.audio.setMood(level.mood);
    this.ui.showGame(level);

    this.session = new GameSession({
      sceneManager: this.sceneManager,
      level,
      save: this.save,
      audio: this.audio,
      run,
      callbacks: {
        onHud: (state) => this.ui.updateHUD(state),
        onSettled: (result) => this.handleSettled(result),
        onFail: (info) => this.handleFail(info),
        onWinBanner: (data) => this.ui.showWinBanner(data),
        onHideWinBanner: () => this.ui.hideWinBanner(),
        onToast: (text) => this.ui.toast(text),
        onBoosterChange: () => {
          this.ui.updateHUD(this.session?.getHudState());
          this.persist();
        },
        onAutosave: (runState) => {
          this.save.run = runState;
          this.persistThrottled();
        }
      }
    });

    if (level.id === 1 && !this.save.settings.tutorialDone) {
      this.ui.showTutorial(level.tip);
    } else {
      this.ui.hideTutorial();
    }
    this.audio.play('tap');
  }

  handleFail(info) {
    this.state = 'result';
    this.save.run = null;
    this.persist();
    this.ui.openFail(info);
  }

  handleSettled(result) {
    this.state = 'result';
    this.lastResult = result;
    this.ui.hideWinBanner();
    this.ui.hideTutorial();

    if (result.win) {
      const id = result.level.id;
      const cleared = this.save.progress.clearedLevels;
      const previous = cleared[id] || { stars: 0, bestMoves: null, bestTime: null };
      cleared[id] = {
        stars: Math.max(previous.stars || 0, result.stars),
        bestMoves: result.level.timeLimit
          ? previous.bestMoves
          : Math.min(previous.bestMoves ?? 99999, result.used),
        bestTime: result.level.timeLimit
          ? Math.min(previous.bestTime ?? 99999, result.used)
          : previous.bestTime,
        clearedAt: previous.clearedAt || Date.now()
      };
      this.save.progress.totalStars = Object.values(cleared).reduce((sum, item) => sum + (item.stars || 0), 0);
      this.save.progress.unlockedLevel = Math.min(LEVELS.length, Math.max(this.save.progress.unlockedLevel || 1, id + 1));
      this.save.progress.maxTier = Math.max(this.save.progress.maxTier || 1, result.maxTier);
      this.save.progress.maxTierValue = Math.max(this.save.progress.maxTierValue || 2, getTier(result.maxTier).value);
      this.save.wallet.coins += result.coins;
      if (!previous.stars) {
        const bonus = Number(CONFIG.firstClearCoins) || 0;
        if (bonus > 0) {
          result.coins += bonus;
          result.firstClearBonus = bonus;
          this.save.wallet.coins += bonus;
          this.ui.toast(`首次通关奖励 +${bonus} 金币`);
        }
      }
      this.save.run = null;
      this.persist();
      this.leaderboard.submitIfBetter();
      this.saveService.syncCloud(this.save, true).then((ok) => {
        if (ok) this.ui.toast('进度已保存到云端');
      });
    } else {
      this.save.run = null;
      this.persist();
    }

    this.ui.updateHudCoins(this.save.wallet.coins);
    this.ui.openResult(result);
  }

  nextLevel() {
    this.ui.closeModal();
    if (!this.lastResult) return;
    const nextId = this.lastResult.level.id + 1;
    const next = getLevel(nextId);
    if (next && next.id <= (this.save.progress.unlockedLevel || 1)) this.startLevel(nextId);
    else this.toLevels();
  }

  retryLevel() {
    this.ui.closeModal();
    if (this.currentLevelId) this.startLevel(this.currentLevelId);
  }

  toLevels() {
    this.ui.closeModal();
    if (this.session) {
      this.session.destroy();
      this.session = null;
    }
    this.state = 'levels';
    this.currentLevelId = null;
    this.persist();
    this.sceneManager.setMood('title');
    this.sceneManager.setMode('title');
    this.sceneManager.setShowcase(Math.max(7, this.save.progress.maxTier || 1));
    this.audio.setMood('title');
    this.ui.showLevels();
  }

  pauseGame() {
    if (this.state !== 'game' || !this.session) return;
    if (!['playing', 'wonPending', 'hammer'].includes(this.session.state)) return;
    this.session.setPaused(true);
    this.audio.play('tap');
    this.ui.openPause();
  }

  resumeGame() {
    this.ui.closeModal();
    if (this.session) this.session.setPaused(false);
    this.audio.play('tap');
  }

  handleBooster(type) {
    if (this.state !== 'game' || !this.session) return;
    if (this.session.level.noBoosters) {
      this.ui.toast('本关禁用道具');
      return;
    }
    const count = this.save.boosters[type] || 0;
    if (count <= 0) {
      this.session.setPaused(true);
      this.ui.openShop(type, () => this.session?.setPaused(false), () => this.watchRewardAd());
      return;
    }
    const result = this.session.useBooster(type);
    if (result === 'ok') {
      this.ui.updateHUD(this.session.getHudState());
      this.persist();
    } else if (result === 'empty') {
      this.ui.updateHUD(this.session.getHudState());
    }
  }

  buyBooster(type) {
    const meta = BOOSTER_META[type];
    if (!meta) return;
    if (this.save.wallet.coins < meta.price) {
      this.ui.toast('金币不够，再去修几辆车吧');
      this.audio.play('invalid');
      return;
    }
    this.save.wallet.coins -= meta.price;
    this.save.boosters[type] = (this.save.boosters[type] || 0) + 1;
    this.persist();
    this.ui.closeModal();
    this.ui.toast(`已购买${meta.name}`);
    this.audio.play('coin');
    if (this.session) {
      this.session.setPaused(false);
      this.ui.updateHUD(this.session.getHudState());
    }
  }

  claimDaily() {
    const d = new Date();
    const today = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    if (this.save.wallet.lastDailyClaim === today) {
      this.ui.toast('今天的金币已经领过了');
      return;
    }
    const coins = Number(CONFIG.dailyCoins) || 200;
    this.save.wallet.coins += coins;
    this.save.wallet.lastDailyClaim = today;
    this.persist();
    this.ui.updateHudCoins(this.save.wallet.coins);
    this.ui.updateDailyButton();
    this.ui.toast(`每日金币 +${coins}`);
    this.audio.play('coin');
  }

  async watchRewardAd() {
    const coins = Number(CONFIG.rewardAdCoins) || 500;
    const result = await showRewardedAd();
    if (!result.ok) {
      if (result.reason === 'unavailable') this.ui.toast('广告未开通，需在 TapTap 小游戏内运行');
      else if (result.reason === 'canceled') this.ui.toast('完整观看广告才能领取金币');
      else this.ui.toast('广告加载失败，请稍后再试');
      return false;
    }
    this.save.wallet.coins += coins;
    this.persist();
    this.ui.updateHudCoins(this.save.wallet.coins);
    this.ui.toast(`看广告获得 ${coins} 金币`);
    this.audio.play('coin');
    return true;
  }

  reviveWithHourglass() {
    if (!this.session) return;
    const ok = this.session.reviveWithHourglass();
    if (ok) {
      this.state = 'game';
      this.session.setPaused(false);
      this.ui.updateHUD(this.session.getHudState());
    } else {
      this.ui.toast('没有沙漏了');
    }
  }

  openCollection() {
    this.audio.play('tap');
    this.ui.openCollection();
  }

  openLeaderboard() {
    this.audio.play('tap');
    if (this.leaderboard.openNative()) return;
    this.ui.openLeaderboard(this.leaderboard.mockRows());
  }

  openSettings(fromPause = false) {
    this.audio.play('tap');
    this.ui.openSettings(fromPause);
  }

  openFeedback() {
    this.audio.play('tap');
    this.ui.openFeedback();
  }

  applySettings() {
    this.audio.setVolumes(this.save.settings.bgm, this.save.settings.sfx);
    const quality = this.save.settings.quality;
    if (quality !== this._lastQuality) {
      this._lastQuality = quality;
      this.sceneManager.setQuality(quality);
    }
    this.persist();
  }

  resetGame() {
    this.saveService.reset();
    try { localStorage.removeItem('cardream_save_v1'); } catch (error) { /* ignore */ }
    window.location.reload();
  }

  persist() {
    this.saveService.saveLocal(this.save);
    this.ui.updateHudCoins(this.save.wallet.coins);
  }

  persistThrottled() {
    if (this.persistTimer) return;
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      this.persist();
    }, 700);
  }

  async initCloud() {
    const cloud = await this.saveService.loadCloudRemote();
    if (!cloud) return;
    if ((cloud.updatedAt || 0) <= (this.save.updatedAt || 0)) return;
    this.save = mergeSave(defaultSave(), cloud);
    this.saveService.saveLocal(this.save);
    this.ui.save = this.save;
    this.leaderboard.save = this.save;
    if (this.state === 'title') {
      this.ui.showTitle();
      this.sceneManager.setShowcase(Math.max(7, this.save.progress.maxTier || 1));
      this.ui.toast('已载入云端存档');
    }
  }

  updateDebug() {
    if (!this.debug) return;
    const info = this.sceneManager.renderer.info.render;
    const ui = document.getElementById('ui');
    const uiWidth = ui ? Math.round(ui.getBoundingClientRect().width) : 0;
    this.ui.setDebug(`${window.innerWidth}×${window.innerHeight} ui:${uiWidth} · FPS ${this.fps.toFixed(0)} · calls ${info.calls} · tris ${info.triangles}`);
  }

  loop(now = performance.now()) {
    requestAnimationFrame((t) => this.loop(t));
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    this.sceneManager.update(dt);
    if (this.session) this.session.update(dt);
    this.sceneManager.render();

    this.fpsFrames += 1;
    this.fpsTime += dt;
    if (this.fpsTime >= 0.5) {
      this.fps = this.fpsFrames / this.fpsTime;
      this.fpsFrames = 0;
      this.fpsTime = 0;
      this.updateDebug();
      this.adaptQuality();
    }
  }

  adaptQuality() {
    if (this.debug || this.params.get('quality')) return;
    if (this.save.settings.quality !== 'auto' || this.state !== 'game') return;
    if (this.fps < 44 && this.autoQualityStage === 0) {
      this.autoQualityStage = 1;
      this.sceneManager.setQuality('medium');
    } else if (this.fps < 30 && this.autoQualityStage === 1) {
      this.autoQualityStage = 2;
      this.sceneManager.setQuality('low');
    }
  }
}
