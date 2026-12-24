import './menu.css';
import { initMenuStarfield } from './menu-starfield';
import { t } from '../shared/i18n';
import type { GameApi, MenuAction, MenuState } from '../shared/ipc';

type MenuView = 'levels' | 'achievements' | 'settings';

const api: GameApi = window.outOfWindow;
let state: MenuState | null = null;
let activeView: MenuView = 'levels';
let toastTimer: number | undefined;

const byId = <T extends HTMLElement>(id: string): T =>
  document.getElementById(id) as T;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function tr(key: string, vars?: Record<string, string | number>): string {
  return t(state?.settings.language ?? 'zh-CN', key, vars);
}

function formatTime(ms: number): string {
  const totalSeconds = ms / 1000;
  if (totalSeconds >= 60) {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = (totalSeconds - minutes * 60).toFixed(1).padStart(4, '0');
    return `${minutes}:${seconds}`;
  }
  return `${totalSeconds.toFixed(1)}s`;
}

function showToast(message: string, kind: 'info' | 'error' = 'info'): void {
  const node = byId('toast');
  node.textContent = message;
  node.className = `toast${kind === 'error' ? ' error' : ''}`;
  if (toastTimer !== undefined) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    node.classList.add('hidden');
  }, 3200);
}

function applyStaticText(): void {
  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((node) => {
    const key = node.dataset.i18n;
    if (key) node.textContent = tr(key);
  });
  document.querySelectorAll<HTMLElement>('[data-i18n-title]').forEach((node) => {
    const key = node.dataset.i18nTitle;
    if (key) node.title = tr(key);
  });
  document.title = tr('app.title');
}

function renderProfileSelect(next: MenuState): void {
  const select = byId<HTMLSelectElement>('profile-select');
  select.replaceChildren();
  for (const player of next.players) {
    const option = document.createElement('option');
    option.value = String(player.id);
    option.textContent = player.nickname;
    option.selected = player.id === next.player.id;
    select.append(option);
  }
}

function renderProgress(next: MenuState): void {
  byId('side-progress').textContent = tr('menu.progress', {
    done: next.completedCount,
    total: next.totalLevels,
  });
  const pct =
    next.totalLevels > 0
      ? Math.round((next.completedCount / next.totalLevels) * 100)
      : 0;
  byId('side-progress-fill').style.width = `${pct}%`;
}

function renderDaily(next: MenuState): void {
  const banner = byId('daily-banner');
  banner.replaceChildren();
  if (!next.daily) {
    banner.classList.add('hidden');
    return;
  }
  banner.classList.remove('hidden');
  const info = el('div');
  info.append(
    el('div', 'daily-kicker', tr('menu.daily')),
    el('div', 'daily-title', tr(next.daily.titleKey)),
    el('div', 'daily-desc', tr('menu.dailyDesc')),
  );
  const spacer = el('div', 'daily-spacer');
  const button = el('button', 'primary-btn', tr('menu.startDaily'));
  button.type = 'button';
  button.addEventListener('click', () => {
    void dispatch({ type: 'startDaily' });
  });
  banner.append(info, spacer, button);
}

function renderLevelsSummary(next: MenuState): void {
  const box = byId('levels-summary');
  box.replaceChildren();
  if (next.levels.length === 0) {
    box.classList.add('hidden');
    return;
  }
  box.classList.remove('hidden');
  const nextIndex = next.levels.findIndex((level) => !level.completed);
  const copy = el('div', 'levels-summary-copy');
  if (nextIndex >= 0) {
    const level = next.levels[nextIndex];
    box.classList.remove('all-clear');
    copy.append(
      el('div', 'levels-summary-kicker', tr('menu.continueKicker')),
      el(
        'div',
        'levels-summary-title',
        tr('menu.continueTitle', { n: nextIndex + 1, title: tr(level.titleKey) }),
      ),
      el(
        'div',
        'levels-summary-desc',
        tr('menu.continueDesc', {
          done: next.completedCount,
          total: next.totalLevels,
        }),
      ),
    );
    const continueBtn = el('button', 'primary-btn', tr('menu.continueBtn'));
    continueBtn.type = 'button';
    continueBtn.addEventListener('click', () => {
      void dispatch({ type: 'startLevel', slug: level.slug });
    });
    box.append(copy, continueBtn);
    return;
  }
  box.classList.add('all-clear');
  copy.append(
    el('div', 'levels-summary-kicker', tr('menu.allClear')),
    el('div', 'levels-summary-title', tr('menu.allClearTitle')),
    el('div', 'levels-summary-desc', tr('menu.allClearDesc')),
  );
  const actions = el('div', 'levels-summary-actions');
  const replayBtn = el('button', 'primary-btn', tr('menu.replayFirst'));
  replayBtn.type = 'button';
  replayBtn.addEventListener('click', () => {
    const first = next.levels[0];
    if (first) void dispatch({ type: 'startLevel', slug: first.slug });
  });
  const achievementsBtn = el('button', 'ghost-btn', tr('menu.achievements'));
  achievementsBtn.type = 'button';
  achievementsBtn.addEventListener('click', () => setView('achievements'));
  actions.append(replayBtn, achievementsBtn);
  box.append(copy, actions);
}

