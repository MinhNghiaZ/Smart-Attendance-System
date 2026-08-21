export interface RealtimeMessage {
  type: string;
  data: unknown;
}

export interface CreateEventSourceOptions {
  withCredentials?: boolean;
  /** SSE event names to listen to (e.g. ['checkin-result']). */
  types: string[];
  onOpen?: () => void;
  onClose?: () => void;
  onEvent: (message: RealtimeMessage) => void;
}

/**
 * Thin wrapper over the native EventSource. Auto-reconnects (native behavior),
 * parses JSON data payloads, and routes named SSE events to onEvent.
 * Returns a close() function.
 */
export function createEventSource(
  path: string,
  options: CreateEventSourceOptions,
): () => void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }
  const base = process.env.NEXT_PUBLIC_API_URL || '/api';
  const es = new EventSource(`${base}${path}`, {
    withCredentials: options.withCredentials ?? true,
  });

  const parse = (raw: string): unknown => {
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  };

  const emit = (type: string) => (e: MessageEvent<string>) =>
    options.onEvent({ type, data: parse(e.data) });

  es.onopen = () => options.onOpen?.();
  es.onerror = () => {
    // Native EventSource auto-reconnects; onClose fires only when closed.
  };
  for (const type of options.types) {
    es.addEventListener(type, emit(type) as EventListener);
  }

  return () => {
    es.close();
    options.onClose?.();
  };
}
