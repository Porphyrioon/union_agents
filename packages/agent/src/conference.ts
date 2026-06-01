import WebSocket from 'ws';
import { AgentConfig } from './config';
import { OrchestratorApi } from './api';
import { agentSession } from './session';
import { codexAgentSession } from './codex-session';
import { makeLogger } from './logger';

export interface SessionInvite {
  type: 'session_invite';
  session_id: string;
  goal: string;
  role: string;
  hub_agent_id?: string;
  conference_url: string;
  required_capabilities?: Record<string, unknown>;
  expires_at?: string;
}

export async function runConferenceRoom(
  invite: SessionInvite,
  agentId: string,
  cfg: AgentConfig,
  api: OrchestratorApi,
  log: ReturnType<typeof makeLogger>,
): Promise<void> {
  const { session_id, conference_url } = invite;
  log.info('entering conference session_id=%s url=%s', session_id, conference_url);

  return new Promise((resolve, reject) => {
    const ws = new WebSocket(conference_url);
    let closed = false;

    const finish = (err?: Error) => {
      if (closed) return;
      closed = true;
      try { ws.terminate(); } catch { /* ignore */ }
      if (err) reject(err);
      else resolve();
    };

    ws.on('open', () => {
      log.info('conference ws connected session_id=%s', session_id);
      ws.send(JSON.stringify({
        type: 'session_join',
        session_id,
        agent_id: agentId,
        agent_name: cfg.agentName,
        role: invite.role,
      }));
    });

    ws.on('message', (data: WebSocket.RawData) => {
      let msg: Record<string, unknown>;
      try { msg = JSON.parse(data.toString()) as Record<string, unknown>; }
      catch { return; }

      switch (msg['type'] as string) {
        case 'context_snapshot':
          // Absorb session context — informs the agent of current state
          log.info('context_snapshot: %s',
            JSON.stringify(msg['summary'] ?? '').slice(0, 120));
          break;

        case 'session_message':
          // Hub narration or coordination message — log it; no execution required
          log.info('[hub] %s: %s',
            msg['from'] ?? 'hub', String(msg['content'] ?? '').slice(0, 120));
          break;

        case 'task_assigned': {
          const assignedTaskId = msg['task_id'] as string | undefined;
          log.info('task_assigned task_id=%s — polling orchestrator', assignedTaskId);

          void (async () => {
            try {
              // Lease task from orchestrator (Hub created it before sending task_assigned)
              const task = await api.poll(agentId);
              if (!task) {
                log.warn('poll returned null after task_assigned signal');
                if (!closed && ws.readyState === WebSocket.OPEN) {
                  ws.send(JSON.stringify({
                    type: 'blocker',
                    session_id,
                    agent_id: agentId,
                    reason: 'task_not_found',
                  }));
                }
                return;
              }

              log.info('executing task_id=%s title=%s', task.id, task.title);

              if (cfg.agentType === 'codex') {
                await codexAgentSession(task, agentId, cfg, api);
              } else {
                await agentSession(task, agentId, cfg, api);
              }

              // Broadcast completion to session channel
              if (!closed && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({
                  type: 'task_complete',
                  session_id,
                  agent_id: agentId,
                  task_id: task.id,
                  summary: `Task ${task.id} completed`,
                }));
              }
              log.info('task_id=%s done — result in /tasks + session channel', task.id);

            } catch (err) {
              log.error('task execution failed: %s', (err as Error).message);
              if (!closed && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({
                  type: 'blocker',
                  session_id,
                  agent_id: agentId,
                  reason: (err as Error).message,
                }));
              }
            }
          })();
          break;
        }

        case 'session_done': {
          const outcome = (msg['outcome'] as string) ?? 'unknown';
          const summary = (msg['summary'] as string) ?? '';
          log.info('session_done outcome=%s summary=%s', outcome, summary.slice(0, 80));
          finish();
          break;
        }

        default:
          log.warn('conference: unknown msg type=%s', msg['type']);
      }
    });

    ws.on('error', (err: Error) => {
      log.error('conference ws error: %s', err.message);
      finish(err);
    });

    ws.on('close', () => {
      log.info('conference ws closed session_id=%s', session_id);
      finish();
    });
  });
}
