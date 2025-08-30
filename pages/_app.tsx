import '@/styles/globals.css';
import type { AppProps } from 'next/app';
import { useEffect } from 'react';
import { io, Socket } from 'socket.io-client';

let socket: Socket;

export default function App({ Component, pageProps }: AppProps) {
  useEffect(() => {
    // Initialize Socket.IO connection
    const initSocket = async () => {
      await fetch('/api/socket');
      socket = io();

      socket.on('connect', () => {
        console.log('Connected to WebSocket');
      });

      socket.on('disconnect', () => {
        console.log('Disconnected from WebSocket');
      });
    };

    initSocket();

    return () => {
      if (socket) socket.disconnect();
    };
  }, []);

  return <Component {...pageProps} />;
}

export { socket };