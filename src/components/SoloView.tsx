import React, { useEffect, useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import { ArrowLeft, CheckCircle2, Flame, RotateCcw, SkipForward, Trophy, XCircle } from 'lucide-react';
import { getQuestionSet } from '../lib/questions';
import { exprEquals } from '../lib/tree';
import { sfx } from '../lib/sound';
import { TreeSvg } from './TreeSvg';
import { BuilderKeypad } from './BuilderKeypad';
import { Footer } from './Footer';

interface SoloViewProps {
  onBack: () => void;
}

const SOLO_KEY = 'pa_solo_state';
const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

interface SavedSolo {
  idx: number;
  score: number;
  streak: number;
  correctCount: number;
  answered: boolean;
  isCorrect: boolean;
  chosenOpt: number | null;
  builderExpr: string;
  done: boolean;
}

function loadSolo(): SavedSolo | null {
  try {
    const raw = sessionStorage.getItem(SOLO_KEY);
    return raw ? (JSON.parse(raw) as SavedSolo) : null;
  } catch {
    return null;
  }
}

export const SoloView: React.FC<SoloViewProps> = ({ onBack }) => {
  const [questions] = useState(() => getQuestionSet(12));
  const saved = useMemo(() => loadSolo(), []);

  const [idx, setIdx] = useState(saved?.idx ?? 0);
  const [score, setScore] = useState(saved?.score ?? 0);
  const [streak, setStreak] = useState(saved?.streak ?? 0);
  const [correctCount, setCorrectCount] = useState(saved?.correctCount ?? 0);
  const [answered, setAnswered] = useState(saved?.answered ?? false);
  const [isCorrect, setIsCorrect] = useState(saved?.isCorrect ?? false);
  const [chosenOpt, setChosenOpt] = useState<number | null>(saved?.chosenOpt ?? null);
  const [builderExpr, setBuilderExpr] = useState(saved?.builderExpr ?? '');
  const [done, setDone] = useState(saved?.done ?? false);

  useEffect(() => {
    try {
      const payload: SavedSolo = {
        idx,
        score,
        streak,
        correctCount,
        answered,
        isCorrect,
        chosenOpt,
        builderExpr,
        done,
      };
      sessionStorage.setItem(SOLO_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }, [idx, score, streak, correctCount, answered, isCorrect, chosenOpt, builderExpr, done]);

  const q = questions[idx];

  const handlePick = (optIdx: number) => {
    if (answered) return;
    const ok = optIdx === q.correctIndex;
    setChosenOpt(optIdx);
    finishAnswer(ok);
  };

  const handleBuilderSubmit = () => {
    if (answered || !builderExpr.trim()) return;
    const ok = exprEquals(builderExpr, q.correctExpr || '');
    finishAnswer(ok);
  };

  const finishAnswer = (ok: boolean) => {
    setAnswered(true);
    setIsCorrect(ok);
    if (ok) {
      sfx.correct();
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      setCorrectCount((c) => c + 1);
      setScore((s) => s + 100 + Math.min(nextStreak - 1, 4) * 25);
    } else {
      sfx.wrong();
      setStreak(0);
    }
  };

  const next = () => {
    if (idx + 1 >= questions.length) {
      setDone(true);
      sfx.podium();
      confetti({ particleCount: 70, spread: 70, origin: { y: 0.65 } });
      return;
    }
    setIdx((i) => i + 1);
    setAnswered(false);
    setIsCorrect(false);
    setChosenOpt(null);
    setBuilderExpr('');
  };

  const restart = () => {
    sessionStorage.removeItem(SOLO_KEY);
    setIdx(0);
    setScore(0);
    setStreak(0);
    setCorrectCount(0);
    setAnswered(false);
    setIsCorrect(false);
    setChosenOpt(null);
    setBuilderExpr('');
    setDone(false);
  };

  if (done) {
    return (
      <div className="mobile-shell">
        <div className="player-wait-card">
          <div className="wait-avatar">🏆</div>
          <h2>Antrenament complet!</h2>
          <p className="podium-my-rank">
            Ai răspuns corect la <strong>{correctCount} / {questions.length}</strong> întrebări ·{' '}
            <strong>{score} pct</strong>
          </p>
          <div className="solo-done-actions">
            <button className="btn btn-primary btn-lg" onClick={restart}>
              <RotateCcw size={17} /> Mai încearcă o dată
            </button>
            <button className="btn btn-outline" onClick={onBack}>
              Înapoi la meniu
            </button>
          </div>
        </div>
        <Footer compact />
      </div>
    );
  }

  return (
    <div className="mobile-shell solo-shell">
      <header className="mobile-topbar">
        <button className="btn btn-ghost btn-sm" onClick={onBack}>
          <ArrowLeft size={16} /> Meniu
        </button>
        <div className="mobile-stats">
          {streak >= 2 && (
            <span className="streak-pill-sm">
              <Flame size={14} /> {streak}
            </span>
          )}
          <span className="score-pill">
            <Trophy size={14} /> {score}
          </span>
        </div>
      </header>

      <div className="mobile-content">
        <main className="player-question">
          <div className="pq-header">
            <span className="round-pill">
              {idx + 1} / {questions.length}
            </span>
            <span className="kind-pill">{q.badge}</span>
          </div>

          <p className="pq-prompt">{q.prompt}</p>

          {q.prevExpr && (
            <div className="prev-expr-banner compact">
              Anterior: <code>{q.prevExpr}</code>
            </div>
          )}

          {q.displayExpr && (
            <div className="expr-hero-box compact">
              <code>{q.displayExpr}</code>
            </div>
          )}

          {q.treeExpr && (
            <TreeSvg expr={q.treeExpr} highlightNodes={q.highlightNodes} compact />
          )}
          {!q.treeExpr && answered && q.revealTreeExpr && (
            <TreeSvg expr={q.revealTreeExpr} compact />
          )}

          {q.kind === 'builder' ? (
            <BuilderKeypad
              value={builderExpr}
              onChange={setBuilderExpr}
              onSubmit={handleBuilderSubmit}
              nodes={q.keypadNodes || []}
              disabled={answered}
            />
          ) : (
            <div className="options-stack-mobile">
              {q.options?.map((opt, optIdx) => {
                let cls = 'opt-btn-mobile';
                if (answered) {
                  if (optIdx === q.correctIndex) cls += ' opt-correct';
                  else if (optIdx === chosenOpt) cls += ' opt-wrong';
                  else cls += ' opt-dim';
                }
                return (
                  <button
                    key={optIdx}
                    className={cls}
                    onClick={() => handlePick(optIdx)}
                    disabled={answered}
                  >
                    <span className={`opt-letter opt-l-${optIdx}`}>{OPTION_LETTERS[optIdx]}</span>
                    <span className="opt-text mono-auto">{opt}</span>
                  </button>
                );
              })}
            </div>
          )}

          {answered && (
            <div className="solo-feedback-wrap">
              <div className={`solo-banner ${isCorrect ? 'fb-ok' : 'fb-bad'}`}>
                {isCorrect ? <CheckCircle2 size={20} /> : <XCircle size={20} />}
                <span>
                  {isCorrect
                    ? 'Corect!'
                    : `Corect era: ${
                        q.kind === 'builder' ? q.correctExpr : q.options?.[q.correctIndex ?? 0]
                      }`}
                </span>
              </div>
              <div className="explanation-bar">{q.explanation}</div>
              <button className="btn btn-primary btn-lg w-full" onClick={next}>
                {idx + 1 >= questions.length ? 'Vezi scorul final 🏆' : 'Următoarea întrebare'}
                <SkipForward size={18} />
              </button>
            </div>
          )}
        </main>
      </div>

      <Footer compact />
    </div>
  );
};
