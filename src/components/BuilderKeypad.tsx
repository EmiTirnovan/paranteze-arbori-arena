import React from 'react';
import { Delete, RotateCcw, Send } from 'lucide-react';

interface BuilderKeypadProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  nodes: string[];
  disabled?: boolean;
}

const SYMBOLS = ['(', ')', ',', '-'];

export const BuilderKeypad: React.FC<BuilderKeypadProps> = ({
  value,
  onChange,
  onSubmit,
  nodes,
  disabled = false,
}) => {
  const append = (tok: string) => {
    if (disabled) return;
    onChange(value + tok);
  };

  const backspace = () => {
    if (disabled || !value) return;
    onChange(value.slice(0, -1));
  };

  const clear = () => {
    if (disabled) return;
    onChange('');
  };

  return (
    <div className="builder-wrap">
      <div className="builder-display">
        <input
          type="text"
          className="builder-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Ex: 5(2(-,4),8)"
          disabled={disabled}
          autoComplete="off"
          spellCheck={false}
        />
      </div>

      <div className="builder-row">
        {nodes.map((n) => (
          <button
            key={n}
            type="button"
            className="key-btn key-node"
            onClick={() => append(n)}
            disabled={disabled}
          >
            {n}
          </button>
        ))}
      </div>

      <div className="builder-row">
        {SYMBOLS.map((sym) => (
          <button
            key={sym}
            type="button"
            className="key-btn key-sym"
            onClick={() => append(sym)}
            disabled={disabled}
          >
            {sym}
          </button>
        ))}
        <button
          type="button"
          className="key-btn key-util"
          onClick={backspace}
          disabled={disabled || !value}
          aria-label="Șterge ultimul caracter"
        >
          <Delete size={18} />
        </button>
        <button
          type="button"
          className="key-btn key-util"
          onClick={clear}
          disabled={disabled || !value}
          aria-label="Golește"
        >
          <RotateCcw size={17} />
        </button>
      </div>

      <button
        type="button"
        className="btn btn-primary btn-lg w-full"
        onClick={onSubmit}
        disabled={disabled || value.trim().length === 0}
      >
        <Send size={18} /> Trimite expresia
      </button>
    </div>
  );
};
