import { WS_BASE } from "@/lib/config";

type MessageHandler = (data: Record<string, unknown>) => void;

export class WebSocketManager {
  private ws: WebSocket | null = null;
  private baseUrl: string;
  private roomCode: string | null = null;
  private handlers: Map<string, MessageHandler[]> = new Map();
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private reconnectTimeout: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.baseUrl = `${WS_BASE}/ws/simulation`;
  }

  /** Set the room code before connecting */
  setRoomCode(code: string): void {
    this.roomCode = code;
  }

  /** Build full WebSocket URL with room code */
  private get url(): string {
    if (!this.roomCode) {
      throw new Error("Room code must be set before connecting");
    }
    return `${this.baseUrl}/${this.roomCode}`;
  }

  connect(): void {
    if (this.ws?.readyState === WebSocket.OPEN) return;
    if (!this.roomCode) {
      console.error("Cannot connect: no room code set");
      return;
    }

    this.ws = new WebSocket(this.url);

    this.ws.onopen = () => {
      console.log("WebSocket connected to room:", this.roomCode);
      this.reconnectAttempts = 0;
      this.emit("connection", { status: "connected" });
    };

    this.ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        const type = data.type || "unknown";
        this.emit(type, data);
        this.emit("message", data);
      } catch (e) {
        console.error("Failed to parse WebSocket message:", e);
      }
    };

    this.ws.onclose = () => {
      console.log("WebSocket disconnected");
      this.emit("connection", { status: "disconnected" });
      this.scheduleReconnect();
    };

    this.ws.onerror = () => {
      // Browser WS error events carry no detail; onclose fires next and handles reconnect.
      console.warn("[WS] Connection error for room:", this.roomCode);
    };
  }

  disconnect(): void {
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    this.reconnectAttempts = this.maxReconnectAttempts;
    this.ws?.close();
    this.ws = null;
  }

  send(data: object): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    } else {
      console.warn("[WS] Cannot send — not connected:", data);
    }
  }

  on(type: string, handler: MessageHandler): () => void {
    if (!this.handlers.has(type)) {
      this.handlers.set(type, []);
    }
    this.handlers.get(type)!.push(handler);

    return () => {
      const handlers = this.handlers.get(type);
      if (handlers) {
        const index = handlers.indexOf(handler);
        if (index > -1) handlers.splice(index, 1);
      }
    };
  }

  private emit(type: string, data: Record<string, unknown>): void {
    const handlers = this.handlers.get(type) || [];
    handlers.forEach((handler) => handler(data));
  }

  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) return;

    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30000);
    this.reconnectAttempts++;
    console.log(`Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`);

    this.reconnectTimeout = setTimeout(() => {
      this.connect();
    }, delay);
  }

  get isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }
}
