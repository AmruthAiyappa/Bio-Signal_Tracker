import { useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import type { LogEntry } from "@workspace/api-client-react";

export interface BiosignalFrame {
  status: string;
  signalStrength: number;
  heartRate: number;
  emgSpike: boolean;
  eyeBlink: boolean;
  lastUpdated?: string;
}

export interface VoiceUpdate {
  status: string;
  description: string;
  lastUpdated?: string;
}

export interface LogsSummaryUpdate {
  total: number;
  byLevel: { info: number; warning: number; error: number; success: number };
  bySource: { voice: number; biosignal: number; system: number; command: number };
}

// Singleton — one socket for the lifetime of the app
let socketInstance: Socket | null = null;

function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io({
      path: "/api/socket.io",
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      reconnectionAttempts: Infinity,
      timeout: 10000,
      autoConnect: true,
    });
  }
  return socketInstance;
}

export interface SocketState {
  isConnected: boolean;
  reconnectAttempts: number;
  lastConnectedAt: Date | null;
}

export function useSocket() {
  const socket = getSocket();
  const [state, setState] = useState<SocketState>({
    isConnected: socket.connected,
    reconnectAttempts: 0,
    lastConnectedAt: socket.connected ? new Date() : null,
  });

  // Use ref so event handlers always see current state without stale closures
  const attemptsRef = useRef(0);

  useEffect(() => {
    function onConnect() {
      attemptsRef.current = 0;
      setState({ isConnected: true, reconnectAttempts: 0, lastConnectedAt: new Date() });
    }
    function onDisconnect() {
      setState((s) => ({ ...s, isConnected: false }));
    }
    function onReconnectAttempt(n: number) {
      attemptsRef.current = n;
      setState((s) => ({ ...s, reconnectAttempts: n }));
    }
    function onReconnect() {
      attemptsRef.current = 0;
      setState({ isConnected: true, reconnectAttempts: 0, lastConnectedAt: new Date() });
    }

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.io.on("reconnect_attempt", onReconnectAttempt);
    socket.io.on("reconnect", onReconnect);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.io.off("reconnect_attempt", onReconnectAttempt);
      socket.io.off("reconnect", onReconnect);
    };
  }, [socket]);

  return { socket, ...state };
}

export type { LogEntry };
