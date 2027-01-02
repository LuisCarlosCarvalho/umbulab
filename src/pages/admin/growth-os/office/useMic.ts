import { useEffect, useRef, useState } from 'react';
import { showToast } from '../../../../components/ui/Toast';

interface Recognition { lang: string; interimResults: boolean; continuous: boolean; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: (e: { error: string }) => void; start: () => void; stop: () => void }
/** Ditado pelo microfone do navegador. */
export function useMic(onText: (t: string) => void) {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  const rec = useRef<Recognition | null>(null);
  const cb = useRef(onText);
  cb.current = onText;
  const [on, setOn] = useState(false);
  useEffect(() => () => rec.current?.stop(), []);
  const toggle = () => {
    if (on) { rec.current?.stop(); return; }
    if (!Ctor) return;
    const r = new Ctor();
    Object.assign(r, { lang: 'pt-BR', interimResults: false, continuous: false });
    r.onresult = (e) => cb.current(Array.from(e.results).map((x) => x[0].transcript).join(' '));
    r.onend = () => setOn(false);
    r.onerror = (e) => { setOn(false); if (e.error === 'not-allowed') showToast('Permita o microfone no navegador para falar com o Diretor.', 'error'); };
    rec.current = r;
    r.start();
    setOn(true);
  };
  return { available: Boolean(Ctor), on, toggle };
}