function renderLevels(next: MenuState): void {
  const grid = byId('level-grid');
  grid.replaceChildren();
  const nextIncompleteIndex = next.levels.findIndex((level) => !level.completed);
  next.levels.forEach((level, index) => {
    const isNext = index === nextIncompleteIndex;
    const card = el(
      'button',
      `level-card${level.completed ? ' completed' : ''}${isNext ? ' next-card' : ''}`,
    );
    card.type = 'button';
    const topRow = el('div', 'level-top-row');
    topRow.append(el('div', 'level-no', tr('menu.levelLabel', { n: index + 1 })));
    if (isNext) {
      topRow.append(el('span', 'level-next-badge', tr('menu.nextBadge')));
    }
    card.append(topRow, el('div', 'level-title', tr(level.titleKey)));
    const meta = el('div', 'level-meta');
    if (level.completed && level.bestTimeMs !== null) {
      meta.textContent = `${tr('menu.bestTime')} ${formatTime(level.bestTimeMs)} · ${tr('menu.bestSteps')} ${level.bestSteps ?? '-'}`;
    } else {
      meta.textContent = tr('menu.notCompleted');
    }
    card.append(meta, el('span', 'level-status-dot'));
    card.addEventListener('click', () => {
      void dispatch({ type: 'startLevel', slug: level.slug });
    });
    grid.append(card);
  });
  if (next.levels.length === 0) {
    grid.append(el('div', 'empty-tip', tr('menu.noAchievements')));
  }
}

const ACHIEVEMENT_ICONS: Record<string, string> = {
  'first-clear': '★',
  'no-undo': '↶',
  'quick-clear': '◷',
  'window-master': '▣',
  'all-clear': '♛',
};

function renderAchievements(next: MenuState): void {
  const summary = byId('achievement-summary');
  summary.replaceChildren();
  const total = next.achievements.length;
  const unlockedCount = next.achievements.filter(
    (achievement) => achievement.unlockedAt !== null,
  ).length;
  if (total > 0) {
    const row = el('div', 'achievement-summary-row');
    row.append(
      el('span', 'achievement-summary-label', tr('menu.achievements')),
      el(
        'span',
        'achievement-summary-count',
        tr('menu.achievementsProgress', { done: unlockedCount, total }),
      ),
    );
    const track = el('div', 'progress-track achievement-track');
    const fill = el('div', 'progress-fill');
    fill.style.width = `${Math.round((unlockedCount / total) * 100)}%`;
    track.append(fill);
    summary.append(row, track);
    summary.classList.remove('hidden');
  } else {
    summary.classList.add('hidden');
  }

  const list = byId('achievement-list');
  list.replaceChildren();
  for (const achievement of next.achievements) {
    const unlocked = achievement.unlockedAt !== null;
    const card = el(
      'div',
      `achievement-card${unlocked ? ' unlocked' : ''}`,
    );
    card.append(
      el(
        'div',
        'achievement-icon',
        ACHIEVEMENT_ICONS[achievement.code] ?? '✦',
      ),
    );
    const body = el('div');
    body.append(
      el('div', 'achievement-title', tr(achievement.titleKey)),
      el('div', 'achievement-desc', tr(achievement.descriptionKey)),
    );
    const badge = el(
      'div',
      'achievement-state',
      unlocked
        ? tr('menu.achievementUnlocked')
        : tr('menu.achievementLocked'),
    );
    card.append(body, badge);
    list.append(card);
  }
  if (next.achievements.length === 0) {
    list.append(el('div', 'empty-tip', tr('menu.noAchievements')));
  }
}

