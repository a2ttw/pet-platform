import type { Server as HttpServer } from 'node:http';
import { URL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { verifyWsToken } from './common/security';
import { pool } from './db/pool';

const clients = new Map<string, Set<WebSocket>>();

/** Поднимает WebSocket только на /ws с отдельным коротким токеном. */
export function attachRealtime(server: HttpServer): void {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    void (async () => {
      const url = new URL(req.url || '/', 'http://localhost');
      if (url.pathname !== '/api/ws') {
        socket.destroy();
        return;
      }
      const payload = verifyWsToken(url.searchParams.get('token') || '');
      const current = await pool.query<{ status: string }>('SELECT status FROM "user" WHERE id = $1', [payload.sub]);
      if (current.rows[0]?.status !== 'ACTIVE') throw new Error('Пользователь не активен');
      wss.handleUpgrade(req, socket, head, (ws) => {
        (ws as WebSocket & { userId?: string }).userId = payload.sub;
        wss.emit('connection', ws, req);
      });
    })().catch(() => {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
    });
  });

  wss.on('connection', (ws) => {
    const userId = (ws as WebSocket & { userId?: string }).userId;
    if (!userId) { ws.close(); return; }
    const set = clients.get(userId) || new Set<WebSocket>();
    set.add(ws);
    clients.set(userId, set);
    ws.on('close', () => {
      set.delete(ws);
      if (!set.size) clients.delete(userId);
    });
  });
}

export function broadcast(userIds: string[], event: Record<string, unknown>): void {
  const data = JSON.stringify(event);
  for (const userId of new Set(userIds)) {
    for (const ws of clients.get(userId) || []) {
      if (ws.readyState === WebSocket.OPEN) ws.send(data);
    }
  }
}
