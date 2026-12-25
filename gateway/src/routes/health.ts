import { Router } from 'express';
import type { GatewayConfig } from '../config';

export function createHealthRouter(config: GatewayConfig): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'ticket-gateway',
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/hello', (_req, res) => {
    res.json({
      message: 'Hello from Ticket Reservation System API Gateway',
      service: 'ticket-gateway',
      environment: config.nodeEnv,
      authConfigured: Boolean(config.firebaseProjectId),
      routes: ['/v1/search', '/events/:id', '/bookings/lock-seat', '/bookings/confirm', '/bookings/cancel', '/bookings/history'],
    });
  });

  return router;
}
