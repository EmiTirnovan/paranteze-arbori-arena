import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, Flame, Trophy, Wifi, WifiOff, XCircle } from 'lucide-react';
import { ALL_QUESTIONS, type Question } from '../lib/questions';
import {
  connectBroker,
  getOrCreatePlayerId,
  topicState,
  topicToHost,
  type PlayerToHostMsg,
  type RoomState,
} from '../lib/multiplayer';
import { sfx } from '../lib/sound';
import { TreeSvg } from './TreeSvg';
import { BuilderKeypad } from './BuilderKeypad';
import { Footer } from './Footer';

interface PlayerViewProps {
  initialRoomCode?: string;
  onBack: () => void;
}

const PLAYER_SESSION_KEY = 'pa_player_session';
const AVATARS = ['🦊', '⚡', '🧠', '🚀', '🦉', '🐉', '🎯', '🌲', '💻', '👾'];
const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

interface SavedPlayerSession {
  roomCode: string;
  name: string;
  avatar: string;
  submittedForQ: number;
  selectedOpt: number | null;
  builderExpr: string;
}

function loadSavedPlayer(initialRoomCode: string): SavedPlayerSession | null {
  try {
    const raw = sessionStorage.getItem(PLAYER_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedPlayerSession;
    if (!parsed?.roomCode || !parsed?.name) return null;
    // If user scanned a *different* room QR code, let them join the new room instead
    if (initialRoomCode && initialRoomCode.toUpperCase() !== parsed.roomCode.toUpperCase()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export const PlayerView: React.FC<PlayerViewProps> = ({ initialRoomCode = '', onBack }) => {
  const saved = useMemo(() => loadSavedPlayer(initialRoomCode), [initialRoomCode]);
  const [playerId] = useState(() => getOrCreatePlayerId());
  const [roomInput, setRoomInput] = useState(
    (initialRoomCode || saved?.roomCode || '').toUpperCase()
  );
  const [nameInput, setNameInput] = useState(
    () => saved?.name || sessionStorage.getItem('paranteze_name') || ''
  );
  const [avatar, setAvatar] = useState(
    () => saved?.avatar || sessionStorage.getItem('paranteze_avatar') || AVATARS[0]
  );
  // Auto-resume active room immediately on refresh!
  const [joinedRoom, setJoinedRoom] = useState<string | null>(() => saved?.roomCode || null);

  const [connStatus, setConnStatus] = useState<'connecting' | 'connected' | 'reconnecting' | 'error'>('connecting');
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(() => saved?.selectedOpt ?? null);
  const [builderExpr, setBuilderExpr] = useState(() => saved?.builderExpr || '');
  const [submittedForQ, setSubmittedForQ] = useState<number>(() => saved?.submittedForQ ?? -1);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const clientRef = useRef<ReturnType<typeof connectBroker> | null>(null);
  const lastSoundPhaseRef = useRef<string>('');

  // Persist player session on every relevant change so refresh never logs them out
  useEffect(() => {
    if (!joinedRoom) return;
    try {
      const payload: SavedPlayerSession = {
        roomCode: joinedRoom,
        name: nameInput.trim() || 'Elev',
        avatar,
        submittedForQ,
        selectedOpt,
        builderExpr,
      };
      sessionStorage.setItem(PLAYER_SESSION_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }, [joinedRoom, nameInput, avatar, submittedForQ, selectedOpt, builderExpr]);

  const sendToHost = (msg: PlayerToHostMsg) => {
    const client = clientRef.current?.getClient();
    if (client && client.connected && joinedRoom) {
      client.publish(topicToHost(joinedRoom), JSON.stringify(msg), { qos: 0 });
    }
  };

  // Connect once student joins (or auto-resumes after refresh)
  useEffect(() => {
    if (!joinedRoom) return;

    const conn = connectBroker(
      (client) => {
        client.subscribe(topicState(joinedRoom), { qos: 0 });
        const joinMsg: PlayerToHostMsg = {
          type: 'join',
          playerId,
          name: nameInput.trim() || 'Elev',
          avatar,
        };
        client.publish(topicToHost(joinedRoom), JSON.stringify(joinMsg), { qos: 0 });
        client.publish(
          topicToHost(joinedRoom),
          JSON.stringify({ type: 'request-state', playerId } as PlayerToHostMsg),
          { qos: 0 }
        );

        client.on('message', (_topic, payload) => {
          try {
            const next = JSON.parse(payload.toString()) as RoomState;
            setRoomState(next);
          } catch {
            // ignore
          }
        });
      },
      (status) => setConnStatus(status)
    );
    clientRef.current = conn;

    // Periodic re-sync request in case mobile wakes up or host refreshes
    const retry = setInterval(() => {
      const c = conn.getClient();
      if (c && c.connected) {
        c.publish(
          topicToHost(joinedRoom),
          JSON.stringify({ type: 'request-state', playerId } as PlayerToHostMsg),
          { qos: 0 }
        );
      }
    }, 3500);

    return () => {
      clearInterval(retry);
      conn.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joinedRoom]);

  // Reset local selection when moving to a new question
  useEffect(() => {
    if (!roomState) return;
    if (roomState.phase === 'question' && submittedForQ !== roomState.questionIndex) {
      setSelectedOpt(null);
      setBuilderExpr('');
    }
  }, [roomState?.phase, roomState?.questionIndex, submittedForQ]);

  useEffect(() => {
    if (roomState?.phase !== 'question') return;
    const t = setInterval(() => setNowMs(Date.now()), 250);
    return () => clearInterval(t);
  }, [roomState?.phase]);

  const me = useMemo(
    () => roomState?.players.find((p) => p.id === playerId) || null,
    [roomState, playerId]
  );

  // If host restarted or refreshed while we're connected, re-register quietly if not in players list
  useEffect(() => {
    if (roomState && joinedRoom && !me && !roomState.kickedIds.includes(playerId)) {
      sendToHost({
        type: 'join',
        playerId,
        name: nameInput.trim() || 'Elev',
        avatar,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomState, me, joinedRoom]);

  useEffect(() => {
    if (!roomState || !me) return;
    const key = `${roomState.phase}_${roomState.questionIndex}`;
    if (roomState.phase === 'reveal' && lastSoundPhaseRef.current !== key) {
      lastSoundPhaseRef.current = key;
      if (me.lastCorrect) sfx.correct();
      else sfx.wrong();
    }
  }, [roomState, me]);

  const myRank = useMemo(() => {
    if (!roomState) return null;
    const sorted = [...roomState.players].sort((a, b) => b.score - a.score);
    const idx = sorted.findIndex((p) => p.id === playerId);
    return idx >= 0 ? idx + 1 : null;
  }, [roomState, playerId]);

  const currentQuestion: Question | undefined = useMemo(() => {
    if (!roomState) return undefined;
    return ALL_QUESTIONS.find((q) => q.id === roomState.questionIds[roomState.questionIndex]);
  }, [roomState]);

  const isKicked = roomState?.kickedIds.includes(playerId);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanRoom = roomInput.trim().toUpperCase();
    const cleanName = nameInput.trim();
    if (!cleanRoom || !cleanName) return;
    sessionStorage.setItem('paranteze_name', cleanName);
    sessionStorage.setItem('paranteze_avatar', avatar);
    // Keep ?room= in URL so even reloading or reopening keeps the room code
    window.history.replaceState({}, '', `${window.location.pathname}?room=${cleanRoom}`);
    setJoinedRoom(cleanRoom);
  };

  const leaveRoom = () => {
    sessionStorage.removeItem(PLAYER_SESSION_KEY);
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    setJoinedRoom(null);
    setRoomState(null);
    setSubmittedForQ(-1);
    setSelectedOpt(null);
    setBuilderExpr('');
  };

  const submitOption = (idx: number) => {
    if (!roomState || roomState.phase !== 'question') return;
    if (submittedForQ === roomState.questionIndex) return;
    setSelectedOpt(idx);
    setSubmittedForQ(roomState.questionIndex);
    sendToHost({
      type: 'answer',
      playerId,
      questionIndex: roomState.questionIndex,
      optionIndex: idx,
      sentAt: Date.now(),
    });
  };

  const submitBuilder = () => {
    if (!roomState || roomState.phase !== 'question') return;
    if (submittedForQ === roomState.questionIndex) return;
    if (!builderExpr.trim()) return;
    setSubmittedForQ(roomState.questionIndex);
    sendToHost({
      type: 'answer',
      playerId,
      questionIndex: roomState.questionIndex,
      exprText: builderExpr,
      sentAt: Date.now(),
    });
  };

  // STEP 1: Join Form
  if (!joinedRoom) {
    return (
      <div className="mobile-shell">
        <div className="join-card">
          <button className="btn btn-ghost btn-sm self-start" onClick={onBack}>
            <ArrowLeft size={16} /> Înapoi
          </button>

          <span className="kicker">PARANTEZE & ARBORI · ELEV</span>
          <h1>Intră în cameră</h1>

          <form onSubmit={handleJoinSubmit} className="join-form">
            <div className="field">
              <label htmlFor="room-code">Codul camerei</label>
              <input
                id="room-code"
                type="text"
                className="input input-code"
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                placeholder="EX: AB7K2"
                maxLength={8}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="nickname">Numele / Nickname-ul tău</label>
              <input
                id="nickname"
                type="text"
                className="input"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Ex: Alex, Mara, Radu..."
                maxLength={18}
                required
              />
            </div>

            <div className="field">
              <label>Alege un avatar</label>
              <div className="avatar-picker">
                {AVATARS.map((av) => (
                  <button
                    key={av}
                    type="button"
                    className={`avatar-opt ${avatar === av ? 'avatar-active' : ''}`}
                    onClick={() => setAvatar(av)}
                  >
                    {av}
                  </button>
                ))}
              </div>
            </div>

            <button type="submit" className="btn btn-primary btn-lg w-full">
              Intră în joc 🚀
            </button>
          </form>
        </div>
        <Footer compact />
      </div>
    );
  }

  if (isKicked) {
    return (
      <div className="mobile-shell">
        <div className="join-card text-center">
          <h2>Ai fost eliminat din cameră</h2>
          <p className="muted">Profesorul te-a scos din lobby. Poți intra din nou cu alt nume.</p>
          <button className="btn btn-primary" onClick={leaveRoom}>
            Înapoi
          </button>
        </div>
        <Footer compact />
      </div>
    );
  }

  const remainingSec = roomState
    ? Math.max(0, Math.ceil((roomState.questionEndsAt - nowMs) / 1000))
    : 0;
  const alreadyAnswered =
    roomState != null &&
    (submittedForQ === roomState.questionIndex || me?.answeredQuestionIdx === roomState.questionIndex);

  return (
    <div className="mobile-shell">
      <header className="mobile-topbar">
        <div className="mobile-me">
          <span>{avatar}</span>
          <strong>{nameInput}</strong>
        </div>
        <div className="mobile-stats">
          <span className="score-pill">{me?.score ?? 0} pct</span>
          <span className={`conn-dot conn-${connStatus}`} title={connStatus}>
            {connStatus === 'connected' ? <Wifi size={14} /> : <WifiOff size={14} />}
          </span>
        </div>
      </header>

      <div className="mobile-content">
        {(!roomState || roomState.phase === 'lobby') && (
          <div className="player-wait-card">
            <div className="wait-avatar">{avatar}</div>
            <h2>{roomState ? 'Ești în cameră!' : 'Căutăm camera...'}</h2>
            <p className="muted">
              {roomState
                ? `Camera ${joinedRoom} · ${roomState.players.length} elevi conectați. Uită-te la ecranul clasei — jocul începe imediat!`
                : `Conectare la camera ${joinedRoom}. Verifică să fie exact codul afișat de profesor.`}
            </p>
            <button className="btn btn-ghost btn-sm" onClick={leaveRoom}>
              Schimbă camera
            </button>
          </div>
        )}

        {roomState && roomState.phase === 'question' && currentQuestion && (
          <main className="player-question">
            <div className="pq-header">
              <span className="round-pill">
                Runda {roomState.questionIndex + 1}/{roomState.questionIds.length}
              </span>
              <span className={`timer-pill ${remainingSec <= 5 ? 'timer-urgent' : ''}`}>
                {remainingSec}s
              </span>
            </div>

            <p className="pq-prompt">{currentQuestion.prompt}</p>

            {currentQuestion.prevExpr && (
              <div className="prev-expr-banner compact">
                Anterior: <code>{currentQuestion.prevExpr}</code>
              </div>
            )}

            {currentQuestion.displayExpr && (
              <div className="expr-hero-box compact">
                <code>{currentQuestion.displayExpr}</code>
              </div>
            )}

            {currentQuestion.treeExpr && (
              <TreeSvg
                expr={currentQuestion.treeExpr}
                highlightNodes={currentQuestion.highlightNodes}
                compact
              />
            )}

            {alreadyAnswered ? (
              <div className="locked-box">
                <CheckCircle2 size={32} className="text-teal" />
                <h3>Răspuns trimis!</h3>
                <p className="muted">Așteptăm restul colegilor sau expirarea timpului...</p>
              </div>
            ) : currentQuestion.kind === 'builder' ? (
              <BuilderKeypad
                value={builderExpr}
                onChange={setBuilderExpr}
                onSubmit={submitBuilder}
                nodes={currentQuestion.keypadNodes || []}
              />
            ) : (
              <div className="options-stack-mobile">
                {currentQuestion.options?.map((opt, idx) => (
                  <button
                    key={idx}
                    className={`opt-btn-mobile ${selectedOpt === idx ? 'opt-selected' : ''}`}
                    onClick={() => submitOption(idx)}
                  >
                    <span className={`opt-letter opt-l-${idx}`}>{OPTION_LETTERS[idx]}</span>
                    <span className="opt-text mono-auto">{opt}</span>
                  </button>
                ))}
              </div>
            )}
          </main>
        )}

        {roomState && roomState.phase === 'reveal' && currentQuestion && (
          <main className="player-reveal">
            <div className={`feedback-card ${me?.lastCorrect ? 'fb-ok' : 'fb-bad'}`}>
              {me?.lastCorrect ? (
                <>
                  <CheckCircle2 size={44} />
                  <h2>Corect! +{me.lastPoints} pct</h2>
                  {me.streak >= 2 && (
                    <span className="streak-pill">
                      <Flame size={15} /> Serie de {me.streak}!
                    </span>
                  )}
                </>
              ) : (
                <>
                  <XCircle size={44} />
                  <h2>Nu a fost asta!</h2>
                  <p>
                    Răspuns corect:{' '}
                    <strong>
                      {currentQuestion.kind === 'builder'
                        ? currentQuestion.correctExpr
                        : currentQuestion.options?.[currentQuestion.correctIndex ?? 0]}
                    </strong>
                  </p>
                </>
              )}
            </div>

            <div className="explanation-bar">{currentQuestion.explanation}</div>

            {myRank && (
              <div className="rank-strip">
                <Trophy size={18} />
                <span>
                  Locul <strong>#{myRank}</strong> din {roomState.players.length} · Total:{' '}
                  <strong>{me?.score ?? 0} pct</strong>
                </span>
              </div>
            )}
          </main>
        )}

        {roomState && roomState.phase === 'podium' && (
          <main className="player-wait-card">
            <div className="wait-avatar">
              {myRank === 1 ? '🏆' : myRank === 2 ? '🥈' : myRank === 3 ? '🥉' : avatar}
            </div>
            <h2>Joc încheiat!</h2>
            {myRank && (
              <p className="podium-my-rank">
                Ai terminat pe <strong>locul #{myRank}</strong> cu{' '}
                <strong>{me?.score ?? 0} puncte</strong>!
              </p>
            )}
            <p className="muted">Uită-te la ecranul clasei pentru podiumul final.</p>
            <button className="btn btn-outline" onClick={onBack}>
              Înapoi la meniu
            </button>
          </main>
        )}
      </div>

      <Footer compact />
    </div>
  );
};
