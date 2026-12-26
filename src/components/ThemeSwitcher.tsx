import React from 'react';
import { ThemeMode } from '../types';

interface ThemeSwitcherProps {
  value: ThemeMode;
  onChange: (theme: ThemeMode) => void;
  compact?: boolean;
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({ compact = false }) => {
  if (compact) {
    return (
      <div className="elite-theme-badge"><span />Elite</div>
    );
  }

  return (
    <div className="elite-theme-card">
      <div className="elite-theme-colors">
        <span /><span /><span />
      </div>
      <div>
        <p className="font-display text-sm font-bold">Fitnss Elite</p>
        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          Identidade única com laranja, verde e acabamento tecnológico.
        </p>
      </div>
      <strong>Ativo</strong>
    </div>
  );
};
