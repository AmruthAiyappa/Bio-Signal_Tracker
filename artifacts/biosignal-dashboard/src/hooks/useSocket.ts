import { useEffect, useState } from "react";
import { io, Socket } from "socket.io-client";
import { LogEntry } from "@workspace/api-client-react";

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

let socketInstance: Socket | null = null;

export const getSocket = () => {
  if (!socketInstance) {
    socketInstance = io({
      path: "/api/socket.io",
      reconnection: true,
      autoConnect: true,
    });
  }
  return socketInstance;
};

export function useSocket() {
  const [isConnected, setIsConnected] = useState(false);
  const socket = getSocket();

  useEffect(() => {
    function onConnect() {
      setIsConnected(true);
    }
    function onDisconnect() {
      setIsConnected(false);
    }

    setIsConnected(socket.connected);

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
    };
  }, [socket]);

  return { socket, isConnected };
}
