import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { cloneWindows, materializeWindows } from '../core/alignment';
import { WINDOW_HEADER_HEIGHT } from '../core/constants';
import {
  QuizRound,
  pickGateQuestion,
  prepareQuizQuestions,
  type QuizQuestion,
} from '../core/quiz';
import type { GameSession } from '../app/session';
import { GameSession as Session } from '../app/session';
import type { AppSettings } from '../app/settings';
import type { GameSnapshot, MenuState, ResultSnapshot } from '../shared/ipc';
import type { WebCompleteRequest, WebCompleteResponse, WebLevel } from '../shared/web';
import { t } from '../shared/i18n';
import { PALETTES } from '../renderer/palettes';
import { drawRoom } from '../renderer/room-renderer';

const FIXED_DT = 1 / 60;
const MAX_FRAME_STEPS = 5;
const SNAP_THRESHOLD = 36;
const QUIZ_GATE_TIME_MS = 20_000;
const OPTION_KEYS = ['A', 'B', 'C', 'D'];
const ACHIEVEMENT_TITLE_KEYS: Record<string, string> = {
  'first-clear': 'achievement.firstClear.title',
  'no-undo': 'achievement.noUndo.title',
  'quick-clear': 'achievement.quickClear.title',
  'window-master': 'achievement.windowMaster.title',
  'all-clear': 'achievement.allClear.title',
  'quiz-ace': 'achievement.quizAce.title',
};

interface GateState {
  roomId: string;
  round: QuizRound;
  question: QuizQuestion;
  attempt: number;
  startedAt: number;
}

interface DragState {
  roomId: string;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startWinX: number;
  startWinY: number;
  moved: boolean;
}

interface GameScreenProps {
  level: WebLevel;
  levelIndex: number;
  levelCount: number;
  questions: QuizQuestion[];
  settings: AppSettings;
  nextSlug: string | null;
  onMenuUpdated: (menu: MenuState) => void;
  onExit: () => void;
  onRetry: () => void;
  onNext: (slug: string) => void;
}

function optionIndexFromKey(key: string): number | null {
  const lower = key.toLowerCase();
  if (lower === '1' || lower === 'a') return 0;
  if (lower === '2' || lower === 'b') return 1;
  if (lower === '3' || lower === 'c') return 2;
  if (lower === '4' || lower === 'd') return 3;
  return null;
}

function formatClock(ms: number): string {
  const total = Math.floor(ms / 100) / 10;
  const minutes = Math.floor(total / 60);
  const seconds = (total - minutes * 60).toFixed(1).padStart(4, '0');
  return `${String(minutes).padStart(2, '0')}:${seconds}`;
}

function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function roomLabel(roomId: string): string {
  return roomId.replace(/^r-/, '').toUpperCase() || roomId;
}

