import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Check,
  Copy,
  Play,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { ALL_QUESTIONS, getQuestionSet, type Question } from '../lib/questions';
import { exprEquals } from '../lib/tree';
import {
  connectBroker,
  generateRoomCode,
  topicState,
  topicToHost,
  type PlayerInfo,
  type PlayerToHostMsg,
  type RoomState,
} from '../lib/multiplayer';
import { sfx } from '../lib/sound';
import { TreeSvg } from './TreeSvg';
import { Footer } from './Footer';

interface HostViewProps {
  onBack: () => void;
}

const HOST_STORAGE_KEY = 'pa_host_state';
const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

interface SavedHostData {
  roomCode: string;
  roundCount: 8 | 12;
  timeLimitSec: number;
  state: RoomState;
}

function loadSavedHost(): SavedHostData | null {
  try {
    const raw = sessionStorage.getItem(HOST_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedHostData;
    if (parsed?.roomCode && parsed?.state?.roomCode === parsed.roomCode) {
      return parsed;
    }
  } catch {
    // ignore corrupt storage
  }
  return null;
}

function createFreshHost(roundCount: 8 | 12 = 8, timeLimitSec = 25): SavedHostData {
  const roomCode = generateRoomCode();
  return {
    roomCode,
    roundCount,
    timeLimitSec,
    state: {
      roomCode,
      phase: 'lobby',
      questionIds: getQuestionSet(roundCount).map((q) => q.id),
      questionIndex: 0,
      timeLimitSec,
      questionEndsAt: 0,
      players: [],
      answeredCount: 0,
      optionCounts: [0, 0, 0, 0],
      builderCorrectCount: 0,
      kickedIds: [],
      updatedAt: Date.now(),
    },
  };
}

export const HostView: React.FC<HostViewProps> = ({ onBack }) => {
  const initialData = useMemo(() => loadSavedHost() || createFreshHost(8, 25), []);
  const [roomCode, setRoomCode] = useState<string>(initialData.roomCode);
  const [roundCount, setRoundCount] = useState<8 | 12>(initialData.roundCount);
  const [timeLimitSec, setTimeLimitSec] = useState<number>(initialData.timeLimitSec);
  const [soundOn, setSoundOn] = useState(true);
  const [copied, setCopied] = useState(false);
  const [qrUrl, setQrUrl] = useState<string>('');
  const [connStatus, setConnStatus] = useState<'connecting' | 'connected' | 'reconnecting' | 'error'>('connecting');
  const [connDetail, setConnDetail] = useState('Se conectează...');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [state, setState] = useState<RoomState>(initialData.state);

  const stateRef = useRef(state);
  stateRef.current = state;
  const soundRef = useRef(soundOn);
  soundRef.current = soundOn;
  const clientRef = useRef<ReturnType<typeof connectBroker> | null>(null);

  // Persist host session across F5 / page refreshes
  useEffect(() => {
    try {
      const payload: SavedHostData = { roomCode, roundCount, timeLimitSec, state };
      sessionStorage.setItem(HOST_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }, [roomCode, roundCount, timeLimitSec, state]);

  const joinUrl = useMemo(() => {
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}?room=${roomCode}`;
  }, [roomCode]);

  const currentQuestion: Question | undefined = useMemo(() => {
    const qid = state.questionIds[state.questionIndex];
    return ALL_QUESTIONS.find((q) => q.id === qid);
  }, [state.questionIds, state.questionIndex]);

  const sortedPlayers = useMemo(
    () => [...state.players].sort((a, b) => b.score - a.score || b.streak - a.streak),
    [state.players]
  );

  // Generate QR code locally (zero external network calls)
  useEffect(() => {
    QRCode.toDataURL(joinUrl, {
      width: 320,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then(setQrUrl)
      .catch(() => {});
  }, [joinUrl]);

  const broadcastState = useCallback(
    (nextState: RoomState) => {
      const client = clientRef.current?.getClient();
      if (client && client.connected) {
        client.publish(topicState(nextState.roomCode), JSON.stringify(nextState), {
          qos: 0,
          retain: true,
        });
      }
    },
    []
  );

  const commitState = useCallback(
    (updater: (prev: RoomState) => RoomState) => {
      setState((prev) => {
        const next = { ...updater(prev), updatedAt: Date.now() };
        stateRef.current = next;
        broadcastState(next);
        return next;
      });
    },
    [broadcastState]
  );

  // Sync lobby settings when changed
  useEffect(() => {
    if (stateRef.current.phase !== 'lobby') return;
    commitState((prev) => ({
      ...prev,
      questionIds: getQuestionSet(roundCount).map((q) => q.id),
      timeLimitSec,
    }));
  }, [roundCount, timeLimitSec, commitState]);

  const handlePlayerMessage = useCallback(
    (msg: PlayerToHostMsg) => {
      const cur = stateRef.current;

      if (msg.type === 'request-state') {
        broadcastState(cur);
        return;
      }

      if (msg.type === 'join') {
        if (cur.kickedIds.includes(msg.playerId)) return;
        const cleanName = msg.name.trim().slice(0, 18) || 'Elev';
        const exists = cur.players.find((p) => p.id === msg.playerId);
        if (exists) {
          commitState((prev) => ({
            ...prev,
            players: prev.players.map((p) =>
              p.id === msg.playerId ? { ...p, name: cleanName, avatar: msg.avatar } : p
            ),
          }));
        } else {
          if (soundRef.current) sfx.join();
          const newPlayer: PlayerInfo = {
            id: msg.playerId,
            name: cleanName,
            avatar: msg.avatar,
            score: 0,
            streak: 0,
            lastPoints: 0,
            lastCorrect: null,
            answeredQuestionIdx: -1,
          };
          commitState((prev) => ({
            ...prev,
            players: [...prev.players, newPlayer],
          }));
        }
        return;
      }

      if (msg.type === 'answer') {
        if (cur.phase !== 'question') return;
        if (msg.questionIndex !== cur.questionIndex) return;
        const player = cur.players.find((p) => p.id === msg.playerId);
        if (!player || player.answeredQuestionIdx === cur.questionIndex) return;

        const q = ALL_QUESTIONS.find((item) => item.id === cur.questionIds[cur.questionIndex]);
        if (!q) return;

        let isCorrect = false;
        if (q.kind === 'builder') {
          isCorrect = exprEquals(msg.exprText || '', q.correctExpr || '');
        } else {
          isCorrect = msg.optionIndex === q.correctIndex;
        }

        const totalMs = cur.timeLimitSec * 1000;
        const remainingMs = Math.max(0, cur.questionEndsAt - Date.now());
        const nextStreak = isCorrect ? player.streak + 1 : 0;
        const speedBonus = isCorrect ? Math.round(400 * (remainingMs / totalMs)) : 0;
        const streakBonus = isCorrect && nextStreak >= 2 ? Math.min(nextStreak - 1, 3) * 100 : 0;
        const earned = isCorrect ? 600 + speedBonus + streakBonus : 0;

        commitState((prev) => {
          const updatedPlayers = prev.players.map((p) =>
            p.id === msg.playerId
              ? {
                  ...p,
                  score: p.score + earned,
                  streak: nextStreak,
                  lastPoints: earned,
                  lastCorrect: isCorrect,
                  answeredQuestionIdx: prev.questionIndex,
                }
              : p
          );
          const nextOptionCounts = [...prev.optionCounts];
          if (typeof msg.optionIndex === 'number' && msg.optionIndex >= 0 && msg.optionIndex < 4) {
            nextOptionCounts[msg.optionIndex] = (nextOptionCounts[msg.optionIndex] || 0) + 1;
          }
          const answeredCount = updatedPlayers.filter(
            (p) => p.answeredQuestionIdx === prev.questionIndex
          ).length;

          const allAnswered = updatedPlayers.length > 0 && answeredCount >= updatedPlayers.length;
          if (allAnswered && soundRef.current) sfx.reveal();

          return {
            ...prev,
            players: updatedPlayers,
            answeredCount,
            optionCounts: nextOptionCounts,
            builderCorrectCount: prev.builderCorrectCount + (q.kind === 'builder' && isCorrect ? 1 : 0),
            phase: allAnswered ? 'reveal' : prev.phase,
          };
        });
      }
    },
    [broadcastState, commitState]
  );

  // Connect to MQTT broker & listen to players for active roomCode
  useEffect(() => {
    const conn = connectBroker(
      (client) => {
        client.subscribe(topicToHost(roomCode), { qos: 0 });
        client.publish(topicState(roomCode), JSON.stringify(stateRef.current), {
          qos: 0,
          retain: true,
        });

        client.on('message', (_topic, payload) => {
          try {
            const msg = JSON.parse(payload.toString()) as PlayerToHostMsg;
            handlePlayerMessage(msg);
          } catch {
            // ignore malformed messages
          }
        });
      },
      (status, detail) => {
        setConnStatus(status);
        if (detail) setConnDetail(detail);
      }
    );
    clientRef.current = conn;

    const heartbeat = setInterval(() => {
      broadcastState(stateRef.current);
    }, 3000);

    return () => {
      clearInterval(heartbeat);
      conn.close();
    };
  }, [roomCode, handlePlayerMessage, broadcastState]);

  // Countdown tick during question phase
  useEffect(() => {
    if (state.phase !== 'question') return;
    const interval = setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (now >= stateRef.current.questionEndsAt && stateRef.current.phase === 'question') {
        if (soundRef.current) sfx.reveal();
        commitState((prev) => ({
          ...prev,
          phase: 'reveal',
          players: prev.players.map((p) =>
            p.answeredQuestionIdx === prev.questionIndex
              ? p
              : { ...p, streak: 0, lastPoints: 0, lastCorrect: false }
          ),
        }));
      }
    }, 200);
    return () => clearInterval(interval);
  }, [state.phase, commitState]);

  const createNewRoom = () => {
    const fresh = createFreshHost(roundCount, timeLimitSec);
    setRoomCode(fresh.roomCode);
    setState(fresh.state);
    stateRef.current = fresh.state;
  };

  const startGame = () => {
    const qIds = getQuestionSet(roundCount).map((q) => q.id);
    commitState((prev) => ({
      ...prev,
      phase: 'question',
      questionIds: qIds,
      questionIndex: 0,
      timeLimitSec,
      questionEndsAt: Date.now() + timeLimitSec * 1000,
      answeredCount: 0,
      optionCounts: [0, 0, 0, 0],
      builderCorrectCount: 0,
      players: prev.players.map((p) => ({
        ...p,
        score: 0,
        streak: 0,
        lastPoints: 0,
        lastCorrect: null,
        answeredQuestionIdx: -1,
      })),
    }));
  };

  const revealNow = () => {
    if (soundRef.current) sfx.reveal();
    commitState((prev) => ({
      ...prev,
      phase: 'reveal',
      players: prev.players.map((p) =>
        p.answeredQuestionIdx === prev.questionIndex
          ? p
          : { ...p, streak: 0, lastPoints: 0, lastCorrect: false }
      ),
    }));
  };

  const nextQuestion = () => {
    const nextIdx = state.questionIndex + 1;
    if (nextIdx >= state.questionIds.length) {
      if (soundRef.current) sfx.podium();
      commitState((prev) => ({ ...prev, phase: 'podium' }));
      setTimeout(() => {
        confetti({ particleCount: 90, spread: 75, origin: { y: 0.6 } });
      }, 200);
      return;
    }
    commitState((prev) => ({
      ...prev,
      phase: 'question',
      questionIndex: nextIdx,
      questionEndsAt: Date.now() + prev.timeLimitSec * 1000,
      answeredCount: 0,
      optionCounts: [0, 0, 0, 0],
      builderCorrectCount: 0,
      players: prev.players.map((p) => ({
        ...p,
        lastPoints: 0,
        lastCorrect: null,
      })),
    }));
  };

  const kickPlayer = (pid: string) => {
    commitState((prev) => ({
      ...prev,
      players: prev.players.filter((p) => p.id !== pid),
      kickedIds: [...prev.kickedIds, pid],
    }));
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const remainingSec = Math.max(0, Math.ceil((state.questionEndsAt - nowMs) / 1000));
  const timerPct =
    state.phase === 'question'
      ? Math.max(0, Math.min(100, ((state.questionEndsAt - nowMs) / (state.timeLimitSec * 1000)) * 100))
      : 0;

  return (
    <div className="host-shell">
      <header className="topbar">
        <div className="topbar-left">
          <button className="btn btn-ghost btn-sm" onClick={onBack}>
            <ArrowLeft size={16} /> Acasă
          </button>
          <span className="brand-pill">PROFESOR · HOST</span>
          <span className="room-chip">
            Cameră: <strong>{roomCode}</strong>
          </span>
        </div>

        <div className="topbar-right">
          <span className={`conn-badge conn-${connStatus}`}>
            {connStatus === 'connected' ? <Wifi size={14} /> : <WifiOff size={14} />}
            {connStatus === 'connected' ? 'Live' : connDetail}
          </span>
          <span className="player-count-pill">
            <Users size={15} /> {state.players.length}
          </span>
          <button
            className="btn btn-ghost btn-icon"
            onClick={() => setSoundOn((s) => !s)}
            title={soundOn ? 'Dezactivează sunetul' : 'Activează sunetul'}
          >
            {soundOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
        </div>
      </header>

      <div className="host-content">
        {/* LOBBY PHASE */}
        {state.phase === 'lobby' && (
          <main className="host-lobby">
            <section className="lobby-qr-card">
              <span className="kicker">SCANEAZĂ CU TELEFONUL</span>
              <h2>Intră în camera clasei</h2>

              <div className="qr-frame">
                {qrUrl ? (
                  <img src={qrUrl} alt={`Cod QR camera ${roomCode}`} className="qr-img" />
                ) : (
                  <div className="qr-loading">Se generează QR...</div>
                )}
              </div>

              <div className="code-hero">
                <span className="code-label">COD CAMERĂ</span>
                <span className="code-value">{roomCode}</span>
              </div>

              <div className="qr-card-actions">
                <button className="btn btn-outline btn-sm w-full" onClick={copyLink}>
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                  {copied ? 'Link copiat!' : 'Copiază link-ul de intrare'}
                </button>
                <button
                  className="btn btn-ghost btn-sm w-full"
                  onClick={createNewRoom}
                  title="Generează un cod nou de cameră"
                >
                  <RefreshCw size={14} /> Generează cod nou
                </button>
              </div>
            </section>

            <section className="lobby-right">
              <div className="lobby-settings">
                <div className="setting-group">
                  <label>Număr de runde</label>
                  <div className="seg-control">
                    <button
                      className={roundCount === 8 ? 'seg-active' : ''}
                      onClick={() => setRoundCount(8)}
                    >
                      8 runde (~5 min)
                    </button>
                    <button
                      className={roundCount === 12 ? 'seg-active' : ''}
                      onClick={() => setRoundCount(12)}
                    >
                      12 runde (~9 min)
                    </button>
                  </div>
                </div>

                <div className="setting-group">
                  <label>Timp per întrebare</label>
                  <div className="seg-control">
                    {[20, 25, 35].map((sec) => (
                      <button
                        key={sec}
                        className={timeLimitSec === sec ? 'seg-active' : ''}
                        onClick={() => setTimeLimitSec(sec)}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="lobby-players-box">
                <div className="lobby-players-header">
                  <h3>
                    Elevi conectați <span className="count-badge">{state.players.length}</span>
                  </h3>
                  <button
                    className="btn btn-primary btn-lg"
                    onClick={startGame}
                    disabled={connStatus !== 'connected'}
                  >
                    <Play size={18} /> Pornește jocul
                  </button>
                </div>

                {state.players.length === 0 ? (
                  <div className="empty-lobby">
                    <p>Așteptăm elevii să scaneze codul QR...</p>
                    <span className="muted">
                      Poți testa și tu deschizând link-ul într-un tab nou sau pe telefon!
                    </span>
                  </div>
                ) : (
                  <div className="player-grid">
                    {state.players.map((p) => (
                      <div key={p.id} className="player-chip">
                        <span className="p-avatar">{p.avatar}</span>
                        <span className="p-name">{p.name}</span>
                        <button
                          className="p-kick"
                          onClick={() => kickPlayer(p.id)}
                          title="Elimină din cameră"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </main>
        )}

        {/* QUESTION / REVEAL PHASE */}
        {(state.phase === 'question' || state.phase === 'reveal') && currentQuestion && (
          <main className="host-stage">
            <div className="stage-meta">
              <span className="round-pill">
                Runda {state.questionIndex + 1} / {state.questionIds.length}
              </span>
              <span className="kind-pill">{currentQuestion.badge}</span>
              <div className="stage-actions">
                {state.phase === 'question' ? (
                  <>
                    <span className="ans-counter">
                      Răspunsuri: <strong>{state.answeredCount}</strong> / {state.players.length}
                    </span>
                    <span className={`timer-pill ${remainingSec <= 5 ? 'timer-urgent' : ''}`}>
                      {remainingSec}s
                    </span>
                    <button className="btn btn-outline btn-sm" onClick={revealNow}>
                      Arată răspunsul
                    </button>
                  </>
                ) : (
                  <button className="btn btn-primary" onClick={nextQuestion}>
                    {state.questionIndex + 1 >= state.questionIds.length
                      ? 'Vezi Podiumul 🏆'
                      : 'Următoarea rundă'}
                    <SkipForward size={17} />
                  </button>
                )}
              </div>
            </div>

            {state.phase === 'question' && (
              <div className="timer-bar-track">
                <div
                  className={`timer-bar-fill ${remainingSec <= 5 ? 'bar-urgent' : ''}`}
                  style={{ width: `${timerPct}%` }}
                />
              </div>
            )}

            <div className="stage-grid">
              <div className="stage-main-card">
                <h2 className="stage-prompt">{currentQuestion.prompt}</h2>

                {currentQuestion.prevExpr && (
                  <div className="prev-expr-banner">
                    Pasul anterior: <code>{currentQuestion.prevExpr}</code>
                  </div>
                )}

                {currentQuestion.displayExpr && (
                  <div className="expr-hero-box">
                    <code>{currentQuestion.displayExpr}</code>
                  </div>
                )}

                {currentQuestion.treeExpr && (
                  <TreeSvg
                    expr={currentQuestion.treeExpr}
                    highlightNodes={currentQuestion.highlightNodes}
                  />
                )}
                {!currentQuestion.treeExpr && state.phase === 'reveal' && currentQuestion.revealTreeExpr && (
                  <TreeSvg expr={currentQuestion.revealTreeExpr} />
                )}

                {currentQuestion.kind === 'builder' ? (
                  <div className="builder-host-box">
                    {state.phase === 'question' ? (
                      <p className="muted">
                        Elevii construiesc acum expresia pe telefoane folosind tastatura rapidă...
                      </p>
                    ) : (
                      <div className="correct-reveal-banner">
                        <span>Răspuns corect:</span>
                        <code>{currentQuestion.correctExpr}</code>
                        <span className="pill-ok">
                          {state.builderCorrectCount} elevi au scris corect!
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="options-grid-host">
                    {currentQuestion.options?.map((opt, idx) => {
                      const isCorrect = idx === currentQuestion.correctIndex;
                      const count = state.optionCounts[idx] || 0;
                      const cls =
                        state.phase === 'reveal'
                          ? isCorrect
                            ? 'opt-card opt-correct'
                            : 'opt-card opt-dim'
                          : 'opt-card';
                      return (
                        <div key={idx} className={cls}>
                          <span className={`opt-letter opt-l-${idx}`}>{OPTION_LETTERS[idx]}</span>
                          <span className="opt-text mono-auto">{opt}</span>
                          {state.phase === 'reveal' && (
                            <span className="opt-count">{count}</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {state.phase === 'reveal' && (
                  <div className="explanation-bar">
                    <strong>Explicație:</strong> {currentQuestion.explanation}
                  </div>
                )}
              </div>

              {state.phase === 'reveal' && (
                <aside className="leaderboard-card">
                  <h3>
                    <Trophy size={18} /> Clasament Live
                  </h3>
                  {sortedPlayers.length === 0 ? (
                    <p className="muted">Niciun elev conectat.</p>
                  ) : (
                    <ol className="lb-list">
                      {sortedPlayers.slice(0, 8).map((p, idx) => (
                        <li key={p.id} className="lb-item">
                          <span className="lb-rank">#{idx + 1}</span>
                          <span className="lb-avatar">{p.avatar}</span>
                          <span className="lb-name">{p.name}</span>
                          <span className="lb-score">
                            {p.score}
                            {p.lastPoints > 0 && (
                              <small className="lb-delta">+{p.lastPoints}</small>
                            )}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </aside>
              )}
            </div>
          </main>
        )}

        {/* PODIUM PHASE */}
        {state.phase === 'podium' && (
          <main className="podium-stage">
            <span className="kicker">CLASAMENT FINAL · PARANTEZE & ARBORI</span>
            <h1>Felicitări tuturor! 🎉</h1>

            <div className="podium-row">
              {[1, 0, 2].map((rankIdx) => {
                const p = sortedPlayers[rankIdx];
                if (!p) return null;
                const place = rankIdx + 1;
                return (
                  <div key={p.id} className={`podium-col podium-${place}`}>
                    <div className="podium-avatar">{p.avatar}</div>
                    <div className="podium-name">{p.name}</div>
                    <div className="podium-score">{p.score} pct</div>
                    <div className="podium-bar">#{place}</div>
                  </div>
                );
              })}
            </div>

            {sortedPlayers.length > 3 && (
              <div className="rest-leaderboard">
                {sortedPlayers.slice(3, 12).map((p, idx) => (
                  <div key={p.id} className="rest-row">
                    <span>#{idx + 4}</span>
                    <span>
                      {p.avatar} {p.name}
                    </span>
                    <strong>{p.score} pct</strong>
                  </div>
                ))}
              </div>
            )}

            <div className="podium-actions">
              <button className="btn btn-primary btn-lg" onClick={startGame}>
                <RotateCcw size={18} /> Joacă din nou (aceeași cameră)
              </button>
              <button className="btn btn-outline btn-lg" onClick={onBack}>
                Înapoi la meniu
              </button>
            </div>
          </main>
        )}
      </div>

      <Footer />
    </div>
  );
};
