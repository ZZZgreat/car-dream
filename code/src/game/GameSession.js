import * as THREE from 'three';
import { Board } from './Board.js';
import { getTier, MAX_TIER } from '../data/tiers.js';
import { TileView } from '../render/TileView.js';
import { clamp, wait, mulberry32, shuffleArray } from '../utils/tween.js';
import { vibrate, vibrateLong } from '../platform/TapAdapter.js';

const PITCH = 1.12;

export class GameSession {
  constructor({ sceneManager, level, save, audio, callbacks, run = null }) {
    this.sceneManager = sceneManager;
    this.level = level;
    this.save = save;
    this.audio = audio;
    this.callbacks = callbacks;
    this.effects = sceneManager.effects;

    this.seed = run?.seed ?? ((Date.now() ^ (level.id * 2654435761)) >>> 0);
    this.rng = mulberry32(this.seed);

    this.board = new Board(level.cols, level.rows, level.capTier);
    for (const [col, row] of level.blocked || []) this.board.addBlocked(col, row, 2);

    this.score = run?.score || 0;
    this.movesLeft = run?.movesLeft ?? level.moves;
    this.timeLeft = run?.timeLeft ?? level.timeLimit ?? null;
    this.movesUsed = run?.movesUsed || 0;
    this.maxCombo = run?.maxCombo || 1;
    this.lastCombo = 1;
    this.usedBooster = run?.usedBooster || false;
    this.targetReached = run?.targetReached || false;
    this.state = 'playing';
    this.busy = false;
    this.paused = false;
    this.hammerMode = false;
    this.history = [];
    this.startedAt = run?.startedAt || Date.now();
    this.views = new Map();
    this.blockerViews = new Map();
    this.uiTimer = 0;

    const scene = level.scene || (
      level.id <= 4 ? 'grass'
        : level.id <= 8 ? 'city'
          : level.id <= 12 ? 'lake'
            : level.id <= 16 ? 'mountain'
              : level.id <= 20 ? 'snow'
                : 'desert'
    );
    this.stage = sceneManager.createBoardStage(level.cols, level.rows, scene);
    sceneManager.setBoardStage(this.stage);
    this.tilesGroup = this.stage.userData.tiles;
    this.blockersGroup = this.stage.userData.blockers;

    if (run?.board) {
      this.board = Board.fromSerialized(run.board);
    } else {
      this.placeSeeds();
    }

    this.buildBlockerViews();
    this.buildViews(Boolean(run));
    this.updateHud();
    this.saveRun();
  }

  placeSeeds() {
    const cells = shuffleArray(this.board.availableCells(), this.rng);
    const maxSeeds = Math.max(4, cells.length - 4);
    const seedList = [];
    for (const [tier, count] of this.level.seeds || []) {
      for (let i = 0; i < count; i += 1) seedList.push(tier);
    }
    const limited = seedList.slice(0, maxSeeds);
    limited.forEach((tier, index) => {
      const cell = cells[index];
      if (cell) this.board.addTile(tier, cell.col, cell.row);
    });
  }

  buildBlockerViews() {
    for (const group of this.blockerViews.values()) {
      if (group.parent) group.parent.remove(group);
      for (const geometry of group.userData.geometries || []) geometry.dispose();
    }
    this.blockerViews.clear();
    for (const [key, block] of this.board.blocked) {
      const view = this.sceneManager.makeRoadblock(block.col, block.row, this.level.cols, this.level.rows);
      this.blockersGroup.add(view);
      this.blockerViews.set(key, view);
    }
  }

  buildViews(fromRun = false) {
    for (const view of this.views.values()) {
      if (view.group.parent) view.group.parent.remove(view.group);
    }
    this.views.clear();
    let index = 0;
    for (const tile of this.board.tiles) {
      const view = new TileView(tile.tier, tile.col, tile.row, {
        cols: this.level.cols,
        rows: this.level.rows,
        outline: this.sceneManager.quality !== 'low'
      });
      this.tilesGroup.add(view.group);
      this.views.set(tile.id, view);
      if (fromRun) view.popIn(Math.min(220, index * 18));
      else view.dropIn(Math.min(320, index * 22));
      index += 1;
    }
  }