function renderSettings(next: MenuState): void {
  const panel = byId('settings-panel');
  panel.replaceChildren();

  const languageCard = el('div', 'settings-card');
  languageCard.append(el('div', 'settings-title', tr('menu.language')));
  const languageRow = el('div', 'option-row');
  const languageOptions: Array<{ value: 'zh-CN' | 'en'; label: string }> = [
    { value: 'zh-CN', label: '简体中文' },
    { value: 'en', label: 'English' },
  ];
  for (const option of languageOptions) {
    const button = el(
      'button',
      `option-btn${next.settings.language === option.value ? ' active' : ''}`,
      option.label,
    );
    button.type = 'button';
    button.addEventListener('click', () => {
      void dispatch({ type: 'setLanguage', language: option.value });
    });
    languageRow.append(button);
  }
  languageCard.append(languageRow);

  const themeCard = el('div', 'settings-card');
  themeCard.append(el('div', 'settings-title', tr('menu.theme')));
  const themeRow = el('div', 'option-row');
  const themeOptions: Array<{
    value: 'midnight' | 'paper';
    key: string;
  }> = [
    { value: 'midnight', key: 'menu.theme.midnight' },
    { value: 'paper', key: 'menu.theme.paper' },
  ];
  for (const option of themeOptions) {
    const button = el(
      'button',
      `option-btn${next.settings.theme === option.value ? ' active' : ''}`,
    );
    button.type = 'button';
    button.append(
      el('span', `swatch ${option.value}`),
      el('span', undefined, tr(option.key)),
    );
    button.addEventListener('click', () => {
      void dispatch({ type: 'setTheme', theme: option.value });
    });
    themeRow.append(button);
  }
  themeCard.append(themeRow);

  const notifyCard = el('div', 'settings-card');
  notifyCard.append(el('div', 'settings-title', tr('menu.notifications')));
  const notifyRow = el('div', 'option-row');
  const notifyOptions: Array<{ value: boolean; label: string }> = [
    { value: true, label: tr('menu.on') },
    { value: false, label: tr('menu.off') },
  ];
  for (const option of notifyOptions) {
    const button = el(
      'button',
      `option-btn${next.settings.notifications === option.value ? ' active' : ''}`,
      option.label,
    );
    button.type = 'button';
    button.addEventListener('click', () => {
      void dispatch({ type: 'setNotifications', enabled: option.value });
    });
    notifyRow.append(button);
  }
  notifyCard.append(
    notifyRow,
    el('div', 'settings-hint', tr('menu.notificationsHint')),
  );

  const topCard = el('div', 'settings-card');
  topCard.append(el('div', 'settings-title', tr('menu.alwaysOnTop')));
  const topRow = el('div', 'option-row');
  const topOptions: Array<{ value: boolean; label: string }> = [
    { value: true, label: tr('menu.on') },
    { value: false, label: tr('menu.off') },
  ];
  for (const option of topOptions) {
    const button = el(
      'button',
      `option-btn${next.settings.alwaysOnTop === option.value ? ' active' : ''}`,
      option.label,
    );
    button.type = 'button';
    button.addEventListener('click', () => {
      void dispatch({ type: 'setAlwaysOnTop', enabled: option.value });
    });
    topRow.append(button);
  }
  topCard.append(
    topRow,
    el('div', 'settings-hint', tr('menu.alwaysOnTopHint')),
  );

  const controlsCard = el('div', 'settings-card');
  controlsCard.append(el('div', 'settings-title', tr('menu.controlsTitle')));
  const controlList = el('div', 'settings-control-list');
  for (const key of [
    'menu.help.controls.move',
    'menu.help.controls.jump',
    'menu.help.controls.moveWindow',
    'menu.help.controls.undo',
    'menu.help.controls.restart',
    'menu.help.controls.hint',
    'menu.help.controls.menu',
    'menu.help.controls.stealth',
  ]) {
    controlList.append(el('div', 'settings-control-row', tr(key)));
  }
  const helpBtn = el('button', 'ghost-btn settings-help-btn', tr('menu.help.open'));
  helpBtn.type = 'button';
  helpBtn.addEventListener('click', () => openHelpModal());
  controlsCard.append(controlList, helpBtn);

  const profileCard = el('div', 'settings-card');
  profileCard.append(el('div', 'settings-title', tr('menu.profile')));
  const profileList = el('div', 'profile-list');
  for (const player of next.players) {
    const isActive = player.id === next.player.id;
    const row = el('div', `profile-row${isActive ? ' active' : ''}`);
    const nameWrap = el('div');
    nameWrap.append(el('span', 'profile-name', player.nickname));
    if (isActive) {
      nameWrap.append(el('span', 'profile-tag', tr('menu.playingAs')));
    }
    const actions = el('div', 'profile-actions');
    if (!isActive) {
      const switchBtn = el('button', 'mini-btn', tr('menu.switch'));
      switchBtn.type = 'button';
      switchBtn.addEventListener('click', () => {
        void dispatch({ type: 'switchPlayer', playerId: player.id });
      });
      actions.append(switchBtn);
    }
    const deleteBtn = el('button', 'mini-btn danger', tr('menu.delete'));
    deleteBtn.type = 'button';
    deleteBtn.addEventListener('click', async () => {
      const confirmed = await confirmDialog(
        tr('menu.deleteConfirm', { name: player.nickname }),
      );
      if (confirmed) {
        void dispatch({ type: 'deletePlayer', playerId: player.id });
      }
    });
    actions.append(deleteBtn);
    row.append(nameWrap, actions);
    profileList.append(row);
  }
  const addButton = el('button', 'ghost-btn', `＋ ${tr('menu.newProfile')}`);
  addButton.type = 'button';
  addButton.addEventListener('click', async () => {
    const nickname = await promptNickname();
    if (nickname) void dispatch({ type: 'createPlayer', nickname });
  });
  profileCard.append(profileList, addButton);

  panel.append(languageCard, themeCard, notifyCard, controlsCard, profileCard);
}

