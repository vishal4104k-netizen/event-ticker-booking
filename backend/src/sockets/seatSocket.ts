import { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { env } from '../config/environment';

export interface SeatUpdateEvent {
  action: 'seat:held' | 'seat:released' | 'seat:booked';
  seatIds?: string[];
  bookingId?: string;
}

let io: SocketIOServer | null = null;

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.CORS_ORIGIN,
      credentials: true
    }
  });

  io.on('connection', (socket) => {
    socket.on('join:event', (eventId: string) => {
      if (typeof eventId === 'string' && eventId.length > 0) {
        void socket.join(`event:${eventId}`);
      }
    });

    socket.on('leave:event', (eventId: string) => {
      if (typeof eventId === 'string' && eventId.length > 0) {
        void socket.leave(`event:${eventId}`);
      }
    });
  });

  return io;
}

export function emitSeatUpdate(eventId: string, payload: SeatUpdateEvent): void {
  if (!io) {
    return;
  }
  io.to(`event:${eventId}`).emit('seats:updated', { eventId, ...payload });
}

export async function closeSocketServer(): Promise<void> {
  if (io) {
    await io.close();
    io = null;
  }
}