  cellWorld(col, row) {
    const x = (col - (this.level.cols - 1) / 2) * PITCH;
    const z = (row - (this.level.rows - 1) / 2) * PITCH;
    return new THREE.Vector3(x, 0.25, z);
  }

  getHudState() {
    const maxTier = this.board.highestTier();
    const targetDef = getTier(this.level.targetTier);
    const currentDef = getTier(maxTier || 1);
    const progress = this.level.targetTier <= 1
      ? 1
      : clamp((maxTier - 1) / (this.level.targetTier - 1), 0, 1);
    return {
      levelId: this.level.id,
      levelName: this.level.name,
      coins: this.save.wallet.coins,
      targetTier: this.level.targetTier,
      targetName: targetDef.name,
      targetValue: targetDef.value,
      progress,
      maxTier,
      maxTierName: currentDef.name,
      movesLeft: this.movesLeft,
      movesUsed: this.movesUsed,
      timeLeft: this.timeLeft,
      timeLimit: this.level.timeLimit || null,
      combo: this.lastCombo,
      score: Math.round(this.score),
      boosters: { ...this.save.boosters },
      hammerMode: this.hammerMode,
      noBoosters: Boolean(this.level.noBoosters)
    };
  }

  updateHud() {
    this.callbacks.onHud?.(this.getHudState());
  }

  snapshot() {
    return {
      board: this.board.serialize(),
      score: this.score,
      movesLeft: this.movesLeft,
      movesUsed: this.movesUsed,
      maxCombo: this.maxCombo,
      targetReached: this.targetReached,
      usedBooster: this.usedBooster
    };
  }

  async move(dir) {
    if (this.state !== 'playing' || this.busy || this.hammerMode) return;
    const snapshot = this.snapshot();
    const plan = this.board.move(dir);
    if (!plan.changed) {
      this.audio.play('invalid');
      this.sceneManager.shake(0.035, 0.12);
      return;
    }

    this.history.push(snapshot);
    if (this.history.length > 4) this.history.shift();

    this.busy = true;
    this.movesUsed += 1;
    this.save.stats.moves = (this.save.stats.moves || 0) + 1;
    if (!this.level.timeLimit) this.movesLeft = Math.max(0, this.movesLeft - 1);
    this.audio.play('slide');

    const slidePromises = plan.slides.map((slide) => {
      const view = this.views.get(slide.tile.id);
      return view ? view.slideTo(slide.col, slide.row, 140) : Promise.resolve();
    });
    await Promise.all(slidePromises);
    await wait(110);

    for (const merge of plan.merges) {
      const viewA = this.views.get(merge.a.id);
      const viewB = this.views.get(merge.b.id);
      if (viewA) { viewA.popOut(); this.views.delete(merge.a.id); }
      if (viewB) { viewB.popOut(); this.views.delete(merge.b.id); }
    }

    await wait(70);

    let mergeIndex = 0;
    for (const tile of plan.created) {
      const view = new TileView(tile.tier, tile.col, tile.row, {
        cols: this.level.cols,
        rows: this.level.rows,
        outline: this.sceneManager.quality !== 'low'
      });
      this.tilesGroup.add(view.group);
      this.views.set(tile.id, view);
      view.popIn(mergeIndex * 26);

      const palette = getTier(tile.tier).palette;
      const pos = this.cellWorld(tile.col, tile.row);
      this.effects.burst(pos, palette.body, tile.tier >= 13 ? 20 : 12, {
        speed: 1.15 + tile.tier * 0.03,
        size: 0.16 + tile.tier * 0.004,
        life: 0.55
      });
      this.effects.burst(pos, palette.accent, 6, { speed: 0.8, size: 0.12, life: 0.4 });
      if (tile.tier >= 10) this.effects.ring(pos, palette.accent, { scale: 1 + tile.tier * 0.02 });
      if (tile.tier >= 15) this.sceneManager.punch(1.1);
      if (tile.tier >= 17) this.sceneManager.shake(0.06, 0.2);
      this.audio.play('merge', { tier: tile.tier });
      if (this.save.settings.vibrate) vibrate(tile.tier >= 13 ? 'medium' : 'light');

      if (!this.save.collection.unlockedTiers.includes(tile.tier)) {
        this.save.collection.unlockedTiers.push(tile.tier);
        this.save.collection.firstUnlockAt[tile.tier] = Date.now();
      }
      this.save.progress.maxTier = Math.max(this.save.progress.maxTier, tile.tier);
      this.save.progress.maxTierValue = Math.max(this.save.progress.maxTierValue, getTier(tile.tier).value);
      this.save.stats.merges = (this.save.stats.merges || 0) + 1;
      mergeIndex += 1;
    }

    this.save.stats.bestCombo = Math.max(this.save.stats.bestCombo || 1, plan.combo);

    for (const block of plan.broken) {
      const key = `${block.col},${block.row}`;
      const view = this.blockerViews.get(key);
      if (view) {
        const pos = this.cellWorld(block.col, block.row);
        this.effects.burst(pos, '#A8845C', 16, { speed: 1.4, size: 0.16, life: 0.6 });
        if (view.parent) view.parent.remove(view);
        for (const geometry of view.userData.geometries || []) geometry.dispose();
        this.blockerViews.delete(key);
      }
    }

    const spawned = this.board.spawn(this.level.spawnTier, this.rng);
    if (spawned) {
      const view = new TileView(spawned.tier, spawned.col, spawned.row, {
        cols: this.level.cols,
        rows: this.level.rows,
        outline: this.sceneManager.quality !== 'low'
      });
      this.tilesGroup.add(view.group);
      this.views.set(spawned.id, view);
      view.dropIn(0);
      this.audio.play('spawn');
    }

    if (this.level.conveyorEvery && this.movesUsed % this.level.conveyorEvery === 0) {
      const extra = this.board.spawn(this.level.spawnTier, this.rng);
      if (extra) {
        const view = new TileView(extra.tier, extra.col, extra.row, {
          cols: this.level.cols,
          rows: this.level.rows,
          outline: this.sceneManager.quality !== 'low'
        });
        this.tilesGroup.add(view.group);
        this.views.set(extra.id, view);
        view.dropIn(80);
      }
    }

    this.score += plan.score;
    this.lastCombo = plan.combo;
    this.maxCombo = Math.max(this.maxCombo, plan.combo);
    if (plan.combo >= 3) {
      this.audio.play('combo');
      if (this.save.settings.vibrate) vibrate('medium');
    }

    this.updateHud();
    this.saveRun();
    this.callbacks.onProgress?.();
    await wait(230);
    this.busy = false;
    this.evaluate();
  }