function openHelpModal(): void {
  const root = byId('modal-root');
  root.replaceChildren();
  const card = el('div', 'modal-card help-card');
  const head = el('div', 'help-head');
  const titles = el('div', 'help-head-copy');
  titles.append(
    el('div', 'help-kicker', 'OUT OF THE WINDOW'),
    el('div', 'modal-title', tr('menu.help')),
  );
  head.append(el('div', 'help-mark', '?'), titles);
  card.append(head);

  const sections = el('div', 'help-sections');
  const goal = el('div', 'help-section');
  goal.append(
    el('div', 'help-section-title', tr('menu.help.goalTitle')),
    el('div', 'help-text', tr('menu.help.goalText')),
  );

  const controls = el('div', 'help-section');
  controls.append(el('div', 'help-section-title', tr('menu.help.controlsTitle')));
  const controlList = el('div', 'help-control-grid');
  for (const key of [
    'menu.help.controls.move',
    'menu.help.controls.jump',
    'menu.help.controls.moveWindow',
    'menu.help.controls.undo',
    'menu.help.controls.restart',
    'menu.help.controls.hint',
    'menu.help.controls.menu',
    'menu.help.controls.stealth',
  ]) {
    const row = el('div', 'help-control-row');
    row.append(
      el('span', 'help-control-dot'),
      el('span', undefined, tr(key)),
    );
    controlList.append(row);
  }
  controls.append(controlList);

  const rules = el('div', 'help-section');
  rules.append(el('div', 'help-section-title', tr('menu.help.rulesTitle')));
  const ruleList = el('ul', 'help-rule-list');
  for (let i = 1; i <= 4; i += 1) {
    ruleList.append(el('li', undefined, tr(`menu.help.rules.${i}`)));
  }
  rules.append(ruleList);

  sections.append(goal, controls, rules);
  card.append(sections);

  const closeBtn = el('button', 'modal-btn primary help-close-btn', tr('menu.help.close'));
  closeBtn.type = 'button';
  card.append(closeBtn);
  root.append(card);
  root.classList.remove('hidden');

  const close = () => {
    window.removeEventListener('keydown', onKey);
    root.onclick = null;
    closeModal();
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  };
  window.addEventListener('keydown', onKey);
  root.onclick = (event) => {
    if (event.target === root) close();
  };
  closeBtn.addEventListener('click', close);
}

function closeModal(): void {
  const root = byId('modal-root');
  root.classList.add('hidden');
  root.replaceChildren();
}

