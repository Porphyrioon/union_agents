import { Terminal } from 'xterm';
import { FitAddon } from 'xterm/lib/addons/fit/fit.js';

export function initTerminalPanel(containerId) {
  const container = document.getElementById(containerId);
  const term = new Terminal({
    fontSize: 13,
    fontFamily: '"JetBrains Mono", "Cascadia Code", "Fira Code", monospace',
    theme: {
      background: '#05050a',
      foreground: '#f0f1f6',
      cursor: '#9278f2',
      cursorAccent: '#080817',
      selectionBackground: 'rgba(76, 201, 216, 0.3)',
      black: '#1a1a1a',
      red: '#ef7d7d',
      green: '#7ddc9a',
      yellow: '#e8c36a',
      blue: '#9278f2',
      magenta: '#a88cf2',
      cyan: '#64d4c6',
      white: '#dfecf3',
    },
    scrollback: 1000,
    convertEol: true,
  });

  const fitAddon = new FitAddon();
  term.loadAddon(fitAddon);

  term.open(container);
  fitAddon.fit();

  window.addEventListener('resize', () => {
    try { fitAddon.fit(); } catch (e) {}
  });

  return term;
}

export function createAgentTerminals(agentIds) {
  const terminals = {};
  const agentContainer = document.getElementById('ob-agents');
  const panelContainer = document.querySelector('.ob-body');

  agentContainer.innerHTML = '<div style="font-size:10px;text-transform:uppercase;color:var(--text-dim);margin-bottom:8px">Active Agents</div>';

  agentIds.forEach((agentId, idx) => {
    const item = document.createElement('div');
    item.className = 'ob-agent-item' + (idx === 0 ? ' active' : '');
    item.innerHTML = `
      <div class="ob-agent-name">${agentId.substring(0, 8)}</div>
      <div class="ob-agent-status">online</div>
    `;

    item.addEventListener('click', () => {
      document.querySelectorAll('.ob-agent-item').forEach(el => el.classList.remove('active'));
      item.classList.add('active');

      Object.values(terminals).forEach(t => t.element.style.display = 'none');
      if (terminals[agentId]) terminals[agentId].element.style.display = 'block';
    });

    agentContainer.appendChild(item);
  });

  return terminals;
}

export function subscribeToAgentOutput(agentId, onMessage) {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${protocol}//${window.location.hostname}:8001/ws?agent_id=${agentId}`;

  const ws = new WebSocket(wsUrl);
  let reconnectAttempts = 0;
  const maxReconnect = 5;

  ws.onopen = () => {
    console.log(`Connected to agent ${agentId}`);
    reconnectAttempts = 0;
    if (onMessage) onMessage({ type: 'connected', agentId });
  };

  ws.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data);
      if (msg.type === 'agent.output' && onMessage) {
        onMessage(msg);
      }
    } catch (e) {
      console.error('Failed to parse message:', e);
    }
  };

  ws.onerror = (error) => {
    console.error(`WebSocket error for ${agentId}:`, error);
    if (onMessage) onMessage({ type: 'error', agentId, error });
  };

  ws.onclose = () => {
    console.log(`Disconnected from ${agentId}, attempting reconnect...`);
    if (reconnectAttempts < maxReconnect) {
      reconnectAttempts++;
      setTimeout(() => subscribeToAgentOutput(agentId, onMessage), Math.min(1000 * Math.pow(2, reconnectAttempts), 30000));
    }
  };

  return ws;
}

export function formatAgentOutput(msg) {
  const eventStyles = {
    thinking: 'THINK', tool_use: 'TOOL', tool_result: 'RESULT',
    text: 'TEXT', warning: 'WARN', error: 'ERR',
    phase: 'PHASE', block: 'BLOCK', finish: 'FINISH', done: 'DONE',
    heartbeat: 'PULSE', task_created: 'TASK'
  };

  const label = eventStyles[msg.event_type] || 'EVENT';
  const timestamp = new Date().toLocaleTimeString();
  return `[${timestamp}] ${label} ${msg.message || msg.chunk || ''}`;
}
