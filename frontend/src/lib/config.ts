/**
 * Runtime configuration for API and WebSocket connections.
 *
 * In development the frontend (Next.js) runs on a different port from the
 * FastAPI backend. These constants ensure fetch() and WebSocket calls reach
 * the correct server. Override via NEXT_PUBLIC_* env vars for production.
 */

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const WS_BASE =
  process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8000";