function promptNickname(): Promise<string | null> {
  return new Promise((resolve) => {
    const root = byId('modal-root');
    root.replaceChildren();
    const card = el('div', 'modal-card');
    card.append(
      el('div', 'modal-title', tr('menu.newProfile')),
      el('div', 'modal-text', tr('menu.profileName')),
    );
    const input = el('input', 'modal-input');
    input.type = 'text';
    input.maxLength = 32;
    input.placeholder = tr('menu.profileName');
    const actions = el('div', 'modal-actions');
    const cancel = el('button', 'modal-btn', tr('menu.cancel'));
    cancel.type = 'button';
    const ok = el('button', 'modal-btn primary', tr('menu.create'));
    ok.type = 'button';
    actions.append(cancel, ok);
    card.append(input, actions);
    root.append(card);
    root.classList.remove('hidden');

    const finish = (value: string | null) => {
      closeModal();
      resolve(value);
    };
    cancel.addEventListener('click', () => finish(null));
    ok.addEventListener('click', () => {
      const value = input.value.trim();
      if (!value) {
        input.focus();
        return;
      }
      finish(value);
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        ok.click();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        finish(null);
      }
    });
    window.requestAnimationFrame(() => input.focus());
  });
}

function confirmDialog(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    const root = byId('modal-root');
    root.replaceChildren();
    const card = el('div', 'modal-card');
    card.append(
      el('div', 'modal-title', tr('menu.confirm')),
      el('div', 'modal-text', message),
    );
    const actions = el('div', 'modal-actions');
    const cancel = el('button', 'modal-btn', tr('menu.cancel'));
    cancel.type = 'button';
    const ok = el('button', 'modal-btn danger', tr('menu.confirm'));
    ok.type = 'button';
    actions.append(cancel, ok);
    card.append(actions);
    root.append(card);
    root.classList.remove('hidden');

    const finish = (value: boolean) => {
      window.removeEventListener('keydown', onKey);
      closeModal();
      resolve(value);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') finish(false);
    };
    window.addEventListener('keydown', onKey);
    cancel.addEventListener('click', () => finish(false));
    ok.addEventListener('click', () => finish(true));
  });
}

function applyState(next: MenuState): void {
  state = next;
  document.documentElement.dataset.theme = next.settings.theme;
  document.documentElement.lang = next.settings.language;
  applyStaticText();
  renderProfileSelect(next);
  renderProgress(next);
  renderDaily(next);
  renderLevelsSummary(next);
  renderLevels(next);
  renderAchievements(next);
  renderSettings(next);
  if (next.error) showToast(next.error, 'error');
}

async function dispatch(action: MenuAction): Promise<void> {
  try {
    const next = await api.menuAction(action);
    if (next) applyState(next);
  } catch (error) {
    showToast(
      error instanceof Error ? error.message : String(error),
      'error',
    );
  }
}

function setView(view: MenuView): void {
  activeView = view;
  document.querySelectorAll<HTMLButtonElement>('.nav-btn').forEach((button) => {
    button.classList.toggle('active', button.dataset.view === view);
  });
  for (const name of ['levels', 'achievements', 'settings'] as const) {
    byId(`view-${name}`).classList.toggle('hidden', name !== activeView);
  }
}

function bindStaticEvents(): void {
  byId('btn-help').addEventListener('click', () => openHelpModal());
  byId('btn-min').addEventListener('click', () => {
    api.windowControl('minimize');
  });
  byId('btn-close').addEventListener('click', () => {
    api.windowControl('close');
  });
  byId<HTMLSelectElement>('profile-select').addEventListener('change', (event) => {
    const playerId = Number((event.target as HTMLSelectElement).value);
    if (Number.isFinite(playerId)) {
      void dispatch({ type: 'switchPlayer', playerId });
    }
  });
  byId('btn-new-profile').addEventListener('click', async () => {
    const nickname = await promptNickname();
    if (nickname) await dispatch({ type: 'createPlayer', nickname });
  });
  document.querySelectorAll<HTMLButtonElement>('.nav-btn').forEach((button) => {
    button.addEventListener('click', () => {
      const view = button.dataset.view;
      if (view === 'levels' || view === 'achievements' || view === 'settings') {
        setView(view);
      }
    });
  });
}

async function main(): Promise<void> {
  initMenuStarfield();
  bindStaticEvents();
  api.onMenuState((next) => {
    if (next) applyState(next);
  });
  try {
    const initial = await api.getMenuState();
    applyState(initial);
  } catch (error) {
    showToast(
      error instanceof Error ? error.message : String(error),
      'error',
    );
  }
}

void main();
