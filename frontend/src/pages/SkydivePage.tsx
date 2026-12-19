import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Camera,
  Check,
  Mic,
  MicOff,
  MonitorUp,
  ShieldCheck,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { authHeaders, apiFetch, synthesizeSpeech } from '../lib/api';
import { useSpeech } from '../hooks/useSpeech';

type PermissionKey = 'microphone' | 'camera' | 'screen';
type PermissionState = Record<PermissionKey, boolean>;

const INITIAL_PERMISSIONS: PermissionState = {
  microphone: false,
  camera: false,
  screen: false,
};

function PermissionCard({
  icon: Icon,
  label,
  detail,
  enabled,
  onEnable,
}: {
  icon: typeof Mic;
  label: string;
  detail: string;
  enabled: boolean;
  onEnable: () => void;
}) {
  return (
    <div
      className="flex items-center gap-3 rounded-xl p-3"
      style={{ background: 'var(--color-bg-secondary)', border: '1px solid var(--color-border)' }}
    >
      <div
        className="grid h-9 w-9 shrink-0 place-items-center rounded-lg"
        style={{ background: enabled ? 'var(--color-accent-subtle)' : 'var(--color-bg-tertiary)', color: enabled ? 'var(--color-accent)' : 'var(--color-text-tertiary)' }}
      >
        <Icon size={17} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">{label}</div>
        <div className="truncate text-xs" style={{ color: 'var(--color-text-secondary)' }}>{detail}</div>
      </div>
      {enabled ? (
        <span className="flex items-center gap-1 text-xs" style={{ color: 'var(--color-success)' }}>
          <Check size={14} /> On
        </span>
      ) : (
        <button
          onClick={onEnable}
          className="rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer"
          style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}
        >
          Enable
        </button>
      )}
    </div>
  );
}

