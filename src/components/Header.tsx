import { ChartColumn, Menu, Settings2, Volume2, VolumeX } from 'lucide-react';
import type { RefObject } from 'react';
import type { Mode } from '../lib/share';

interface HeaderProps {
  muted: boolean;
  onMenu: () => void;
  onSettings: () => void;
  onStats: () => void;
  onToggleMute: () => void;
  menuRef: RefObject<HTMLButtonElement | null>;
}

export function Header({ muted, onMenu, onSettings, onStats, onToggleMute, menuRef }: HeaderProps) {
  return (
    <header className="dive-toolbar">
      <button ref={menuRef} type="button" onClick={onMenu} className="dive-icon" aria-label="Menu" title="Menu">
        <Menu size={17} aria-hidden="true" />
      </button>
      <nav aria-label="Game menu">
        <button type="button" onClick={onToggleMute} className="dive-icon" aria-label={muted ? 'Turn sound on' : 'Turn sound off'} title={muted ? 'Turn sound on' : 'Turn sound off'}>
          {muted ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
        </button>
        <button type="button" onClick={onSettings} className="dive-icon" aria-label="Settings" title="Settings">
          <Settings2 size={16} aria-hidden="true" />
        </button>
        <button type="button" onClick={onStats} className="dive-icon" aria-label="Statistics" title="Statistics">
          <ChartColumn size={16} aria-hidden="true" />
        </button>
      </nav>
    </header>
  );
}

export function ModeButtons({ mode, onMode }: { mode: Mode; onMode: (mode: Mode) => void }) {
  return (
    <div role="group" aria-label="Game mode" className="dive-modes">
      <button type="button" aria-pressed={mode === 'daily'} onClick={() => onMode('daily')}>Daily</button>
      <button type="button" aria-pressed={mode === 'practice'} onClick={() => onMode('practice')}>Practice</button>
    </div>
  );
}
