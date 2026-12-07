// CHIRP Studio, an interface for CHIRP. Copyright 2026 CHIRP contributors.
// SPDX-License-Identifier: GPL-3.0-or-later
// JSON-RPC over POST /rpc and server events over SSE (/events).
let token = '';
try {
  const m = location.hash.match(/t=([\w-]+)/);
  if (m) { token = m[1]; sessionStorage.setItem('chirp.token', token); history.replaceState(null, '', location.pathname); }
  else token = sessionStorage.getItem('chirp.token') || '';
} catch { /* storage blocked */ }

export class RpcError extends Error {
  constructor(err) { super(err.message || 'Error'); this.type = err.type; this.user = err.type === 'user'; }
}

let seq = 0;
export async function rpc(method, params = {}) {
  const res = await fetch('/rpc', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Chirp-Token': token },
    body: JSON.stringify({ id: ++seq, method, params }),
  });
  if (res.status === 403) throw new RpcError({ message: 'This window lost its connection to CHIRP. Restart chirp-web.', type: 'auth' });
  const body = await res.json();
  if (body.error) throw new RpcError(body.error);
  return body.result;
}

const handlers = {};
export function on(topic, fn) { (handlers[topic] ||= []).push(fn); }
export function connectEvents(onState) {
  const es = new EventSource('/events?t=' + encodeURIComponent(token));
  es.onmessage = e => {
    try {
      const msg = JSON.parse(e.data);
      (handlers[msg.topic] || []).forEach(fn => fn(msg.data));
    } catch (err) { console.error(err); }
  };
  es.onerror = () => onState && onState(false);
  es.onopen = () => onState && onState(true);
  return es;
}