  evaluate() {
    if (this.state === 'settled' || this.state === 'failed') return;
    const maxTier = this.board.highestTier();

    if (maxTier >= this.level.targetTier && !this.targetReached) {
      this.targetReached = true;
      this.state = 'wonPending';
      this.audio.play('target');
      this.callbacks.onWinBanner?.({
        level: this.level,
        targetName: getTier(this.level.targetTier).name,
        canContinue: this.level.capTier > this.level.targetTier
      });
      this.saveRun();
      return;
    }

    if (this.level.timeLimit && this.timeLeft <= 0 && !this.targetReached) {
      this.fail('time');
      return;
    }

    if (!this.level.timeLimit && this.movesLeft <= 0) {
      if (this.targetReached) this.settle(true);
      else this.fail('moves');
      return;
    }

    if (!this.board.hasMoves()) {
      if (this.targetReached) this.settle(true);
      else this.fail('deadlock');
      return;
    }

    if (this.targetReached && maxTier >= this.level.capTier) {
      this.settle(true);
    }
  }

  continueAfterWin() {
    if (this.state !== 'wonPending') return;
    this.callbacks.onHideWinBanner?.();
    this.state = 'playing';
    if (this.board.highestTier() >= this.level.capTier) this.settle(true);
    else if (!this.level.timeLimit && this.movesLeft <= 0) this.settle(true);
    else if (!this.board.hasMoves()) this.settle(true);
    else {
      this.updateHud();
      this.saveRun();
    }
  }

  finishNow() {
    if (this.state === 'wonPending') {
      this.callbacks.onHideWinBanner?.();
      this.settle(true);
    }
  }

