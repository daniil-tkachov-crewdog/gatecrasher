// The live page image. Clicks, scrolling and typing on it are sent to the server browser, so the user can take
// over (captcha, login, a stuck form). Input is sent in order; mouse moves only while a button is held (drag).
import { useRef, type CSSProperties, type KeyboardEvent, type MouseEvent, type WheelEvent } from 'react';
import { api, type BrowserInput } from '../../../lib/api';
import { useLabels } from '../../../lib/ui';

const VIEW_W = 1280;
const VIEW_H = 900;
const MOVE_MS = 60;
const WHEEL_MS = 80;
const BUTTONS = ['left', 'middle', 'right'] as const;

let chain: Promise<unknown> = Promise.resolve();
const send = (e: BrowserInput) => {
  chain = chain.then(() => api.browser.input(e)).catch(() => undefined);
};

const box: CSSProperties = {
  position: 'relative',
  width: '100%',
  aspectRatio: `${VIEW_W} / ${VIEW_H}`,
  borderRadius: 'var(--r-md)',
  background: 'var(--surface-2)',
  overflow: 'hidden',
  outline: 'none',
  cursor: 'default',
};

export function LiveView({ frame, connected }: { frame: string | null; connected: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const L = useLabels('browser');
  const down = useRef(false);
  const lastMove = useRef(0);
  const wheel = useRef({ dx: 0, dy: 0, x: 0, y: 0, timer: 0 });

  const pos = (e: { clientX: number; clientY: number }) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };

  const onMouse = (type: 'mousedown' | 'mouseup' | 'mousemove') => (e: MouseEvent) => {
    if (type === 'mousedown') ref.current?.focus();
    if (type === 'mousemove') {
      if (!down.current || Date.now() - lastMove.current < MOVE_MS) return;
      lastMove.current = Date.now();
    } else {
      if (type === 'mouseup' && !down.current) return;
      down.current = type === 'mousedown';
    }
    e.preventDefault();
    send({ type, ...pos(e), button: BUTTONS[e.button] ?? 'left' });
  };

  const onWheel = (e: WheelEvent) => {
    const w = wheel.current;
    Object.assign(w, pos(e));
    w.dx += e.deltaX;
    w.dy += e.deltaY;
    if (w.timer) return;
    w.timer = window.setTimeout(() => {
      send({ type: 'wheel', x: w.x, y: w.y, dx: w.dx, dy: w.dy });
      Object.assign(w, { dx: 0, dy: 0, timer: 0 });
    }, WHEEL_MS);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'v') return; // handled by onPaste
    if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Dead', 'Unidentified', 'Process'].includes(e.key)) return;
    e.preventDefault();
    const mods = [mod && 'Control', e.altKey && 'Alt', e.shiftKey && e.key.length > 1 && 'Shift'].filter(Boolean);
    send({ type: 'key', key: [...mods, e.key].join('+') });
  };

  return (
    <div
      ref={ref}
      tabIndex={0}
      style={box}
      onMouseDown={onMouse('mousedown')}
      onMouseUp={onMouse('mouseup')}
      onMouseLeave={onMouse('mouseup')}
      onMouseMove={onMouse('mousemove')}
      onContextMenu={(e) => e.preventDefault()}
      onWheel={onWheel}
      onKeyDown={onKeyDown}
      onPaste={(e) => {
        e.preventDefault();
        const text = e.clipboardData.getData('text');
        if (text) send({ type: 'text', text });
      }}
      aria-label="Live browser view: click and type to use the page"
    >
      {frame ? (
        <img src={frame} alt="" draggable={false} style={{ display: 'block', width: '100%', height: '100%', userSelect: 'none' }} />
      ) : (
        <div className="gc-muted" style={{ height: '100%', display: 'grid', placeItems: 'center' }}>
          {connected ? L.opening : L.connecting}
        </div>
      )}
    </div>
  );
}
