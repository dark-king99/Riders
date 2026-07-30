import {CONFIG} from '../config';
import type {RealtimeEnvelope} from '../types';
import {getAuthToken} from './client';

/**
 * Realtime channel to the dispatch backend over WebSocket.
 *
 * Topic-based pub/sub with automatic reconnection (exponential backoff
 * + jitter), heartbeat keep-alive, and re-subscription after reconnect.
 * Both sides of the app use it:
 *   - riders subscribe to `rider.offers` and publish `rider.location`
 *   - customers subscribe to `delivery.{id}` for status + live position
 */

type EventListener = (envelope: RealtimeEnvelope) => void;
type StatusListener = (status: RealtimeStatus) => void;

export type RealtimeStatus = 'disconnected' | 'connecting' | 'connected';

const HEARTBEAT_INTERVAL_MS = 25000;
const MAX_BACKOFF_MS = 30000;

class RealtimeClient {
  private socket: WebSocket | null = null;
  private status: RealtimeStatus = 'disconnected';
  private listeners = new Map<string, Set<EventListener>>();
  private statusListeners = new Set<StatusListener>();
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private shouldRun = false;
  private sendQueue: string[] = [];
  private localPublish: ((topic: string, event: string, data: unknown) => void) | null = null;

  get connectionStatus(): RealtimeStatus {
    return this.status;
  }

  /**
   * Local mode: no socket is opened; published frames go to `handler`
   * and inbound events arrive via `deliverLocal`. Used by the on-device
   * preview backend when no real realtime endpoint exists.
   */
  enableLocalMode(handler: (topic: string, event: string, data: unknown) => void): void {
    this.localPublish = handler;
  }

  /** Inject an inbound event as if it came from the server (local mode). */
  deliverLocal(topic: string, event: string, data: unknown): void {
    this.listeners.get(topic)?.forEach(l => l({topic, event, data}));
  }

  /** Open (or keep open) the socket. Safe to call repeatedly. */
  connect(): void {
    this.shouldRun = true;
    if (this.localPublish) {
      this.setStatus('connected');
      return;
    }
    if (this.socket || this.reconnectTimer) {
      return;
    }
    this.open();
  }

  /** Close the socket and stop reconnecting. */
  disconnect(): void {
    this.shouldRun = false;
    if (this.localPublish) {
      this.setStatus('disconnected');
      return;
    }
    this.clearTimers();
    this.sendQueue = [];
    if (this.socket) {
      this.socket.onclose = null;
      this.socket.close();
      this.socket = null;
    }
    this.setStatus('disconnected');
  }

  /**
   * Subscribe to a topic. Returns an unsubscribe function. The server is
   * told about the first subscriber / last unsubscriber per topic.
   */
  subscribe(topic: string, listener: EventListener): () => void {
    let set = this.listeners.get(topic);
    if (!set) {
      set = new Set();
      this.listeners.set(topic, set);
      this.send({type: 'subscribe', topic});
    }
    set.add(listener);
    return () => {
      const current = this.listeners.get(topic);
      if (!current) {
        return;
      }
      current.delete(listener);
      if (current.size === 0) {
        this.listeners.delete(topic);
        this.send({type: 'unsubscribe', topic});
      }
    };
  }

  subscribeStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.status);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  /** Publish an event upstream (e.g. the rider's live location). */
  publish(topic: string, event: string, data: unknown): void {
    if (this.localPublish) {
      this.localPublish(topic, event, data);
      return;
    }
    this.send({type: 'publish', topic, event, data});
  }

  // -- internals ------------------------------------------------------------

  private open(): void {
    const token = getAuthToken();
    const url = token
      ? `${CONFIG.REALTIME_URL}?token=${encodeURIComponent(token)}`
      : CONFIG.REALTIME_URL;
    this.setStatus('connecting');

    let socket: WebSocket;
    try {
      socket = new WebSocket(url);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.socket = socket;

    socket.onopen = () => {
      this.reconnectAttempt = 0;
      this.setStatus('connected');
      // Re-establish server-side subscriptions after a reconnect.
      for (const topic of this.listeners.keys()) {
        this.send({type: 'subscribe', topic});
      }
      this.flushQueue();
      this.heartbeatTimer = setInterval(
        () => this.send({type: 'ping', at: Date.now()}),
        HEARTBEAT_INTERVAL_MS,
      );
    };

    socket.onmessage = ({data}) => {
      let message: any;
      try {
        message = JSON.parse(String(data));
      } catch {
        return;
      }
      if (!message || typeof message.topic !== 'string') {
        return;
      }
      const envelope: RealtimeEnvelope = {
        topic: message.topic,
        event: String(message.event ?? 'message'),
        data: message.data,
      };
      this.listeners.get(envelope.topic)?.forEach(l => l(envelope));
    };

    socket.onclose = () => {
      this.socket = null;
      if (this.heartbeatTimer) {
        clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = null;
      }
      if (this.shouldRun) {
        this.scheduleReconnect();
      } else {
        this.setStatus('disconnected');
      }
    };

    socket.onerror = () => {
      // onclose always follows; reconnect is handled there.
    };
  }

  private scheduleReconnect(): void {
    this.setStatus('connecting');
    const backoff = Math.min(1000 * 2 ** this.reconnectAttempt, MAX_BACKOFF_MS);
    const jitter = backoff * (0.75 + Math.random() * 0.5);
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.shouldRun) {
        this.open();
      }
    }, jitter);
  }

  private send(message: Record<string, unknown>): void {
    if (this.localPublish) {
      return; // local mode has no socket and no server-side subscriptions
    }
    const raw = JSON.stringify(message);
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(raw);
      return;
    }
    // Queue control/publish frames sent while (re)connecting.
    if (this.shouldRun && message.type !== 'ping') {
      this.sendQueue.push(raw);
      if (this.sendQueue.length > 100) {
        this.sendQueue.shift();
      }
    }
  }

  private flushQueue(): void {
    const queue = this.sendQueue;
    this.sendQueue = [];
    for (const raw of queue) {
      this.socket?.send(raw);
    }
  }

  private clearTimers(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private setStatus(status: RealtimeStatus): void {
    if (this.status === status) {
      return;
    }
    this.status = status;
    this.statusListeners.forEach(l => l(status));
  }
}

export const realtime = new RealtimeClient();
