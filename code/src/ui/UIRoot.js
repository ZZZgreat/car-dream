import { LEVELS, getLevel } from '../data/levels.js';
import { TIERS, getTier } from '../data/tiers.js';
import { BOOSTER_META, BOOSTER_ORDER } from '../data/balance.js';
import { ACHIEVEMENTS, achievementProgress, achievementUnlockedCount } from '../data/achievements.js';
import { formatNumber, formatTime } from '../utils/tween.js';
import { getThumbnail } from '../render/thumbnails.js';
import { CONFIG } from '../config.js';

const FEEDBACK_TYPES = [
  ['bug', '遇到问题'],
  ['idea', '玩法建议'],
  ['level', '关卡太难'],
  ['other', '其他']
];

function deviceSummary() {
  const ua = navigator.userAgent || '';
  const os = /Windows/.test(ua) ? 'Windows'
    : /Android/.test(ua) ? 'Android'
      : /iPhone|iPad|iPod/.test(ua) ? 'iOS'
        : /Mac OS X/.test(ua) ? 'macOS'
          : /Linux/.test(ua) ? 'Linux' : '未知系统';
  const browser = /Edg\//.test(ua) ? 'Edge'
    : /Chrome\//.test(ua) ? 'Chrome'
      : /Firefox\//.test(ua) ? 'Firefox'
        : /Safari\//.test(ua) ? 'Safari' : '未知浏览器';
  return `${os} · ${browser} · ${window.innerWidth}×${window.innerHeight}`;
}

async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (error) {
    // 部分环境禁用剪贴板 API，降级处理
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.cssText = 'position:fixed;left:-9999px;top:0;';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch (error) {
    return false;
  }
}

const ICONS = {
  undo: '<path d="M7 7H3v-4"/><path d="M3.5 7.5A8 8 0 1 1 4 17"/>',
  hammer: '<path d="M14 4l6 6-3 3-6-6z"/><path d="M11 7L4 14l3 3 7-7"/><path d="M3 21l3-3"/>',
  shuffle: '<path d="M4 7h4l8 10h4"/><path d="M17 14l3 3-3 3"/><path d="M4 17h4l2-2.5"/><path d="M14 8h2l3 3"/>',
  hourglass: '<path d="M7 3h10M7 21h10"/><path d="M8 3c0 5 4 5 4 9s-4 4-4 9"/><path d="M16 3c0 5-4 5-4 9s4 4 4 9"/>'
};