export function SkydivePage() {
  const speech = useSpeech();
  const [permissions, setPermissions] = useState<PermissionState>(INITIAL_PERMISSIONS);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(true);
  const [status, setStatus] = useState('Ready for a voice command');
  const [transcript, setTranscript] = useState('');
  const [response, setResponse] = useState('');
  const [error, setError] = useState('');
  const [log, setLog] = useState<string[]>([]);
  const micStream = useRef<MediaStream | null>(null);
  const cameraStream = useRef<MediaStream | null>(null);
  const screenStream = useRef<MediaStream | null>(null);
  const responseAudio = useRef<HTMLAudioElement | null>(null);
  const requestAbort = useRef<AbortController | null>(null);

  const addLog = useCallback((line: string) => {
    setLog((items) => [line, ...items].slice(0, 12));
  }, []);

  const enableMicrophone = useCallback(async () => {
    try {
      micStream.current?.getTracks().forEach((track) => track.stop());
      micStream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      setPermissions((p) => ({ ...p, microphone: true }));
      addLog('Microphone permission granted');
    } catch {
      setError('Microphone permission was denied. Enable it in Windows privacy settings and try again.');
    }
  }, [addLog]);

  const enableCamera = useCallback(async () => {
    try {
      cameraStream.current?.getTracks().forEach((track) => track.stop());
      cameraStream.current = await navigator.mediaDevices.getUserMedia({ video: true });
      setPermissions((p) => ({ ...p, camera: true }));
      addLog('Camera permission granted');
    } catch {
      setError('Camera permission was denied. Nothing is recorded until you enable it.');
    }
  }, [addLog]);

  const enableScreen = useCallback(async () => {
    try {
      screenStream.current?.getTracks().forEach((track) => track.stop());
      screenStream.current = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      screenStream.current.getVideoTracks()[0]?.addEventListener('ended', () => {
        setPermissions((p) => ({ ...p, screen: false }));
      });
      setPermissions((p) => ({ ...p, screen: true }));
      addLog('Screen-sharing permission granted');
    } catch {
      setError('Screen sharing was cancelled. The assistant cannot see your screen.');
    }
  }, [addLog]);

  const speak = useCallback(async (text: string) => {
    if (!speaking || !text.trim()) return;
    try {
      const blob = await synthesizeSpeech(text.slice(0, 1500));
      const url = URL.createObjectURL(blob);
      responseAudio.current?.pause();
      const audio = new Audio(url);
      responseAudio.current = audio;
      audio.onended = () => URL.revokeObjectURL(url);
      await audio.play();
    } catch {
      const utterance = new SpeechSynthesisUtterance(text);
      window.speechSynthesis.speak(utterance);
    }
  }, [speaking]);

  const runCommand = useCallback(async (text: string) => {
    const command = text.trim();
    if (!command) return;
    setTranscript(command);
    setResponse('');
    setError('');
    setStatus('Ultron is working');
    addLog(`You: ${command}`);
    const controller = new AbortController();
    requestAbort.current = controller;
    try {
      const res = await apiFetch('/v1/ultron/reply/stream', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        signal: controller.signal,
        body: JSON.stringify({
          conversation_id: 'skydive-desktop',
          skydive: true,
          events: true,
          messages: [{ role: 'user', content: command }],
        }),
      });
      if (!res.ok || !res.body) throw new Error(`Assistant unavailable (${res.status})`);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let full = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        for (const line of decoder.decode(value, { stream: true }).split('\n')) {
          if (line.startsWith('\x1e')) continue;
          full += line;
          setResponse(full.trim());
        }
      }
      setStatus('Ready for a voice command');
      if (full.trim()) {
        addLog(`Ultron: ${full.trim()}`);
        await speak(full.trim());
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        const message = err instanceof Error ? err.message : 'Assistant request failed';
        setError(message);
        setStatus('Stopped');
      }
    } finally {
      requestAbort.current = null;
    }
  }, [addLog, speak]);

  const stopAll = useCallback(() => {
    requestAbort.current?.abort();
    responseAudio.current?.pause();
    window.speechSynthesis.cancel();
    if (speech.isRecording) void speech.stopRecording().catch(() => undefined);
    setListening(false);
    setStatus('Stopped by user');
    addLog('Emergency stop');
  }, [addLog, speech]);

  const toggleListening = useCallback(async () => {
    setError('');
    if (listening || speech.isRecording) {
      try {
        const text = await speech.stopRecording();
        setListening(false);
        await runCommand(text);
      } catch {
        setListening(false);
      }
      return;
    }
    if (!permissions.microphone) {
      await enableMicrophone();
      return;
    }
    await speech.startRecording();
    setListening(true);
    setStatus('Listening… press the button when finished');
  }, [enableMicrophone, listening, permissions.microphone, runCommand, speech]);

  useEffect(() => {
    const stop = (event: KeyboardEvent) => {
      if (event.key === 'Escape') stopAll();
    };
    window.addEventListener('keydown', stop);
    return () => {
      window.removeEventListener('keydown', stop);
      micStream.current?.getTracks().forEach((track) => track.stop());
      cameraStream.current?.getTracks().forEach((track) => track.stop());
      screenStream.current?.getTracks().forEach((track) => track.stop());
    };
  }, [stopAll]);

  return (
    <div className="flex h-full flex-col overflow-y-auto p-6 md:p-10">
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs uppercase tracking-[0.25em]" style={{ color: 'var(--color-accent)' }}>
              <Activity size={14} /> Skydive Control
            </div>
            <h1 className="text-3xl font-semibold tracking-tight">Voice-controlled computer</h1>
            <p className="mt-2 max-w-2xl text-sm" style={{ color: 'var(--color-text-secondary)' }}>
              Speak naturally, let Ultron inspect the active app, and stop it at any time with Escape.
            </p>
          </div>
          <button onClick={stopAll} className="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer" style={{ background: 'var(--color-error)', color: 'white' }}>
            <Square size={15} /> Stop everything
          </button>
        </header>

        {(error || speech.error) && (
          <div className="rounded-xl px-4 py-3 text-sm" style={{ background: 'color-mix(in srgb, var(--color-error) 10%, transparent)', color: 'var(--color-error)', border: '1px solid color-mix(in srgb, var(--color-error) 25%, transparent)' }}>
            {error || speech.error}
          </div>
        )}

        <section className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
          <div className="hud-panel flex min-h-[330px] flex-col items-center justify-center p-8 text-center">
            <div className="mb-5 grid h-28 w-28 place-items-center rounded-full" style={{ background: listening ? 'var(--color-accent)' : 'var(--color-accent-subtle)', color: listening ? 'var(--color-on-accent)' : 'var(--color-accent)', boxShadow: listening ? '0 0 60px var(--color-accent-glow)' : 'none' }}>
              {listening ? <Mic size={38} /> : <MicOff size={38} />}
            </div>
            <div className="text-sm font-medium">{status}</div>
            <p className="mt-2 min-h-6 max-w-xl text-sm" style={{ color: 'var(--color-text-secondary)' }}>{transcript || 'Enable the microphone, then press the voice button.'}</p>
            {response && <p className="mt-4 max-w-xl text-base">{response}</p>}
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button onClick={() => void toggleListening()} className="flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold cursor-pointer" style={{ background: listening ? 'var(--color-bg-tertiary)' : 'var(--color-accent)', color: listening ? 'var(--color-text)' : 'var(--color-on-accent)' }}>
                {listening ? <Square size={16} /> : <Mic size={16} />} {listening ? 'Finish command' : 'Speak command'}
              </button>
              <button onClick={() => setSpeaking((value) => !value)} className="flex items-center gap-2 rounded-xl px-4 py-3 text-sm cursor-pointer" style={{ background: 'var(--color-bg-secondary)', border: '1px solid var(--color-border)' }}>
                {speaking ? <Volume2 size={16} /> : <VolumeX size={16} />} Voice replies {speaking ? 'on' : 'off'}
              </button>
            </div>
          </div>

          <div className="hud-panel p-5">
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold"><ShieldCheck size={17} style={{ color: 'var(--color-accent)' }} /> Permissions</div>
            <p className="mb-4 text-xs" style={{ color: 'var(--color-text-secondary)' }}>Each capability is requested through the operating system. Nothing is enabled silently.</p>
            <div className="space-y-3">
              <PermissionCard icon={Mic} label="Microphone" detail="Voice commands and conversation" enabled={permissions.microphone} onEnable={() => void enableMicrophone()} />
              <PermissionCard icon={Camera} label="Camera" detail="Optional visual context" enabled={permissions.camera} onEnable={() => void enableCamera()} />
              <PermissionCard icon={MonitorUp} label="Screen" detail="See the selected display or window" enabled={permissions.screen} onEnable={() => void enableScreen()} />
            </div>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-2">
          <div className="hud-panel p-5">
            <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold">Session policy</h2><span className="rounded-full px-2 py-1 text-[10px] uppercase tracking-wider" style={{ color: 'var(--color-success)', background: 'color-mix(in srgb, var(--color-success) 10%, transparent)' }}>Protected</span></div>
            <ul className="space-y-2 text-sm" style={{ color: 'var(--color-text-secondary)' }}>
              <li>• Sensitive actions require confirmation.</li>
              <li>• Escape stops active speech and requests.</li>
              <li>• Camera and screen streams stop when this page closes.</li>
              <li>• Windows security prompts cannot be bypassed.</li>
            </ul>
          </div>
          <div className="hud-panel p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold"><Activity size={16} style={{ color: 'var(--color-accent)' }} /> Activity</div>
            {log.length === 0 ? <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>No actions yet.</p> : <div className="max-h-32 space-y-2 overflow-y-auto text-xs" style={{ color: 'var(--color-text-secondary)' }}>{log.map((item, i) => <div key={`${item}-${i}`} className="border-b pb-2" style={{ borderColor: 'var(--color-border)' }}>{item}</div>)}</div>}
          </div>
        </section>
      </div>
    </div>
  );
}
