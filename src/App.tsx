import React, { useEffect, useState } from 'react';
import { MonitorPlay, Smartphone, Sparkles } from 'lucide-react';
import { HostView } from './components/HostView';
import { PlayerView } from './components/PlayerView';
import { SoloView } from './components/SoloView';
import { TreeSvg } from './components/TreeSvg';

type Mode = 'home' | 'host' | 'player' | 'solo';

export const App: React.FC = () => {
  const [mode, setMode] = useState<Mode>('home');
  const [urlRoom, setUrlRoom] = useState('');

  // Auto-open Player Join when scanning a QR code with ?room=XXXXX
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const room = params.get('room');
    if (room && room.trim().length > 0) {
      setUrlRoom(room.trim().toUpperCase());
      setMode('player');
    }
  }, []);

  const goHome = () => {
    // Clean ?room= param when navigating back home
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    setUrlRoom('');
    setMode('home');
  };

  if (mode === 'host') return <HostView onBack={goHome} />;
  if (mode === 'player') return <PlayerView initialRoomCode={urlRoom} onBack={goHome} />;
  if (mode === 'solo') return <SoloView onBack={goHome} />;

  return (
    <div className="home-shell">
      <div className="home-container">
        <div className="home-hero">
          <div className="home-hero-text">
            <span className="kicker-light">INFORMATICĂ · CLASA A XI-A</span>
            <h1>
              Paranteze & Arbori
              <span className="title-accent">Arena Live</span>
            </h1>
            <p className="home-subtitle">
              Joc interactiv de clasă pentru reprezentarea parantezată a arborilor binari.
              Profesorul proiectează codul QR, elevii intră direct de pe telefon — fără cont, fără instalare.
            </p>
            <div className="home-notation-chip">
              Convenție: <code>1(2(4,-),3(-,6))</code> · <span><code>-</code> = fiu lipsă</span>
            </div>
          </div>

          <div className="home-hero-visual">
            <TreeSvg expr="1(2(4,-),3(-,6))" highlightNodes={['4', '6']} dark compact />
            <div className="hero-code-pill">1(2(4,-),3(-,6))</div>
          </div>
        </div>

        <div className="mode-grid">
          <button className="mode-card mode-host" onClick={() => setMode('host')}>
            <div className="mode-icon icon-teal">
              <MonitorPlay size={26} />
            </div>
            <h3>Creează cameră (Profesor)</h3>
            <p>
              Proiectează codul QR pe tablă, controlează rundele live și afișează clasamentul clasei în timp real.
            </p>
            <span className="mode-cta">Pornește modul Host →</span>
          </button>

          <button className="mode-card mode-player" onClick={() => setMode('player')}>
            <div className="mode-icon icon-amber">
              <Smartphone size={26} />
            </div>
            <h3>Intră cu cod (Elev)</h3>
            <p>
              Introdu codul de 5 caractere de pe ecranul clasei, alege un avatar și concurează cu colegii tăi.
            </p>
            <span className="mode-cta">Intră în cameră →</span>
          </button>

          <button className="mode-card mode-solo" onClick={() => setMode('solo')}>
            <div className="mode-icon icon-slate">
              <Sparkles size={26} />
            </div>
            <h3>Antrenament Solo</h3>
            <p>
              Exersează toate cele 12 runde progresive în ritmul tău — inclusiv rundele Boss în care scrii singur expresia.
            </p>
            <span className="mode-cta">Începe antrenamentul →</span>
          </button>
        </div>

        <footer className="home-footer">
          <span>Construit pentru ora de Informatică · Clasa a XI-a</span>
          <span>Funcționează 100% în browser (GitHub Pages)</span>
        </footer>
      </div>
    </div>
  );
};

export default App;
