import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../shared/i18n';
import type { MenuAction, MenuState } from '../shared/ipc';
import type { WebBootstrap } from '../shared/web';
import GameScreen from './GameScreen';

type MenuView = 'levels' | 'achievements' | 'settings';
type ToastKind = 'info' | 'error';
type Tr = (key: string, vars?: Record<string, string | number>) => string;

type ModalState =
  | { type: 'help' }
  | { type: 'newProfile' }
  | { type: 'deleteProfile'; playerId: number; nickname: string }
  | null;

const ACHIEVEMENT_ICONS: Record<string, string> = {
  'first-clear': '★',
  'no-undo': '↶',
  'quick-clear': '◷',
  'window-master': '▣',
  'all-clear': '♛',
  'quiz-ace': '◎',
};

const CONTROL_KEYS = [
  'menu.help.controls.move',
  'menu.help.controls.jump',
  'menu.help.controls.moveWindow',
  'menu.help.controls.undo',
  'menu.help.controls.restart',
  'menu.help.controls.hint',
  'menu.help.controls.menu',
];

function formatTime(ms: number): string {
  const totalSeconds = ms / 1000;
  if (totalSeconds >= 60) {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = (totalSeconds - minutes * 60).toFixed(1).padStart(4, '0');
    return `${minutes}:${seconds}`;
  }
  return `${totalSeconds.toFixed(1)}s`;
}

