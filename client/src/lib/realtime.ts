import { auth, endpoints } from '../api';

let socket: WebSocket | null = null;
let reconnectTimer: number | undefined;
let attempts = 0;

function scheduleReconnect(): void {
  if (!auth.session || attempts >= 8) return;
  attempts += 1;
  const delay = Math.min(3000 * attempts, 30000);
  reconnectTimer = window.setTimeout(() => { void connectRealtime(); }, delay);
}

/** WebSocket со средним токеном: браузер не может отправить Bearer-заголовок при upgrade. */
export async function connectRealtime(): Promise<void> {
  if (socket || !auth.session) return;
  try {
    const { token } = await endpoints.wsToken();
    if (!auth.session) return;
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    socket = new WebSocket(`${protocol}//${location.host}/api/ws?token=${encodeURIComponent(token)}`);
    socket.onopen = () => { attempts = 0; };
    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data as string) as Record<string, unknown>;
        window.dispatchEvent(new CustomEvent('app:realtime', { detail: data }));
      } catch {
        // игнорируем некорректные кадры
      }
    };
    socket.onclose = () => {
      socket = null;
      scheduleReconnect();
    };
    socket.onerror = () => socket?.close();
  } catch {
    scheduleReconnect();
  }
}

export function disconnectRealtime(): void {
  if (reconnectTimer) window.clearTimeout(reconnectTimer);
  reconnectTimer = undefined;
  attempts = 0;
  socket?.close();
  socket = null;
}