export default function GameScreen({
  level,
  levelIndex,
  levelCount,
  questions,
  settings,
  nextSlug,
  onMenuUpdated,
  onExit,
  onRetry,
  onNext,
}: GameScreenProps) {
  const tr = useCallback(
    (key: string, vars?: Record<string, string | number>) =>
      t(settings.language, key, vars),
    [settings.language],
  );

  const layout = useMemo(() => {
    const relative = materializeWindows(level, 0, 0);
    const minX = Math.min(...relative.map((w) => w.x));
    const maxX = Math.max(...relative.map((w) => w.x + w.width));
    const minTop = Math.min(...relative.map((w) => w.y - WINDOW_HEADER_HEIGHT));
    const maxBottom = Math.max(...relative.map((w) => w.y + w.height));
    const layoutWidth = maxX - minX;
    const layoutHeight = maxBottom - minTop;
    const boardWidth = Math.max(820, Math.ceil(layoutWidth + 220));
    const boardHeight = Math.max(500, Math.ceil(layoutHeight + 160));
    const originX = Math.round((boardWidth - layoutWidth) / 2 - minX);
    const originY = Math.round((boardHeight - layoutHeight) / 2 - minTop);
    return {
      boardWidth,
      boardHeight,
      initialWindows: materializeWindows(level, originX, originY),
    };
  }, [level]);

  const sessionRef = useRef<GameSession | null>(null);
  if (sessionRef.current === null) {
    sessionRef.current = new Session(level, {
      initialWindows: layout.initialWindows,
    });
  }

  const propsRef = useRef({
    level,
    questions,
    settings,
    nextSlug,
    onMenuUpdated,
    onExit,
    onRetry,
    onNext,
  });
  propsRef.current = {
    level,
    questions,
    settings,
    nextSlug,
    onMenuUpdated,
    onExit,
    onRetry,
    onNext,
  };

  const keysRef = useRef({ left: false, right: false });
  const jumpQueuedRef = useRef(false);
  const completedRef = useRef(false);
  const gateRef = useRef<GateState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const canvasRefs = useRef(new Map<string, HTMLCanvasElement>());
  const renderQueuedRef = useRef(false);
  const submittingRef = useRef(false);
  const gateSolvedRef = useRef(false);
  const gateFirstTryRef = useRef(false);
  const gateAttemptRef = useRef(0);
  const gateCategoryRef = useRef('mixed');
  const gateDurationRef = useRef(0);

  const [, forceRender] = useReducer((value: number) => value + 1, 0);
  const [result, setResult] = useState<ResultSnapshot | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [hintVisible, setHintVisible] = useState(true);

  const requestRender = useCallback(() => {
    if (renderQueuedRef.current) return;
    renderQueuedRef.current = true;
    window.requestAnimationFrame(() => {
      renderQueuedRef.current = false;
      forceRender();
    });
  }, []);

  const canvasSetters = useMemo(() => {
    const map: Record<string, (node: HTMLCanvasElement | null) => void> = {};
    for (const room of level.rooms) {
      map[room.id] = (node) => {
        if (node) canvasRefs.current.set(room.id, node);
        else canvasRefs.current.delete(room.id);
      };
    }
    return map;
  }, [level]);

  const allKeys = useMemo(
    () => level.rooms.flatMap((room) => room.keys.map((key) => key.id)),
    [level],
  );

  const buildRenderSnapshot = useCallback(
    (session: GameSession): GameSnapshot => ({
      levelSlug: level.slug,
      titleKey: level.titleKey,
      roomOrder: level.rooms.map((room) => room.id),
      windows: cloneWindows(session.windows),
      connections: session.connections.map((connection) => ({
        from: { ...connection.from },
        to: { ...connection.to },
        fromWindowY: connection.fromWindowY,
        toWindowY: connection.toWindowY,
      })),
      actor: { ...session.state.actor },
      collectedKeys: [...session.state.collectedKeys],
      openDoorIds: [...session.state.openDoorIds],
      pressedButtons: [...session.state.pressedButtons],
      timeMs: Math.round(session.state.timeMs),
      steps: session.state.steps,
      deaths: session.state.deaths,
      windowMoves: session.windowMoves,
      status: session.state.status,
      canUndo: session.canUndo,
      undoDepth: session.undoDepth,
      levelIndex,
      levelCount,
      focusedRoomId: session.state.actor.roomId,
      theme: settings.theme,
      language: settings.language,
      quizGate: null,
      result: null,
    }),
    [level, levelIndex, levelCount, settings],
  );

  const drawAll = useCallback(
    (session: GameSession) => {
      const snapshot = buildRenderSnapshot(session);
      const palette = PALETTES[settings.theme] ?? PALETTES.midnight;
      const keysDone = allKeys.every((keyId) =>
        snapshot.collectedKeys.includes(keyId),
      );
      const now = performance.now();
      for (const room of level.rooms) {
        const canvas = canvasRefs.current.get(room.id);
        if (!canvas) continue;
        const context = canvas.getContext('2d');
        if (!context) continue;
        context.setTransform(2, 0, 0, 2, 0, 0);
        drawRoom(context, {
          room,
          snapshot,
          palette,
          time: now,
          keysDone,
        });
      }
    },
    [allKeys, buildRenderSnapshot, level, settings.theme],
  );

  const submitCompletion = useCallback(async (): Promise<void> => {
    if (submittingRef.current) return;
    const session = sessionRef.current;
    if (!session) return;
    const current = propsRef.current;
    submittingRef.current = true;
    setSubmitting(true);
    setSaveError(null);
    const payload: WebCompleteRequest = {
      levelSlug: current.level.slug,
      timeMs: Math.round(session.state.timeMs),
      steps: session.state.steps,
      windowMoves: session.windowMoves,
      deaths: session.state.deaths,
      usedUndo: session.undoUsed,
    };
    if (gateSolvedRef.current) {
      payload.quizFirstTry = gateFirstTryRef.current;
      payload.quizAttempt = gateAttemptRef.current;
      payload.quizCategory = gateCategoryRef.current;
      payload.quizDurationMs = gateDurationRef.current;
    }
    try {
      const response = await fetch('/api/complete-level', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as WebCompleteResponse & {
        error?: string;
      };
      if (!response.ok || !data.result || !data.menu) {
        throw new Error(data.error ?? `HTTP ${response.status}`);
      }
      current.onMenuUpdated(data.menu);
      setResult(data.result);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : String(error));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }, []);

  const beginGateOrComplete = useCallback(() => {
    const session = sessionRef.current;
    if (!session) return;
    const current = propsRef.current;
    const raw = pickGateQuestion(current.questions, current.level.sortOrder);
    if (!raw) {
      void submitCompletion();
      return;
    }
    const prepared = prepareQuizQuestions([raw], 'mixed', 1);
    const question = prepared[0];
    if (!question) {
      void submitCompletion();
      return;
    }
    gateRef.current = {
      roomId: session.state.actor.roomId,
      round: new QuizRound(prepared, { questionTimeMs: QUIZ_GATE_TIME_MS }),
      question,
      attempt: 1,
      startedAt: performance.now(),
    };
    gateSolvedRef.current = false;
    setHintVisible(false);
    forceRender();
  }, [submitCompletion]);

  const answerGate = useCallback((optionIndex: number) => {
    const gate = gateRef.current;
    if (!gate || gate.round.status !== 'answering') return;
    if (!gate.round.answer(optionIndex)) return;
    forceRender();
  }, []);

  const nextGate = useCallback(() => {
    const gate = gateRef.current;
    if (!gate || gate.round.status !== 'revealed') return;
    const last = gate.round.history[gate.round.history.length - 1];
    const correct = Boolean(last?.correct);
    if (correct) {
      gateSolvedRef.current = true;
      gateFirstTryRef.current = gate.attempt === 1;
      gateAttemptRef.current = gate.attempt;
      gateCategoryRef.current = gate.question.category;
      gateDurationRef.current = Math.max(
        1,
        Math.round(performance.now() - gate.startedAt),
      );
      gateRef.current = null;
      forceRender();
      void submitCompletion();
      return;
    }
    const nextAttempt = gate.attempt + 1;
    const current = propsRef.current;
    const raw =
      pickGateQuestion(
        current.questions,
        current.level.sortOrder + nextAttempt * 5,
      ) ?? current.questions[0];
    if (!raw) {
      gateRef.current = null;
      forceRender();
      void submitCompletion();
      return;
    }
    const prepared = prepareQuizQuestions([raw], 'mixed', 1);
    const nextQuestion = prepared[0];
    if (!nextQuestion) {
      gateRef.current = null;
      forceRender();
      void submitCompletion();
      return;
    }
    gateRef.current = {
      roomId: gate.roomId,
      round: new QuizRound(prepared, { questionTimeMs: QUIZ_GATE_TIME_MS }),
      question: nextQuestion,
      attempt: nextAttempt,
      startedAt: performance.now(),
    };
    forceRender();
  }, [submitCompletion]);

  const restartLevel = useCallback(() => {
    const session = sessionRef.current;
    if (!session) return;
    session.restart();
    keysRef.current = { left: false, right: false };
    jumpQueuedRef.current = false;
    completedRef.current = false;
    gateRef.current = null;
    gateSolvedRef.current = false;
    dragRef.current = null;
    setResult(null);
    setSaveError(null);
    setHintVisible(true);
    forceRender();
  }, []);

  const undoStep = useCallback(() => {
    const session = sessionRef.current;
    if (!session || gateRef.current || result) return;
    if (session.state.status !== 'playing') return;
    if (session.undoLast()) forceRender();
  }, [result]);

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>, roomId: string) => {
      if (event.button !== 0) return;
      const session = sessionRef.current;
      if (
        !session ||
        session.state.status !== 'playing' ||
        gateRef.current ||
        result ||
        submittingRef.current
      ) {
        return;
      }
      const win = session.windows.find((item) => item.roomId === roomId);
      if (!win) return;
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      session.checkpoint();
      dragRef.current = {
        roomId,
        pointerId: event.pointerId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        startWinX: win.x,
        startWinY: win.y,
        moved: false,
      };
    },
    [result],
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const session = sessionRef.current;
      if (!session) return;
      const dx = event.clientX - drag.startClientX;
      const dy = event.clientY - drag.startClientY;
      if (!drag.moved && Math.hypot(dx, dy) < 3) return;
      drag.moved = true;
      const room = propsRef.current.level.rooms.find(
        (item) => item.id === drag.roomId,
      );
      if (!room) return;
      const maxX = Math.max(0, layout.boardWidth - room.width);
      const minY = WINDOW_HEADER_HEIGHT;
      const maxY = Math.max(minY, layout.boardHeight - room.height);
      const nextX = clamp(Math.round(drag.startWinX + dx), 0, maxX);
      const nextY = clamp(Math.round(drag.startWinY + dy), minY, maxY);
      if (session.updateWindowPosition(drag.roomId, nextX, nextY)) {
        requestRender();
      }
    },
    [layout.boardHeight, layout.boardWidth, requestRender],
  );

  const finishPointer = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      dragRef.current = null;
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // pointer capture may already be released
      }
      const session = sessionRef.current;
      if (!session) return;
      if (drag.moved) {
        const room = propsRef.current.level.rooms.find(
          (item) => item.id === drag.roomId,
        );
        const suggestion = session.suggestSnap(drag.roomId, SNAP_THRESHOLD);
        if (room && suggestion && suggestion.distance > 0.01) {
          const maxX = Math.max(0, layout.boardWidth - room.width);
          const minY = WINDOW_HEADER_HEIGHT;
          const maxY = Math.max(minY, layout.boardHeight - room.height);
          session.updateWindowPosition(
            drag.roomId,
            clamp(Math.round(suggestion.x), 0, maxX),
            clamp(Math.round(suggestion.y), minY, maxY),
          );
        }
        const win = session.windows.find((item) => item.roomId === drag.roomId);
        if (
          win &&
          (Math.abs(win.x - drag.startWinX) > 0.5 ||
            Math.abs(win.y - drag.startWinY) > 0.5)
        ) {
          session.windowMoves += 1;
        }
      }
      requestRender();
    },
    [layout.boardHeight, layout.boardWidth, requestRender],
  );

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let accumulator = 0;
    let cancelled = false;
    const loop = (now: number) => {
      if (cancelled) return;
      let delta = (now - last) / 1000;
      last = now;
      if (delta > 0.25) delta = 0.25;
      const session = sessionRef.current;
      if (session) {
        const gate = gateRef.current;
        if (gate && gate.round.status === 'answering') {
          const expired = gate.round.tick(delta * 1000);
          if (expired) requestRender();
        }
        if (session.state.status === 'playing' && !gate) {
          accumulator += delta;
          let steps = 0;
          while (accumulator >= FIXED_DT && steps < MAX_FRAME_STEPS) {
            accumulator -= FIXED_DT;
            steps += 1;
            const move = ((keysRef.current.right ? 1 : 0) -
              (keysRef.current.left ? 1 : 0)) as -1 | 0 | 1;
            const events = session.step(
              { move, jumpPressed: jumpQueuedRef.current },
              FIXED_DT,
            );
            jumpQueuedRef.current = false;
            if (
              events.some((event) => event.type === 'completed') &&
              !completedRef.current
            ) {
              completedRef.current = true;
              beginGateOrComplete();
            }
          }
        }
        drawAll(session);
      }
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, [beginGateOrComplete, drawAll, requestRender]);

  useEffect(() => {
    const timer = window.setInterval(() => forceRender(), 100);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => setHintVisible(false), 8000);
    return () => window.clearTimeout(timeout);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const gate = gateRef.current;
      if (gate) {
        if (event.code === 'Escape') {
          if (!event.repeat) propsRef.current.onExit();
          return;
        }
        event.preventDefault();
        if (event.repeat) return;
        if (gate.round.status === 'answering') {
          const index = optionIndexFromKey(event.key);
          if (index !== null) answerGate(index);
        } else if (
          gate.round.status === 'revealed' &&
          (event.key === 'Enter' || event.key === ' ')
        ) {
          nextGate();
        }
        return;
      }
      if (result || submitting || saveError) {
        if (event.code === 'Escape') {
          propsRef.current.onExit();
          return;
        }
        if (result && event.code === 'Enter' && !event.repeat) {
          event.preventDefault();
          const next = propsRef.current.nextSlug;
          if (next) propsRef.current.onNext(next);
        }
        return;
      }
      if (event.code === 'KeyH') {
        if (!event.repeat) {
          event.preventDefault();
          setHintVisible((visible) => !visible);
        }
        return;
      }
      switch (event.code) {
        case 'ArrowLeft':
        case 'KeyA':
          event.preventDefault();
          keysRef.current.left = true;
          break;
        case 'ArrowRight':
        case 'KeyD':
          event.preventDefault();
          keysRef.current.right = true;
          break;
        case 'Space':
        case 'ArrowUp':
        case 'KeyW': {
          event.preventDefault();
          if (!event.repeat) {
            const session = sessionRef.current;
            if (
              session &&
              session.state.status === 'playing' &&
              session.state.actor.onGround
            ) {
              session.checkpoint();
              jumpQueuedRef.current = true;
            }
          }
          break;
        }
        case 'KeyR':
          if (!event.repeat) {
            event.preventDefault();
            restartLevel();
          }
          break;
        case 'KeyZ':
          if ((event.ctrlKey || event.metaKey) && !event.repeat) {
            event.preventDefault();
            undoStep();
          }
          break;
        case 'Escape':
          if (!event.repeat) propsRef.current.onExit();
          break;
        default:
          break;
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'ArrowLeft' || event.code === 'KeyA') {
        keysRef.current.left = false;
      } else if (event.code === 'ArrowRight' || event.code === 'KeyD') {
        keysRef.current.right = false;
      }
    };
    const onBlur = () => {
      keysRef.current = { left: false, right: false };
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [answerGate, nextGate, restartLevel, result, saveError, submitting, undoStep]);

  const session = sessionRef.current;
  if (!session) return <div className="web-loading">Loading…</div>;
  const gate = gateRef.current;
  const windows = session.windows;
  const collectedKeys = session.state.collectedKeys.length;
  const hudBlocked = Boolean(gate) || Boolean(result) || submitting;

  const renderGate = (currentGate: GateState) => {
    const round = currentGate.round;
    const revealed = round.status === 'revealed';
    const last = revealed && round.history.length > 0
      ? round.history[round.history.length - 1]
      : null;
    const correct = Boolean(last?.correct);
    const timedOut = revealed && round.timedOut;
    const selected = round.selectedIndex;
    const correctIndex = currentGate.question.answerIndex;
    const remaining = round.timeRemainingMs;
    const ratio =
      round.questionTimeMs > 0
        ? Math.max(0, Math.min(1, remaining / round.questionTimeMs))
        : 0;
    return (
      <div className="web-gate">
        <div className="web-gate-card">
          <div className="web-gate-head">
            <div className="web-gate-kicker">{tr('room.quiz.kicker')}</div>
            <div className="web-gate-badges">
              {currentGate.attempt > 1 && (
                <span className="web-gate-attempt">
                  {tr('web.gateAttempt', { n: currentGate.attempt })}
                </span>
              )}
              <span className="web-gate-badge">{tr('room.quiz.badge')}</span>
            </div>
          </div>
          <div className="web-gate-subtitle">{tr('room.quiz.subtitle')}</div>
          <div className="web-gate-timer">
            <div className="web-gate-timer-track">
              <div
                className={`web-gate-timer-fill${ratio <= 0.25 && !revealed ? ' low' : ''}`}
                style={{ width: `${ratio * 100}%` }}
              />
            </div>
            <span className="web-gate-timer-text">
              {timedOut
                ? tr('quiz.timeUp')
                : tr('quiz.timeLeft', {
                    s: Math.max(0, Math.ceil(remaining / 1000)),
                  })}
            </span>
          </div>
          <div className="web-gate-prompt">{currentGate.question.prompt}</div>
          <div className="web-gate-options">
            {currentGate.question.options.map((optionText, index) => {
              const classes = ['web-gate-option'];
              if (revealed) {
                if (index === correctIndex) classes.push('correct');
                else if (index === selected) classes.push('wrong');
                else classes.push('dimmed');
              }
              return (
                <button
                  key={`${currentGate.question.code}-${currentGate.attempt}-${index}`}
                  type="button"
                  className={classes.join(' ')}
                  disabled={revealed}
                  onClick={() => answerGate(index)}
                >
                  <span className="web-gate-option-key">
                    {OPTION_KEYS[index] ?? String(index + 1)}
                  </span>
                  <span className="web-gate-option-text">{optionText}</span>
                  {revealed && index === correctIndex && (
                    <span className="web-gate-option-mark">✓</span>
                  )}
                  {revealed && index === selected && index !== correctIndex && (
                    <span className="web-gate-option-mark">✕</span>
                  )}
                </button>
              );
            })}
          </div>
          {revealed ? (
            <div
              className={`web-gate-feedback ${correct ? 'correct' : 'wrong'}`}
            >
              <div className="web-gate-feedback-title">
                {timedOut
                  ? tr('quiz.timeoutAnswer')
                  : correct
                    ? tr('quiz.correct')
                    : tr('quiz.wrong')}
              </div>
              <div className="web-gate-correct-answer">
                {tr('quiz.correctAnswer', {
                  answer: currentGate.question.options[correctIndex] ?? '',
                })}
              </div>
              <div className="web-gate-explanation">
                <div className="web-gate-explanation-label">
                  {tr('quiz.explanation')}
                </div>
                <div className="web-gate-explanation-text">
                  {currentGate.question.explanation}
                </div>
              </div>
              <button
                type="button"
                className="web-gate-next-btn"
                onClick={() => nextGate()}
              >
                {correct ? tr('room.quiz.finish') : tr('room.quiz.retry')}
              </button>
            </div>
          ) : (
            <div className="web-gate-key-hint">{tr('room.quiz.keyHint')}</div>
          )}
        </div>
      </div>
    );
  };

  const renderResult = (currentResult: ResultSnapshot) => {
    const tags: Array<{ text: string; kind: string }> = [];
    if (currentResult.isNewBestTime) {
      tags.push({ text: `★ ${tr('menu.bestTime')}`, kind: 'record' });
    }
    if (currentResult.isNewBestSteps) {
      tags.push({ text: `★ ${tr('menu.bestSteps')}`, kind: 'record' });
    }
    if (currentResult.isNewBestWindowMoves) {
      tags.push({ text: `★ ${tr('room.result.windowMoves')}`, kind: 'record' });
    }
    for (const code of currentResult.newAchievements) {
      const titleKey = ACHIEVEMENT_TITLE_KEYS[code];
      const name = titleKey ? tr(titleKey) : code;
      tags.push({
        text: `✦ ${tr('room.result.achievement', { name })}`,
        kind: 'achievement',
      });
    }
    if (currentResult.quizFirstTry) {
      tags.push({
        text: `✦ ${tr('room.quiz.firstTryTag')}`,
        kind: 'achievement',
      });
    }
    if (currentResult.usedUndo) {
      tags.push({ text: tr('room.result.undoUsed'), kind: '' });
    }
    return (
      <div className="web-overlay">
        <div className="web-result-card">
          <div className="web-result-kicker">{tr('room.levelOf', { i: levelIndex, n: levelCount })}</div>
          <div className="web-result-title-row">
            <div className="web-result-title">{tr('room.result.title')}</div>
            <div className="web-result-level">{tr(level.titleKey)}</div>
          </div>
          <div className="web-result-stats">
            <div className="web-result-stat">
              <div className="web-result-stat-label">{tr('room.result.time')}</div>
              <div className="web-result-stat-value">{formatSeconds(currentResult.timeMs)}</div>
            </div>
            <div className="web-result-stat">
              <div className="web-result-stat-label">{tr('room.result.steps')}</div>
              <div className="web-result-stat-value">{currentResult.steps}</div>
            </div>
            <div className="web-result-stat">
              <div className="web-result-stat-label">{tr('room.result.windowMoves')}</div>
              <div className="web-result-stat-value">{currentResult.windowMoves}</div>
            </div>
            <div className="web-result-stat">
              <div className="web-result-stat-label">{tr('room.result.deaths')}</div>
              <div className="web-result-stat-value">{currentResult.deaths}</div>
            </div>
          </div>
          {tags.length > 0 && (
            <div className="web-result-tags">
              {tags.map((tag, index) => (
                <span
                  key={`${tag.text}-${index}`}
                  className={`web-result-tag${tag.kind ? ` ${tag.kind}` : ''}`}
                >
                  {tag.text}
                </span>
              ))}
            </div>
          )}
          <div className="web-result-actions">
            {currentResult.hasNext && nextSlug && (
              <button
                type="button"
                className="primary-btn"
                onClick={() => propsRef.current.onNext(nextSlug)}
              >
                {tr('room.result.next')}
              </button>
            )}
            <button
              type="button"
              className="ghost-btn"
              onClick={() => propsRef.current.onRetry()}
            >
              {tr('room.result.retry')}
            </button>
            <button
              type="button"
              className={currentResult.hasNext && nextSlug ? 'ghost-btn' : 'primary-btn'}
              onClick={() => propsRef.current.onExit()}
            >
              {tr('room.result.toMenu')}
            </button>
          </div>
        </div>
      </div>
    );
  };

  const allKeyCount = allKeys.length;
  const hintKey = `level.${levelIndex}.hint`;
  const hintText = tr(hintKey);
  const hintIsMissing = hintText === hintKey;

  return (
    <div className="web-game">
      <header className="web-game-top">
        <div className="web-game-title-block">
          <div className="web-game-title">
            {tr('room.levelOf', { i: levelIndex, n: levelCount })} ·{' '}
            {tr(level.titleKey)}
          </div>
          <div className="web-game-sub">{tr('web.boardHint')}</div>
        </div>
        <div className="web-game-hud">
          <span className="web-hud-chip">{formatClock(session.state.timeMs)}</span>
          <span className="web-hud-chip">
            {tr('room.steps')} {session.state.steps}
          </span>
          <span className="web-hud-chip">
            {tr('room.moves')} {session.windowMoves}
          </span>
          {allKeyCount > 0 && (
            <span className="web-hud-chip">
              {tr('room.keys')} {collectedKeys}/{allKeyCount}
            </span>
          )}
        </div>
        <div className="web-game-actions">
          <button
            type="button"
            className="icon-btn"
            title={tr('room.undo')}
            disabled={!session.canUndo || session.state.status !== 'playing' || hudBlocked}
            onClick={() => undoStep()}
          >
            ↶
          </button>
          <button
            type="button"
            className="icon-btn"
            title={tr('room.restart')}
            disabled={Boolean(result) || submitting}
            onClick={() => restartLevel()}
          >
            ↻
          </button>
          <button
            type="button"
            className="ghost-btn web-exit-btn"
            onClick={() => propsRef.current.onExit()}
          >
            {tr('room.menu')}
          </button>
        </div>
      </header>

      <div className="web-board-wrap">
        <div
          className="web-board"
          style={{ width: layout.boardWidth, height: layout.boardHeight }}
        >
          {level.rooms.map((room) => {
            const win = windows.find((item) => item.roomId === room.id);
            if (!win) return null;
            const connectedHere = session.connections.some(
              (connection) =>
                connection.from.roomId === room.id ||
                connection.to.roomId === room.id,
            );
            const gateOpen = Boolean(gate && gate.roomId === room.id);
            return (
              <div
                key={room.id}
                className={`vwin${gateOpen ? ' gate-open' : ''}`}
                style={{
                  left: win.x,
                  top: win.y - WINDOW_HEADER_HEIGHT,
                  width: win.width,
                  height: win.height + WINDOW_HEADER_HEIGHT,
                }}
              >
                <div
                  className="vwin-head"
                  title={tr('web.dragHint')}
                  onPointerDown={(event) => handlePointerDown(event, room.id)}
                  onPointerMove={handlePointerMove}
                  onPointerUp={finishPointer}
                  onPointerCancel={finishPointer}
                >
                  <div className="vwin-dots">
                    <span />
                    <span />
                    <span />
                  </div>
                  <div className="vwin-title">
                    {tr('web.window', { id: roomLabel(room.id) })}
                  </div>
                  <div className="vwin-head-right">
                    {connectedHere && (
                      <span className="vwin-badge">{tr('room.connected')}</span>
                    )}
                    <span className="vwin-grip">⋮⋮</span>
                  </div>
                </div>
                <div className="vwin-stage">
                  <canvas
                    ref={canvasSetters[room.id]}
                    width={room.width * 2}
                    height={room.height * 2}
                    className="vwin-canvas"
                  />
                  {gateOpen && gate && renderGate(gate)}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {hintVisible && !gate && !result && !submitting && !saveError && (
        <div className="web-hint">
          <span className="web-hint-mark">✦</span>
          <div className="web-hint-copy">
            {!hintIsMissing && <div className="web-hint-text">{hintText}</div>}
            <div className="web-hint-keys">
              {tr('room.hint.move')} · {tr('room.hint.jump')}
              {level.rooms.length > 1 ? ` · ${tr('room.hint.drag')}` : ''}
            </div>
          </div>
        </div>
      )}

      {result && renderResult(result)}

      {(submitting || saveError) && !result && (
        <div className="web-overlay">
          <div className="web-status-card">
            {submitting ? (
              <>
                <div className="web-spinner" />
                <div className="web-status-text">{tr('web.submitting')}</div>
              </>
            ) : (
              <>
                <div className="web-status-error">
                  {tr('web.saveError', { message: saveError ?? '' })}
                </div>
                <div className="web-status-actions">
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={() => void submitCompletion()}
                  >
                    {tr('web.retrySave')}
                  </button>
                  <button
                    type="button"
                    className="ghost-btn"
                    onClick={() => propsRef.current.onExit()}
                  >
                    {tr('room.result.toMenu')}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