function svgIcon(type) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[type] || ''}</svg>`;
}

export class UIRoot {
  constructor(app, save) {
    this.app = app;
    this.save = save;
    this.modal = null;
    this.toastTimer = null;
    this.el = {
      title: document.getElementById('screen-title'),
      levels: document.getElementById('screen-levels'),
      hud: document.getElementById('hud'),
      modalRoot: document.getElementById('modal-root'),
      toastRoot: document.getElementById('toast'),
      flash: document.getElementById('flash'),
      levelList: document.getElementById('level-list'),
      levelsProgress: document.getElementById('levels-progress'),
      levelsCoins: document.getElementById('levels-coins'),
      titleBest: document.getElementById('title-best'),
      btnContinue: document.getElementById('btn-continue'),
      levelNo: document.getElementById('hud-level-no'),
      levelName: document.getElementById('hud-level-name'),
      coins: document.getElementById('hud-coins'),
      targetTier: document.getElementById('target-tier'),
      targetName: document.getElementById('target-name'),
      targetValue: document.getElementById('target-value'),
      targetBar: document.getElementById('target-bar'),
      movesLeft: document.getElementById('moves-left'),
      movesLabel: document.getElementById('moves-label'),
      combo: document.getElementById('combo-pill'),
      score: document.getElementById('score-value'),
      tutorial: document.getElementById('tutorial'),
      winBanner: document.getElementById('win-banner'),
      boosterBar: document.getElementById('booster-bar')
    };
    this.bindStatic();
  }

  bindStatic() {
    const on = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', fn);
    };
    on('btn-continue', () => this.app.continueGame());
    on('btn-levels', () => this.app.showLevels());
    on('btn-collection', () => this.app.openCollection());
    on('btn-leaderboard', () => this.app.openLeaderboard());
    on('btn-achievements', () => this.app.openAchievements());
    on('btn-settings', () => this.app.openSettings());
    on('btn-feedback', () => this.app.openFeedback());
    on('btn-levels-back', () => this.app.showTitle());
    on('btn-pause', () => this.app.pauseGame());
    on('btn-win-continue', () => this.app.session?.continueAfterWin());
    on('btn-win-finish', () => this.app.session?.finishNow());

    if (this.el.boosterBar) {
      this.el.boosterBar.querySelectorAll('[data-booster]').forEach((button) => {
        button.addEventListener('click', () => {
          this.app.handleBooster(button.dataset.booster);
        });
      });
    }
  }

  hideScreens() {
    this.el.title?.classList.add('hidden');
    this.el.levels?.classList.add('hidden');
  }

  hideGame() {
    this.el.hud?.classList.add('hidden');
    this.hideWinBanner();
    this.hideTutorial();
  }

  showTitle() {
    this.hideGame();
    this.hideScreens();
    this.el.title?.classList.remove('hidden');
    const save = this.save;
    const maxTier = save.progress.maxTier || 1;
    const best = getTier(maxTier);
    const showcase = maxTier < 7 ? getTier(7) : best;
    const clearedCount = Object.keys(save.progress.clearedLevels || {}).length;
    if (this.el.titleBest) {
      this.el.titleBest.textContent = maxTier < 7
        ? `车库展示 · ${showcase.name} T${showcase.tier} · 已通关 ${clearedCount} 关`
        : `最高车阶 · ${best.name} T${best.tier} · 已通关 ${clearedCount} 关`;
    }
    if (this.el.btnContinue) {
      if (save.run) {
        const level = getLevel(save.run.levelId);
        this.el.btnContinue.textContent = `继续 · 第 ${save.run.levelId} 关 ${level?.name || ''}`;
      } else {
        this.el.btnContinue.textContent = '开始修车';
      }
    }
    this.closeModal();
  }

  showLevels() {
    this.hideGame();
    this.hideScreens();
    this.el.levels?.classList.remove('hidden');
    this.renderLevels();
  }

  showGame(level) {
    this.hideScreens();
    this.el.hud?.classList.remove('hidden');
    if (this.el.levelNo) this.el.levelNo.textContent = `第 ${level.id} 关`;
    if (this.el.levelName) this.el.levelName.textContent = level.name;
    this.hideWinBanner();
    this.updateHudCoins(this.save.wallet.coins);
  }

  renderLevels() {
    if (!this.el.levelList) return;
    const cleared = this.save.progress.clearedLevels || {};
    const unlocked = this.save.progress.unlockedLevel || 1;
    const completed = Object.keys(cleared).length;
    if (this.el.levelsProgress) this.el.levelsProgress.textContent = `已通关 ${completed} / ${LEVELS.length} 关 · ${this.save.progress.totalStars || 0} 颗星`;
    if (this.el.levelsCoins) this.el.levelsCoins.textContent = formatNumber(this.save.wallet.coins);
    this.el.levelList.innerHTML = LEVELS.map((level) => {
      const isUnlocked = level.id <= unlocked;
      const record = cleared[level.id];
      const stars = record?.stars || 0;
      const target = getTier(level.targetTier);
      const starText = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`;
      return `
        <button class="level-card ${isUnlocked ? '' : 'locked'} ${record ? 'cleared' : ''}" data-level="${level.id}" ${isUnlocked ? '' : 'disabled'}>
          <span class="level-index">${String(level.id).padStart(2, '0')}</span>
          <span class="level-body">
            <span class="level-title">${level.name}${level.id > 20 ? '<i class="tag">挑战</i>' : ''}</span>
            <span class="level-target">目标 · ${target.name} ${formatNumber(target.value)}</span>
            <span class="level-stars">${starText}</span>
          </span>
          <span class="level-go">${isUnlocked ? (record ? '重玩' : '进入') : '锁定'}</span>
        </button>
      `;
    }).join('');

    this.el.levelList.querySelectorAll('[data-level]').forEach((button) => {
      button.addEventListener('click', () => {
        const id = Number(button.dataset.level);
        if (id <= unlocked) this.app.startLevel(id);
      });
    });
  }

  updateHudCoins(coins) {
    if (this.el.coins) this.el.coins.textContent = formatNumber(coins);
    if (this.el.levelsCoins) this.el.levelsCoins.textContent = formatNumber(coins);
  }

  updateHUD(state) {
    if (!state) return;
    this.updateHudCoins(state.coins);
    if (this.el.targetTier) this.el.targetTier.textContent = `T${state.targetTier}`;
    if (this.el.targetName) this.el.targetName.textContent = state.targetName;
    if (this.el.targetValue) this.el.targetValue.textContent = formatNumber(state.targetValue);
    if (this.el.targetBar) this.el.targetBar.style.width = `${Math.round(state.progress * 100)}%`;
    if (this.el.score) this.el.score.textContent = formatNumber(state.score);

    if (this.el.movesLeft) {
      if (state.timeLimit) {
        this.el.movesLeft.textContent = formatTime(state.timeLeft || 0);
        if (this.el.movesLabel) this.el.movesLabel.textContent = '剩余';
        this.el.movesLeft.classList.toggle('urgent', (state.timeLeft || 0) <= 30);
      } else {
        this.el.movesLeft.textContent = String(Math.max(0, state.movesLeft));
        if (this.el.movesLabel) this.el.movesLabel.textContent = '步数';
        this.el.movesLeft.classList.toggle('urgent', state.movesLeft <= 5);
      }
    }

    if (this.el.combo) {
      const show = state.combo >= 2;
      this.el.combo.classList.toggle('visible', show);
      this.el.combo.textContent = `连击 ×${state.combo}`;
    }

    this.updateBoosterCounts(state.boosters, state.noBoosters);
    if (this.el.hud) this.el.hud.classList.toggle('hammer-mode', state.hammerMode);
  }

  updateBoosterCounts(boosters, noBoosters) {
    if (!this.el.boosterBar) return;
    this.el.boosterBar.classList.toggle('disabled', Boolean(noBoosters));
    this.el.boosterBar.querySelectorAll('[data-booster]').forEach((button) => {
      const type = button.dataset.booster;
      const count = boosters?.[type] ?? 0;
      const countEl = button.querySelector('.count');
      if (countEl) countEl.textContent = count > 0 ? count : '购买';
      button.classList.toggle('empty', count <= 0);
      button.disabled = Boolean(noBoosters);
    });
  }

  showTutorial(text) {
    if (!this.el.tutorial) return;
    const label = this.el.tutorial.querySelector('span');
    if (label && text) label.textContent = text;
    this.el.tutorial.classList.remove('hidden');
  }

  hideTutorial() {
    this.el.tutorial?.classList.add('hidden');
  }

  showWinBanner(data) {
    if (!this.el.winBanner) return;
    const text = this.el.winBanner.querySelector('strong');
    if (text) text.textContent = `目标达成 · ${data.targetName}`;
    this.el.winBanner.classList.remove('hidden');
  }

  hideWinBanner() {
    this.el.winBanner?.classList.add('hidden');
  }

  openModal(html, options = {}) {
    const { className = '', dismissible = true } = options;
    this.el.modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal ${className}">
          ${dismissible ? '<button class="modal-close" data-close aria-label="关闭">×</button>' : ''}
          ${html}
        </div>
      </div>
    `;
    const backdrop = this.el.modalRoot.querySelector('.modal-backdrop');
    requestAnimationFrame(() => backdrop.classList.add('visible'));
    if (dismissible) {
      backdrop.addEventListener('click', (event) => {
        if (event.target === backdrop) this.closeModal();
      });
      this.el.modalRoot.querySelector('[data-close]')?.addEventListener('click', () => this.closeModal());
    }
    this.modal = this.el.modalRoot.firstElementChild;
    return this.modal;
  }

  closeModal() {
    if (!this.el.modalRoot) return;
    const backdrop = this.el.modalRoot.querySelector('.modal-backdrop');
    if (!backdrop) return;
    backdrop.classList.remove('visible');
    setTimeout(() => {
      if (this.el.modalRoot.querySelector('.modal-backdrop') === backdrop) this.el.modalRoot.innerHTML = '';
    }, 180);
    this.modal = null;
  }

  toast(text) {
    if (!this.el.toastRoot) return;
    const node = document.createElement('div');
    node.className = 'toast-item';
    node.textContent = text;
    this.el.toastRoot.appendChild(node);
    requestAnimationFrame(() => node.classList.add('show'));
    setTimeout(() => {
      node.classList.remove('show');
      setTimeout(() => node.remove(), 260);
    }, 2200);
  }

  flash(color = '#FFE9C4') {
    if (!this.el.flash) return;
    this.el.flash.style.background = color;
    this.el.flash.classList.remove('active');
    void this.el.flash.offsetWidth;
    this.el.flash.classList.add('active');
  }

  openPause() {
    this.openModal(`
      <h2 class="modal-title">车库小憩</h2>
      <p class="modal-sub">扳手猫把工具收好了</p>
      <div class="modal-actions">
        <button class="btn btn-primary" data-action="resume">继续修车</button>
        <button class="btn" data-action="retry">重新开始</button>
        <button class="btn" data-action="settings">设置</button>
        <button class="btn ghost" data-action="levels">返回地图</button>
      </div>
    `, { dismissible: false });
    this.el.modalRoot.querySelector('[data-action="resume"]').addEventListener('click', () => this.app.resumeGame());
    this.el.modalRoot.querySelector('[data-action="retry"]').addEventListener('click', () => this.app.retryLevel());
    this.el.modalRoot.querySelector('[data-action="settings"]').addEventListener('click', () => this.app.openSettings(true));
    this.el.modalRoot.querySelector('[data-action="levels"]').addEventListener('click', () => this.app.toLevels());
  }

  openFail(info) {
    const reasonText = {
      moves: '步数用完了，扳手猫把工具递给你。',
      deadlock: '没有可以移动的方向了，换一种排法吧。',
      time: '时间到了，云停在了半山腰。'
    }[info.reason] || '这局没有完成，再来一次吧。';
    const target = getTier(info.targetTier);
    const max = getTier(info.maxTier || 1);
    const canRevive = (this.save.boosters.hourglass || 0) > 0;
    this.openModal(`
      <h2 class="modal-title">再试一次？</h2>
      <p class="modal-sub">${reasonText}</p>
      <div class="result-stats">
        <div><span>本局最高</span><strong>${max.name} T${max.tier}</strong></div>
        <div><span>目标</span><strong>${target.name} T${target.tier}</strong></div>
      </div>
      <div class="modal-actions">
        ${canRevive ? '<button class="btn btn-primary" data-action="revive">沙漏 +5 步</button>' : ''}
        <button class="btn ${canRevive ? '' : 'btn-primary'}" data-action="retry">重新开始</button>
        <button class="btn ghost" data-action="levels">返回地图</button>
      </div>
    `, { dismissible: false });
    this.el.modalRoot.querySelector('[data-action="revive"]')?.addEventListener('click', () => {
      this.closeModal();
      this.app.reviveWithHourglass();
    });
    this.el.modalRoot.querySelector('[data-action="retry"]').addEventListener('click', () => this.app.retryLevel());
    this.el.modalRoot.querySelector('[data-action="levels"]').addEventListener('click', () => this.app.toLevels());
  }

  openResult(result) {
    const target = getTier(result.level.targetTier);
    const max = getTier(result.maxTier || 1);
    const next = getLevel(result.level.id + 1);
    const stars = [0, 1, 2].map((i) => `<span class="star ${i < result.stars ? 'lit' : ''}" style="animation-delay:${i * 0.13}s">★</span>`).join('');
    this.openModal(`
      <div class="result-head">
        <span class="result-kicker">${result.win ? '修车完成' : '差一点点'}</span>
        <h2 class="modal-title">${result.win ? result.level.name : '再来一次'}</h2>
        <p class="modal-sub">${result.win ? `你让「${target.name}」重新上路了` : '扳手猫在车顶等你'}</p>
      </div>
      <div class="result-stars">${stars}</div>
      <div class="result-stats">
        <div><span>得分</span><strong>${formatNumber(result.score)}</strong></div>
        <div><span>最高车阶</span><strong>${max.name} T${max.tier}</strong></div>
        <div><span>${result.level.timeLimit ? '用时' : '步数'}</span><strong>${result.level.timeLimit ? formatTime(result.used) : `${result.used} 步`}</strong></div>
      </div>
      <div class="modal-actions">
        ${result.win && next ? '<button class="btn btn-primary" data-action="next">下一关</button>' : ''}
        <button class="btn ${result.win && next ? '' : 'btn-primary'}" data-action="retry">重玩</button>
        <button class="btn" data-action="levels">关卡地图</button>
      </div>
    `, { className: result.win ? 'modal-win' : 'modal-lose', dismissible: false });

    this.el.modalRoot.querySelector('[data-action="next"]')?.addEventListener('click', () => this.app.nextLevel());
    this.el.modalRoot.querySelector('[data-action="retry"]').addEventListener('click', () => this.app.retryLevel());
    this.el.modalRoot.querySelector('[data-action="levels"]').addEventListener('click', () => this.app.toLevels());
    if (result.win) setTimeout(() => this.app.audio.play('star'), 220);
  }

  openCollection() {
    const unlocked = new Set(this.save.collection.unlockedTiers || [1]);
    const cards = TIERS.map((tier) => {
      const isUnlocked = unlocked.has(tier.tier);
      return `
        <button class="car-card ${isUnlocked ? '' : 'locked'}" data-tier="${tier.tier}">
          <div class="car-thumb"><img alt="${tier.name}" data-thumb="${tier.tier}"></div>
          <div class="car-name">${isUnlocked ? tier.name : '？？？'}</div>
          <div class="car-value">${formatNumber(tier.value)}</div>
        </button>
      `;
    }).join('');
    this.openModal(`
      <h2 class="modal-title">车辆图鉴</h2>
      <p class="modal-sub">已收集 ${unlocked.size} / ${TIERS.length} · 合成过的新车会自动记录</p>
      <div class="car-grid">${cards}</div>
    `, { className: 'modal-wide' });

    this.el.modalRoot.querySelectorAll('[data-thumb]').forEach((img) => {
      const tier = Number(img.dataset.thumb);
      getThumbnail(tier).then((url) => {
        if (url) img.src = url;
      });
    });
    this.el.modalRoot.querySelectorAll('.car-card').forEach((card) => {
      card.addEventListener('click', () => {
        const tier = getTier(Number(card.dataset.tier));
        if (!unlocked.has(tier.tier)) {
          this.toast('还没有在车库里见过它');
          return;
        }
        this.toast(`${tier.name}：${tier.desc}`);
        this.app.audio.play('tap');
      });
    });
  }

  openAchievements() {
    const unlockedMap = this.save.achievements?.unlocked || {};
    const unlockedCount = achievementUnlockedCount(this.save);
    const rows = ACHIEVEMENTS.map((item) => {
      const isUnlocked = Boolean(unlockedMap[item.id]);
      const progress = achievementProgress(item, this.save);
      const pct = Math.round((progress / item.target) * 100);
      return `
        <div class="ach-row ${isUnlocked ? 'unlocked' : ''}">
          <span class="ach-badge">${isUnlocked ? '★' : '?'}</span>
          <span class="ach-body">
            <span class="ach-name">${item.name}</span>
            <span class="ach-desc">${item.desc}</span>
            <span class="ach-progress"><i style="width:${pct}%"></i></span>
          </span>
          <span class="ach-state">${isUnlocked ? '已解锁' : `${progress}/${item.target}`}</span>
        </div>
      `;
    }).join('');
    this.openModal(`
      <h2 class="modal-title">成就墙</h2>
      <p class="modal-sub">已解锁 ${unlockedCount} / ${ACHIEVEMENTS.length} · 记录你在风见町的每一次进步</p>
      <div class="ach-list">${rows}</div>
    `, { className: 'modal-wide' });
  }

  openLeaderboard(rows) {
    const list = rows.map((row) => `
      <div class="rank-row ${row.me ? 'me' : ''}">
        <span class="rank-no">${row.rank}</span>
        <span class="rank-name">${row.name}</span>
        <span class="rank-label">${row.label}</span>
      </div>
    `).join('');
    this.openModal(`
      <h2 class="modal-title">关卡进度榜</h2>
      <p class="modal-sub">先比通关数，再比星星，最后比最高车阶</p>
      <div class="rank-list">${list}</div>
      <p class="modal-note">当前为本地模拟榜；在 TapTap 小游戏中会打开原生排行榜。</p>
    `, { className: 'modal-wide' });
  }

  openSettings(fromPause = false) {
    const s = this.save.settings;
    this.openModal(`
      <h2 class="modal-title">车库设置</h2>
      <div class="setting-row">
        <label>音乐</label>
        <input type="range" min="0" max="100" value="${Math.round(s.bgm * 100)}" data-setting="bgm">
        <span>${Math.round(s.bgm * 100)}</span>
      </div>
      <div class="setting-row">
        <label>音效</label>
        <input type="range" min="0" max="100" value="${Math.round(s.sfx * 100)}" data-setting="sfx">
        <span>${Math.round(s.sfx * 100)}</span>
      </div>
      <div class="setting-row">
        <label>震动</label>
        <input type="checkbox" ${s.vibrate ? 'checked' : ''} data-setting="vibrate">
        <span>${s.vibrate ? '开' : '关'}</span>
      </div>
      <div class="setting-row">
        <label>画质</label>
        <select data-setting="quality">
          <option value="auto" ${s.quality === 'auto' ? 'selected' : ''}>自动</option>
          <option value="high" ${s.quality === 'high' ? 'selected' : ''}>精致</option>
          <option value="medium" ${s.quality === 'medium' ? 'selected' : ''}>均衡</option>
          <option value="low" ${s.quality === 'low' ? 'selected' : ''}>流畅</option>
        </select>
        <span></span>
      </div>
      <div class="modal-actions">
        <button class="btn btn-primary" data-action="close">完成</button>
        <button class="btn ghost" data-action="reset">清除存档</button>
      </div>
      <p class="modal-note">车梦工坊 v1.3 · TapTap 小游戏</p>
    `, { dismissible: !fromPause });

    this.el.modalRoot.querySelectorAll('[data-setting]').forEach((input) => {
      input.addEventListener('input', () => {
        const key = input.dataset.setting;
        if (key === 'bgm' || key === 'sfx') {
          this.save.settings[key] = Number(input.value) / 100;
          const valueEl = input.nextElementSibling;
          if (valueEl) valueEl.textContent = input.value;
          this.app.applySettings();
        } else if (key === 'vibrate') {
          this.save.settings.vibrate = input.checked;
          const valueEl = input.nextElementSibling;
          if (valueEl) valueEl.textContent = input.checked ? '开' : '关';
          this.app.persist();
        } else if (key === 'quality') {
          this.save.settings.quality = input.value;
          this.app.applySettings();
        }
      });
    });
    this.el.modalRoot.querySelector('[data-action="close"]').addEventListener('click', () => {
      this.closeModal();
      if (fromPause) this.openPause();
    });
    this.el.modalRoot.querySelector('[data-action="reset"]').addEventListener('click', () => {
      this.confirm('清除存档', '本地进度、金币与图鉴会被清空，云存档仍会保留。确定吗？', () => this.app.resetGame(), () => this.openSettings(fromPause));
    });
  }

  openFeedback() {
    const cleared = Object.keys(this.save.progress.clearedLevels || {}).length;
    const unlocked = this.save.progress.unlockedLevel || 1;
    const tier = getTier(this.save.progress.maxTier || 1);
    const running = this.save.run ? ` · 进行中第 ${this.save.run.levelId} 关` : '';
    const info = `已通关 ${cleared}/${LEVELS.length} 关 · 解锁至第 ${unlocked} 关 · 最高 ${tier.name} T${tier.tier}${running} · ${deviceSummary()}`;

    this.openModal(`
      <h2 class="modal-title">意见反馈</h2>
      <p class="modal-sub">把遇到的问题或想法写下来，帮助车库变得更好</p>
      <div class="fb-types">
        ${FEEDBACK_TYPES.map(([key, label], index) => `<button class="fb-chip${index === 1 ? ' active' : ''}" data-fb-type="${key}">${label}</button>`).join('')}
      </div>
      <textarea class="fb-text" maxlength="400" placeholder="例如：第 3 关步数太紧；希望增加雨天专属车辆…"></textarea>
      <div class="fb-info">
        <span class="fb-info-title">自动附带游戏信息</span>
        <p>${info}</p>
      </div>
      <div class="modal-actions">
        <button class="btn btn-primary" data-action="send">${CONFIG.feedbackUrl ? '复制并打开问卷' : '复制反馈内容'}</button>
        <button class="btn ghost" data-action="cancel">取消</button>
      </div>
      <p class="modal-note">${CONFIG.feedbackUrl ? '会打开在线问卷，粘贴内容即可提交' : '复制后发送给开发者即可；填写问卷链接后可直接跳转提交'}</p>
    `);

    let type = 'idea';
    const root = this.el.modalRoot;
    root.querySelectorAll('[data-fb-type]').forEach((button) => {
      button.addEventListener('click', () => {
        type = button.dataset.fbType;
        root.querySelectorAll('[data-fb-type]').forEach((item) => item.classList.toggle('active', item === button));
        this.app.audio.play('tap');
      });
    });

    root.querySelector('[data-action="cancel"]').addEventListener('click', () => this.closeModal());
    root.querySelector('[data-action="send"]').addEventListener('click', async () => {
      const text = (root.querySelector('.fb-text')?.value || '').trim();
      if (!text) {
        this.toast('先写几句反馈内容吧');
        return;
      }
      const label = FEEDBACK_TYPES.find(([key]) => key === type)?.[1] || '其他';
      const content = [
        '【车梦工坊 · 玩家反馈】',
        `类型：${label}`,
        `内容：${text}`,
        '',
        `进度：已通关 ${cleared}/${LEVELS.length} 关 · 解锁至第 ${unlocked} 关`,
        `最高车阶：${tier.name} T${tier.tier}`,
        running ? `进行中：第 ${this.save.run.levelId} 关` : '',
        `版本：${CONFIG.feedbackVersion}`,
        `设备：${deviceSummary()}`,
        `时间：${new Date().toLocaleString('zh-CN')}`
      ].filter(Boolean).join('\n');

      const copied = await copyText(content);
      this.toast(copied ? '反馈内容已复制' : '复制失败，请手动选择文本');
      if (!CONFIG.feedbackUrl) return;
      this.closeModal();
      setTimeout(() => {
        const win = window.open(CONFIG.feedbackUrl, '_blank', 'noopener');
        if (!win) this.toast('弹窗被拦截，请手动打开问卷');
      }, 160);
    });
  }

  openShop(type, onCancel, onRewardAd) {
    const meta = BOOSTER_META[type];
    if (!meta) return;
    this.openModal(`
      <h2 class="modal-title">${meta.name}</h2>
      <p class="modal-sub">${meta.desc}</p>
      <div class="shop-price"><span class="coin-dot"></span>${meta.price} 金币</div>
      <p class="modal-note">当前金币：${formatNumber(this.save.wallet.coins)}</p>
      <div class="modal-actions">
        <button class="btn btn-primary" data-action="buy">购买一个</button>
        <button class="btn ghost ad-btn" data-action="ad">看广告 +${CONFIG.rewardAdCoins} 金币</button>
        <button class="btn ghost" data-action="cancel">再想想</button>
      </div>
    `, { dismissible: false });
    this.el.modalRoot.querySelector('[data-action="buy"]').addEventListener('click', () => {
      this.app.buyBooster(type);
    });
    const adBtn = this.el.modalRoot.querySelector('[data-action="ad"]');
    if (adBtn && onRewardAd) {
      adBtn.addEventListener('click', async () => {
        adBtn.disabled = true;
        await onRewardAd();
        const btn = this.el.modalRoot.querySelector('[data-action="ad"]');
        if (btn) btn.disabled = false;
        const note = this.el.modalRoot.querySelector('.modal-note');
        if (note) note.textContent = `当前金币：${formatNumber(this.save.wallet.coins)}`;
      });
    }
    this.el.modalRoot.querySelector('[data-action="cancel"]').addEventListener('click', () => {
      this.closeModal();
      if (onCancel) onCancel();
    });
  }

  confirm(title, text, onOk, onCancel) {
    this.openModal(`
      <h2 class="modal-title">${title}</h2>
      <p class="modal-sub">${text}</p>
      <div class="modal-actions">
        <button class="btn btn-primary" data-action="ok">确定</button>
        <button class="btn ghost" data-action="cancel">取消</button>
      </div>
    `, { dismissible: false });
    this.el.modalRoot.querySelector('[data-action="ok"]').addEventListener('click', () => {
      this.closeModal();
      onOk();
    });
    this.el.modalRoot.querySelector('[data-action="cancel"]').addEventListener('click', () => {
      this.closeModal();
      if (onCancel) onCancel();
    });
  }

  setDebug(text) {
    let panel = document.getElementById('debug-panel');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'debug-panel';
      document.body.appendChild(panel);
    }
    panel.classList.remove('hidden');
    panel.textContent = text;
  }
}
