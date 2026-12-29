/** Speech to text from the browser itself. COMPASS never records or keeps the sound. */
type Heard = { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>; resultIndex: number };
type Listener = { continuous: boolean; interimResults: boolean; lang: string; start(): void; stop(): void; abort(): void; onresult: ((e: Heard) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null };
const Maker = (globalThis as unknown as Record<string, new () => Listener>).SpeechRecognition ?? (globalThis as unknown as Record<string, new () => Listener>).webkitSpeechRecognition;
export const canListen = !!Maker;
const WHY: Record<string, string> = { 'not-allowed': 'The microphone is blocked. Allow it in the address bar, or type instead.', 'service-not-allowed': 'This browser does not allow speech here. Type instead.', 'audio-capture': 'No microphone was found.', network: 'The browser could not reach its speech service.' };
/** Returns a function that stops it. `onText` gets the words so far and whether the sentence is finished. */
export function listen(onText: (text: string, done: boolean) => void, onStop: (why?: string) => void): () => void {
  const l = new Maker(); let on = true, why: string | undefined; l.continuous = true; l.interimResults = true; l.lang = navigator.language || 'en-US';
  l.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) onText(e.results[i][0].transcript.trim(), e.results[i].isFinal); };
  l.onerror = (e) => { if (e.error === 'no-speech' || e.error === 'aborted') return; why = WHY[e.error] ?? 'Listening stopped.'; on = false; };
  l.onend = () => { if (on) { try { l.start(); return; } catch { /* already started */ } } onStop(why); };
  try { l.start(); } catch { onStop('Listening could not start. Type instead.'); } return () => { on = false; l.stop(); };
}
