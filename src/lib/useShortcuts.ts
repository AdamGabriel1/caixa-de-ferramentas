import { useEffect, useEffectEvent } from 'react';

/** Atalhos Alt+Shift+tecla, por posição física (`event.code`), porque no macOS o Alt muda o caractere digitado. */
export function useShortcuts(actions: Record<string, () => void>) {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    // Ctrl fora: no Windows, AltGr chega como Ctrl+Alt e digita caracteres.
    if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey || event.repeat) return;
    if (document.querySelector('dialog[open]')) return;
    const action = actions[event.code];
    if (!action) return;
    event.preventDefault();
    action();
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
}
