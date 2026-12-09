import React from 'react';

interface FooterProps {
  compact?: boolean;
}

export const Footer: React.FC<FooterProps> = ({ compact = false }) => {
  return (
    <footer className={`app-footer ${compact ? 'app-footer-compact' : ''}`}>
      <span>© {new Date().getFullYear()} Emilian Tîrnovan</span>
      <span className="footer-sep">·</span>
      <span>Paranteze & Arbori — Informatică, clasa a XI-a</span>
    </footer>
  );
};