function LevelsView({
  menu,
  tr,
  onStart,
  onSetView,
}: {
  menu: MenuState;
  tr: Tr;
  onStart: (slug: string) => void;
  onSetView: (view: MenuView) => void;
}) {
  const sorted = useMemo(
    () => [...menu.levels].sort((a, b) => a.sortOrder - b.sortOrder),
    [menu.levels],
  );
  const nextIndex = sorted.findIndex((level) => !level.completed);

  return (
    <>
      <div className="view-head">
        <div>
          <h1>{tr('menu.levels')}</h1>
          <p className="subtitle">{tr('app.subtitle')}</p>
        </div>
      </div>

      {sorted.length > 0 && (
        <div
          className={`levels-summary${nextIndex < 0 ? ' all-clear' : ''}`}
        >
          {nextIndex >= 0 ? (
            <>
              <div className="levels-summary-copy">
                <div className="levels-summary-kicker">
                  {tr('menu.continueKicker')}
                </div>
                <div className="levels-summary-title">
                  {tr('menu.continueTitle', {
                    n: nextIndex + 1,
                    title: tr(sorted[nextIndex].titleKey),
                  })}
                </div>
                <div className="levels-summary-desc">
                  {tr('menu.continueDesc', {
                    done: menu.completedCount,
                    total: menu.totalLevels,
                  })}
                </div>
              </div>
              <button
                type="button"
                className="primary-btn"
                onClick={() => onStart(sorted[nextIndex].slug)}
              >
                {tr('menu.continueBtn')}
              </button>
            </>
          ) : (
            <>
              <div className="levels-summary-copy">
                <div className="levels-summary-kicker">
                  {tr('menu.allClear')}
                </div>
                <div className="levels-summary-title">
                  {tr('menu.allClearTitle')}
                </div>
                <div className="levels-summary-desc">
                  {tr('menu.allClearDesc')}
                </div>
              </div>
              <div className="levels-summary-actions">
                <button
                  type="button"
                  className="primary-btn"
                  onClick={() => onStart(sorted[0].slug)}
                >
                  {tr('menu.replayFirst')}
                </button>
                <button
                  type="button"
                  className="ghost-btn"
                  onClick={() => onSetView('achievements')}
                >
                  {tr('menu.achievements')}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {menu.daily && (
        <div className="daily-banner">
          <div>
            <div className="daily-kicker">{tr('menu.daily')}</div>
            <div className="daily-title">{tr(menu.daily.titleKey)}</div>
            <div className="daily-desc">{tr('menu.dailyDesc')}</div>
          </div>
          <div className="daily-spacer" />
          <button
            type="button"
            className="primary-btn"
            onClick={() => {
              if (menu.daily) onStart(menu.daily.levelSlug);
            }}
          >
            {tr('menu.startDaily')}
          </button>
        </div>
      )}

      <div className="level-grid">
        {sorted.map((level, index) => {
          const isNext = index === nextIndex;
          return (
            <button
              key={level.slug}
              type="button"
              className={`level-card${level.completed ? ' completed' : ''}${isNext ? ' next-card' : ''}`}
              onClick={() => onStart(level.slug)}
            >
              <div className="level-top-row">
                <div className="level-no">
                  {tr('menu.levelLabel', { n: index + 1 })}
                </div>
                {isNext && (
                  <span className="level-next-badge">
                    {tr('menu.nextBadge')}
                  </span>
                )}
              </div>
              <div className="level-title">{tr(level.titleKey)}</div>
              <div className="level-meta">
                {level.completed && level.bestTimeMs !== null
                  ? `${tr('menu.bestTime')} ${formatTime(level.bestTimeMs)} · ${tr('menu.bestSteps')} ${level.bestSteps ?? '-'}`
                  : tr('menu.notCompleted')}
              </div>
              <span className="level-status-dot" />
            </button>
          );
        })}
        {sorted.length === 0 && (
          <div className="empty-tip">{tr('menu.noAchievements')}</div>
        )}
      </div>
    </>
  );
}

function AchievementsView({ menu, tr }: { menu: MenuState; tr: Tr }) {
  const total = menu.achievements.length;
  const unlocked = menu.achievements.filter(
    (achievement) => achievement.unlockedAt !== null,
  ).length;
  return (
    <>
      <div className="view-head">
        <h1>{tr('menu.achievements')}</h1>
      </div>
      {total > 0 && (
        <div className="achievement-summary">
          <div className="achievement-summary-row">
            <span className="achievement-summary-label">
              {tr('menu.achievements')}
            </span>
            <span className="achievement-summary-count">
              {tr('menu.achievementsProgress', { done: unlocked, total })}
            </span>
          </div>
          <div className="progress-track achievement-track">
            <div
              className="progress-fill"
              style={{ width: `${total > 0 ? Math.round((unlocked / total) * 100) : 0}%` }}
            />
          </div>
        </div>
      )}
      <div className="achievement-list">
        {menu.achievements.map((achievement) => {
          const isUnlocked = achievement.unlockedAt !== null;
          return (
            <div
              key={achievement.code}
              className={`achievement-card${isUnlocked ? ' unlocked' : ''}`}
            >
              <div className="achievement-icon">
                {ACHIEVEMENT_ICONS[achievement.code] ?? '✦'}
              </div>
              <div>
                <div className="achievement-title">
                  {tr(achievement.titleKey)}
                </div>
                <div className="achievement-desc">
                  {tr(achievement.descriptionKey)}
                </div>
              </div>
              <div className="achievement-state">
                {isUnlocked
                  ? tr('menu.achievementUnlocked')
                  : tr('menu.achievementLocked')}
              </div>
            </div>
          );
        })}
        {menu.achievements.length === 0 && (
          <div className="empty-tip">{tr('menu.noAchievements')}</div>
        )}
      </div>
    </>
  );
}

function SettingsView({
  menu,
  tr,
  busy,
  onAction,
  onHelp,
  onNewProfile,
  onDeleteProfile,
}: {
  menu: MenuState;
  tr: Tr;
  busy: boolean;
  onAction: (action: MenuAction) => void;
  onHelp: () => void;
  onNewProfile: () => void;
  onDeleteProfile: (playerId: number, nickname: string) => void;
}) {
  const languages: Array<{ value: 'zh-CN' | 'en'; label: string }> = [
    { value: 'zh-CN', label: '简体中文' },
    { value: 'en', label: 'English' },
  ];
  const themes: Array<{ value: 'midnight' | 'paper'; key: string }> = [
    { value: 'midnight', key: 'menu.theme.midnight' },
    { value: 'paper', key: 'menu.theme.paper' },
  ];
  const notifyOptions: Array<{ value: boolean; label: string }> = [
    { value: true, label: tr('menu.on') },
    { value: false, label: tr('menu.off') },
  ];
  return (
    <>
      <div className="view-head">
        <h1>{tr('menu.settings')}</h1>
      </div>
      <div className="settings-panel">
        <div className="settings-card">
          <div className="settings-title">{tr('menu.language')}</div>
          <div className="option-row">
            {languages.map((option) => (
              <button
                key={option.value}
                type="button"
                disabled={busy}
                className={`option-btn${menu.settings.language === option.value ? ' active' : ''}`}
                onClick={() =>
                  onAction({ type: 'setLanguage', language: option.value })
                }
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="settings-card">
          <div className="settings-title">{tr('menu.theme')}</div>
          <div className="option-row">
            {themes.map((option) => (
              <button
                key={option.value}
                type="button"
                disabled={busy}
                className={`option-btn${menu.settings.theme === option.value ? ' active' : ''}`}
                onClick={() =>
                  onAction({ type: 'setTheme', theme: option.value })
                }
              >
                <span className={`swatch ${option.value}`} />
                <span>{tr(option.key)}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="settings-card">
          <div className="settings-title">{tr('menu.notifications')}</div>
          <div className="option-row">
            {notifyOptions.map((option) => (
              <button
                key={String(option.value)}
                type="button"
                disabled={busy}
                className={`option-btn${menu.settings.notifications === option.value ? ' active' : ''}`}
                onClick={() =>
                  onAction({
                    type: 'setNotifications',
                    enabled: option.value,
                  })
                }
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="settings-card">
          <div className="settings-title">{tr('menu.controlsTitle')}</div>
          <div className="settings-control-list">
            {CONTROL_KEYS.map((key) => (
              <div key={key} className="settings-control-row">
                {tr(key)}
              </div>
            ))}
          </div>
          <button
            type="button"
            className="ghost-btn settings-help-btn"
            onClick={onHelp}
          >
            {tr('menu.help.open')}
          </button>
        </div>

        <div className="settings-card">
          <div className="settings-title">{tr('menu.profile')}</div>
          <div className="profile-list">
            {menu.players.map((player) => {
              const isActive = player.id === menu.player.id;
              return (
                <div
                  key={player.id}
                  className={`profile-row${isActive ? ' active' : ''}`}
                >
                  <div>
                    <span className="profile-name">{player.nickname}</span>
                    {isActive && (
                      <span className="profile-tag">
                        {tr('menu.playingAs')}
                      </span>
                    )}
                  </div>
                  <div className="profile-actions">
                    {!isActive && (
                      <button
                        type="button"
                        disabled={busy}
                        className="mini-btn"
                        onClick={() =>
                          onAction({ type: 'switchPlayer', playerId: player.id })
                        }
                      >
                        {tr('menu.switch')}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      className="mini-btn danger"
                      onClick={() =>
                        onDeleteProfile(player.id, player.nickname)
                      }
                    >
                      {tr('menu.delete')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <button
            type="button"
            className="ghost-btn"
            onClick={onNewProfile}
          >
            ＋ {tr('menu.newProfile')}
          </button>
        </div>
      </div>
    </>
  );
}

function HelpModal({ tr, onClose }: { tr: Tr; onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="modal-root"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal-card help-card">
        <div className="help-head">
          <div className="help-mark">?</div>
          <div className="help-head-copy">
            <div className="help-kicker">OUT OF THE WINDOW</div>
            <div className="modal-title">{tr('menu.help')}</div>
          </div>
        </div>
        <div className="help-sections">
          <div className="help-section">
            <div className="help-section-title">{tr('menu.help.goalTitle')}</div>
            <div className="help-text">{tr('menu.help.goalText')}</div>
          </div>
          <div className="help-section">
            <div className="help-section-title">
              {tr('menu.help.controlsTitle')}
            </div>
            <div className="help-control-grid">
              {CONTROL_KEYS.map((key) => (
                <div key={key} className="help-control-row">
                  <span className="help-control-dot" />
                  <span>{tr(key)}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="help-section">
            <div className="help-section-title">{tr('menu.help.rulesTitle')}</div>
            <ul className="help-rule-list">
              {[1, 2, 3, 4].map((index) => (
                <li key={index}>{tr(`menu.help.rules.${index}`)}</li>
              ))}
            </ul>
          </div>
          <div className="help-section">
            <div className="help-section-title">
              {tr('menu.help.quizTitle')}
            </div>
            <div className="help-text">{tr('menu.help.quizText')}</div>
          </div>
        </div>
        <button
          type="button"
          className="modal-btn primary help-close-btn"
          onClick={onClose}
        >
          {tr('menu.help.close')}
        </button>
      </div>
    </div>
  );
}

export default function WebApp() {
  const [boot, setBoot] = useState<WebBootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<MenuView>('levels');
  const [modal, setModal] = useState<ModalState>(null);
  const [toast, setToast] = useState<{ message: string; kind: ToastKind } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [playing, setPlaying] = useState<{ slug: string; runId: number } | null>(
    null,
  );
  const toastTimerRef = useRef<number | undefined>(undefined);
  const runCounterRef = useRef(0);
  const busyRef = useRef(false);

  const language = boot?.menu.settings.language ?? 'zh-CN';
  const tr = useCallback<Tr>(
    (key, vars) => t(language, key, vars),
    [language],
  );

  const showToast = useCallback(
    (message: string, kind: ToastKind = 'info') => {
      setToast({ message, kind });
      if (toastTimerRef.current !== undefined) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
    },
    [],
  );

  useEffect(
    () => () => {
      if (toastTimerRef.current !== undefined) {
        window.clearTimeout(toastTimerRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dataset.theme = boot?.menu.settings.theme ?? 'midnight';
    document.title = `窗口之外 · ${t(language, 'app.title')}`;
  }, [boot, language]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const response = await fetch('/api/bootstrap');
        const data = (await response.json()) as WebBootstrap & { error?: string };
        if (!response.ok) throw new Error(data.error ?? `HTTP ${response.status}`);
        if (active) {
          setBoot(data);
          setLoading(false);
        }
      } catch (error) {
        if (active) {
          setLoadError(error instanceof Error ? error.message : String(error));
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const applyBootstrap = useCallback(
    (next: WebBootstrap) => {
      setBoot(next);
      if (next.menu.error) showToast(next.menu.error, 'error');
    },
    [showToast],
  );

  const dispatch = useCallback(
    async (action: MenuAction) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      try {
        const response = await fetch('/api/menu-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(action),
        });
        const data = (await response.json()) as WebBootstrap & { error?: string };
        if (!response.ok) throw new Error(data.error ?? `HTTP ${response.status}`);
        applyBootstrap(data);
      } catch (error) {
        showToast(error instanceof Error ? error.message : String(error), 'error');
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [applyBootstrap, showToast],
  );

  const startLevel = useCallback((slug: string) => {
    runCounterRef.current += 1;
    setPlaying({ slug, runId: runCounterRef.current });
    setModal(null);
  }, []);

  const exitToMenu = useCallback(() => {
    setPlaying(null);
  }, []);

  const retryCurrent = useCallback(() => {
    if (!playing) return;
    runCounterRef.current += 1;
    setPlaying({ slug: playing.slug, runId: runCounterRef.current });
  }, [playing]);

  const nextLevel = useCallback(
    (slug: string) => {
      startLevel(slug);
    },
    [startLevel],
  );

  const playingLevel = useMemo(() => {
    if (!boot || !playing) return null;
    return boot.levels.find((level) => level.slug === playing.slug) ?? null;
  }, [boot, playing]);

  const playingMeta = useMemo(() => {
    if (!boot || !playing) return null;
    const sorted = [...boot.menu.levels].sort(
      (a, b) => a.sortOrder - b.sortOrder,
    );
    const index = sorted.findIndex((level) => level.slug === playing.slug);
    return {
      levelIndex: index >= 0 ? index + 1 : 1,
      levelCount: sorted.length,
      nextSlug: index >= 0 ? (sorted[index + 1]?.slug ?? null) : null,
    };
  }, [boot, playing]);

  if (loading) {
    return (
      <div className="web-boot">
        <div className="web-boot-card">
          <div className="web-boot-mark">▣</div>
          <div className="web-boot-title">窗口之外</div>
          <div className="web-boot-text">{t('zh-CN', 'web.loading')}</div>
        </div>
      </div>
    );
  }

  if (loadError || !boot) {
    return (
      <div className="web-boot">
        <div className="web-boot-card">
          <div className="web-boot-mark">!</div>
          <div className="web-boot-title">窗口之外 · Next.js</div>
          <div className="web-boot-error">
            {t('zh-CN', 'web.loadError', { message: loadError ?? '' })}
          </div>
          <button
            type="button"
            className="primary-btn"
            onClick={() => window.location.reload()}
          >
            {t('zh-CN', 'web.retrySave')}
          </button>
        </div>
      </div>
    );
  }

  if (playing && playingLevel && playingMeta) {
    return (
      <GameScreen
        key={`${playing.slug}:${playing.runId}`}
        level={playingLevel}
        levelIndex={playingMeta.levelIndex}
        levelCount={playingMeta.levelCount}
        questions={boot.questions}
        settings={boot.menu.settings}
        nextSlug={playingMeta.nextSlug}
        onMenuUpdated={(menu) =>
          setBoot((previous) => (previous ? { ...previous, menu } : previous))
        }
        onExit={exitToMenu}
        onRetry={retryCurrent}
        onNext={nextLevel}
      />
    );
  }

  const menu = boot.menu;
  const progressPct =
    menu.totalLevels > 0
      ? Math.round((menu.completedCount / menu.totalLevels) * 100)
      : 0;

  return (
    <div className="app web-app">
      <header className="titlebar">
        <div className="titlebar-brand">
          <span className="brand-mark">▣</span>
          <span className="brand-name">{tr('app.title')}</span>
          <span className="brand-sub">OUT OF THE WINDOW</span>
        </div>
        <div className="titlebar-right">
          <span className="db-chip web-edition-chip">{tr('web.edition')}</span>
          <button
            type="button"
            className="help-chip"
            onClick={() => setModal({ type: 'help' })}
          >
            <span className="help-chip-mark">?</span>
            <span>{tr('menu.help')}</span>
          </button>
          <span className="db-chip" title="MySQL · window_outside">
            <span className="db-dot" />
            <span>{tr('menu.dbConnected')}</span>
          </span>
        </div>
      </header>

      <div className="workspace">
        <aside className="sidebar">
          <div className="profile-card">
            <div className="profile-label">{tr('menu.playingAs')}</div>
            <select
              className="profile-select"
              value={menu.player.id}
              disabled={busy}
              onChange={(event) => {
                const playerId = Number(event.target.value);
                if (Number.isFinite(playerId)) {
                  void dispatch({ type: 'switchPlayer', playerId });
                }
              }}
            >
              {menu.players.map((player) => (
                <option key={player.id} value={player.id}>
                  {player.nickname}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="ghost-btn"
              onClick={() => {
                setProfileName('');
                setModal({ type: 'newProfile' });
              }}
            >
              ＋ {tr('menu.newProfile')}
            </button>
          </div>

          <nav className="nav">
            <button
              type="button"
              className={`nav-btn${view === 'levels' ? ' active' : ''}`}
              onClick={() => setView('levels')}
            >
              <span className="nav-ico">▦</span>
              <span>{tr('menu.levels')}</span>
            </button>
            <button
              type="button"
              className={`nav-btn${view === 'achievements' ? ' active' : ''}`}
              onClick={() => setView('achievements')}
            >
              <span className="nav-ico">✦</span>
              <span>{tr('menu.achievements')}</span>
            </button>
            <button
              type="button"
              className={`nav-btn${view === 'settings' ? ' active' : ''}`}
              onClick={() => setView('settings')}
            >
              <span className="nav-ico">⚙</span>
              <span>{tr('menu.settings')}</span>
            </button>
          </nav>

          <div className="side-progress">
            <div className="side-progress-num">
              {tr('menu.progress', {
                done: menu.completedCount,
                total: menu.totalLevels,
              })}
            </div>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
          <div className="side-foot">OUT OF THE WINDOW · NEXT.JS</div>
        </aside>

        <main className="content">
          {view === 'levels' && (
            <LevelsView
              menu={menu}
              tr={tr}
              onStart={startLevel}
              onSetView={setView}
            />
          )}
          {view === 'achievements' && (
            <AchievementsView menu={menu} tr={tr} />
          )}
          {view === 'settings' && (
            <SettingsView
              menu={menu}
              tr={tr}
              busy={busy}
              onAction={(action) => void dispatch(action)}
              onHelp={() => setModal({ type: 'help' })}
              onNewProfile={() => {
                setProfileName('');
                setModal({ type: 'newProfile' });
              }}
              onDeleteProfile={(playerId, nickname) =>
                setModal({ type: 'deleteProfile', playerId, nickname })
              }
            />
          )}
          <footer className="content-footer">{tr('menu.footer')}</footer>
        </main>
      </div>

      {toast && (
        <div className={`toast${toast.kind === 'error' ? ' error' : ''}`}>
          {toast.message}
        </div>
      )}

      {modal?.type === 'help' && (
        <HelpModal tr={tr} onClose={() => setModal(null)} />
      )}

      {modal?.type === 'newProfile' && (
        <div
          className="modal-root"
          onClick={(event) => {
            if (event.target === event.currentTarget) setModal(null);
          }}
        >
          <div className="modal-card">
            <div className="modal-title">{tr('menu.newProfile')}</div>
            <div className="modal-text">{tr('menu.profileName')}</div>
            <input
              className="modal-input"
              type="text"
              maxLength={32}
              placeholder={tr('menu.profileName')}
              value={profileName}
              autoFocus
              onChange={(event) => setProfileName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  const nickname = profileName.trim();
                  if (!nickname) return;
                  setModal(null);
                  void dispatch({ type: 'createPlayer', nickname });
                } else if (event.key === 'Escape') {
                  setModal(null);
                }
              }}
            />
            <div className="modal-actions">
              <button
                type="button"
                className="modal-btn"
                onClick={() => setModal(null)}
              >
                {tr('menu.cancel')}
              </button>
              <button
                type="button"
                className="modal-btn primary"
                onClick={() => {
                  const nickname = profileName.trim();
                  if (!nickname) return;
                  setModal(null);
                  void dispatch({ type: 'createPlayer', nickname });
                }}
              >
                {tr('menu.create')}
              </button>
            </div>
          </div>
        </div>
      )}

      {modal?.type === 'deleteProfile' && (
        <div
          className="modal-root"
          onClick={(event) => {
            if (event.target === event.currentTarget) setModal(null);
          }}
        >
          <div className="modal-card">
            <div className="modal-title">{tr('menu.confirm')}</div>
            <div className="modal-text">
              {tr('menu.deleteConfirm', { name: modal.nickname })}
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="modal-btn"
                onClick={() => setModal(null)}
              >
                {tr('menu.cancel')}
              </button>
              <button
                type="button"
                className="modal-btn danger"
                onClick={() => {
                  const playerId = modal.playerId;
                  setModal(null);
                  void dispatch({ type: 'deletePlayer', playerId });
                }}
              >
                {tr('menu.confirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