  calcStars(win) {
    if (!win) return 0;
    const used = this.level.timeLimit ? (this.level.timeLimit - (this.timeLeft || 0)) : this.movesUsed;
    let stars = 1;
    if (used <= this.level.par2) stars = 2;
    if (used <= this.level.par3) stars = 3;
    const special = this.level.special3;
    if (special === 'noBooster' && !this.usedBooster) stars = 3;
    if (special === 'combo3' && this.maxCombo >= 3) stars = 3;
    if (special === 'cap' && this.board.highestTier() >= this.level.capTier) stars = 3;
    if (special === 'combo5' && this.maxCombo >= 5) stars = 3;
    return stars;
  }

  settle(win) {
    if (this.state === 'settled') return;
    this.state = 'settled';
    this.hammerMode = false;
    this.callbacks.onHideWinBanner?.();
    const stars = this.calcStars(win);
    const used = this.level.timeLimit
      ? Math.round(this.level.timeLimit - (this.timeLeft || 0))
      : this.movesUsed;
    const result = {
      win,
      stars,
      score: Math.round(this.score),
      maxTier: this.board.highestTier(),
      maxCombo: this.maxCombo,
      used,
      usedBooster: this.usedBooster,
      level: this.level,
      reason: null
    };
    if (win) {
      this.audio.play('win');
      if (this.save.settings.vibrate) vibrateLong();
    }
    this.callbacks.onSettled?.(result);
  }

  fail(reason) {
    if (this.state === 'failed' || this.state === 'settled') return;
    this.state = 'failed';
    this.hammerMode = false;
    this.audio.play('fail');
    if (this.save.settings.vibrate) vibrate('heavy');
    this.callbacks.onFail?.({
      reason,
      level: this.level,
      maxTier: this.board.highestTier(),
      targetTier: this.level.targetTier,
      movesLeft: this.movesLeft,
      timeLeft: this.timeLeft
    });
  }

  reviveWithHourglass() {
    if ((this.save.boosters.hourglass || 0) <= 0) return false;
    this.save.boosters.hourglass -= 1;
    this.save.stats.boostersUsed = (this.save.stats.boostersUsed || 0) + 1;
    this.usedBooster = true;
    if (this.level.timeLimit) this.timeLeft = Math.max(20, this.timeLeft || 0) + 20;
    else this.movesLeft += 5;
    this.state = 'playing';
    this.callbacks.onBoosterChange?.();
    this.updateHud();
    this.saveRun();
    return true;
  }

  useBooster(type) {
    if (this.state !== 'playing') return 'state';
    if (this.level.noBoosters) {
      this.callbacks.onToast?.('本关禁用道具');
      return 'disabled';
    }
    if ((this.save.boosters[type] || 0) <= 0) return 'empty';

    if (type === 'undo') {
      if (!this.history.length) {
        this.callbacks.onToast?.('还没有可以撤销的步骤');
        return 'empty';
      }
      this.save.boosters.undo -= 1;
      this.save.stats.boostersUsed = (this.save.stats.boostersUsed || 0) + 1;
      this.usedBooster = true;
      const snap = this.history.pop();
      this.board = Board.fromSerialized(snap.board);
      this.score = snap.score;
      this.movesLeft = snap.movesLeft;
      this.movesUsed = snap.movesUsed;
      this.maxCombo = snap.maxCombo;
      this.targetReached = snap.targetReached;
      this.buildBlockerViews();
      this.buildViews(true);
      this.audio.play('undo');
      this.callbacks.onBoosterChange?.();
      this.updateHud();
      this.saveRun();
      return 'ok';
    }

    if (type === 'hammer') {
      this.hammerMode = true;
      this.state = 'hammer';
      this.callbacks.onToast?.('点击要敲掉的方块');
      this.updateHud();
      return 'ok';
    }

    if (type === 'shuffle') {
      this.save.boosters.shuffle -= 1;
      this.save.stats.boostersUsed = (this.save.stats.boostersUsed || 0) + 1;
      this.usedBooster = true;
      this.shuffleBoard();
      this.audio.play('shuffle');
      this.callbacks.onBoosterChange?.();
      this.updateHud();
      this.saveRun();
      return 'ok';
    }

    if (type === 'hourglass') {
      this.save.boosters.hourglass -= 1;
      this.save.stats.boostersUsed = (this.save.stats.boostersUsed || 0) + 1;
      this.usedBooster = true;
      if (this.level.timeLimit) this.timeLeft = (this.timeLeft || 0) + 20;
      else this.movesLeft += 5;
      this.audio.play('hourglass');
      this.callbacks.onBoosterChange?.();
      this.updateHud();
      this.saveRun();
      return 'ok';
    }

    return 'empty';
  }

  shuffleBoard() {
    const occupied = [];
    const tiers = [];
    for (const tile of this.board.tiles) {
      occupied.push({ col: tile.col, row: tile.row });
      tiers.push(tile.tier);
    }
    for (const tile of Array.from(this.board.tiles)) this.board.removeTile(tile);
    shuffleArray(tiers, this.rng);
    occupied.forEach((cell, index) => {
      this.board.addTile(tiers[index], cell.col, cell.row);
    });
    this.buildViews(true);
    this.effects.ring(new THREE.Vector3(0, 0.15, 0), '#E8B44A', { scale: 3.2 });
  }

  cancelHammer() {
    if (this.state !== 'hammer') return;
    this.hammerMode = false;
    this.state = 'playing';
    this.updateHud();
  }

  tapAt(clientX, clientY) {
    if (this.state !== 'playing' && this.state !== 'hammer') return;
    const picked = this.pickCell(clientX, clientY);
    if (!picked || !picked.tile) return;

    if (this.state === 'hammer') {
      if ((this.save.boosters.hammer || 0) <= 0) return;
      this.save.boosters.hammer -= 1;
      this.save.stats.boostersUsed = (this.save.stats.boostersUsed || 0) + 1;
      this.usedBooster = true;
      const tile = picked.tile;
      const view = this.views.get(tile.id);
      const pos = this.cellWorld(tile.col, tile.row);
      this.board.removeTile(tile);
      if (view) {
        this.views.delete(tile.id);
        view.popOut();
      }
      this.effects.burst(pos, getTier(tile.tier).palette.body, 18, { speed: 1.6, size: 0.2, life: 0.6 });
      this.audio.play('hammer');
      if (this.save.settings.vibrate) vibrate('medium');
      this.hammerMode = false;
      this.state = 'playing';
      this.callbacks.onBoosterChange?.();
      this.updateHud();
      this.saveRun();
      setTimeout(() => this.evaluate(), 220);
      return;
    }

    const tierDef = getTier(picked.tile.tier);
    this.callbacks.onToast?.(`${tierDef.name} · ${tierDef.value}`);
    this.audio.play('tap');
    const view = this.views.get(picked.tile.id);
    view?.pulse();
  }

  pickCell(clientX, clientY) {
    const camera = this.sceneManager.camera;
    const rect = this.sceneManager.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.04);
    const point = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(plane, point)) return null;
    const col = Math.round(point.x / PITCH + (this.level.cols - 1) / 2);
    const row = Math.round(point.z / PITCH + (this.level.rows - 1) / 2);
    if (col < 0 || col >= this.level.cols || row < 0 || row >= this.level.rows) return null;
    return { col, row, tile: this.board.tileAt(col, row) };
  }

  update(dt) {
    if (this.paused) return;
    if (this.state !== 'playing') return;
    if (this.level.timeLimit) {
      this.timeLeft -= dt;
      this.uiTimer += dt;
      if (this.uiTimer > 0.2) {
        this.uiTimer = 0;
        this.updateHud();
      }
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        this.updateHud();
        this.fail('time');
      }
    }
  }

  setPaused(paused) {
    this.paused = paused;
  }

  saveRun() {
    this.callbacks.onAutosave?.(this.getRunState());
  }

  getRunState() {
    return {
      levelId: this.level.id,
      board: this.board.serialize(),
      movesLeft: this.movesLeft,
      timeLeft: this.timeLeft,
      movesUsed: this.movesUsed,
      score: this.score,
      maxCombo: this.maxCombo,
      targetReached: this.targetReached,
      usedBooster: this.usedBooster,
      seed: this.seed,
      startedAt: this.startedAt
    };
  }

  destroy() {
    this.state = 'destroyed';
    for (const view of this.views.values()) view.dispose();
    this.views.clear();
    for (const group of this.blockerViews.values()) {
      for (const geometry of group.userData.geometries || []) geometry.dispose();
    }
    this.blockerViews.clear();
    this.sceneManager.disposeBoardStage(this.stage);
  }
}
