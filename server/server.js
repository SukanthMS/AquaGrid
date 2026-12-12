import http from 'http';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';
import { initSocketServer } from './sockets/socketServer.js';
import { Organization } from './models/Organization.js';
import { syncSimulationTimer } from './services/simulationService.js';

const startServer = async () => {
  try {
    await connectDB();
    console.log('[AquaGrid] Connected to MongoDB');

    const app = createApp();
    const httpServer = http.createServer(app);
    initSocketServer(httpServer);

    // Resume simulation timers only for organizations that explicitly enabled simulation
    const simOrgs = await Organization.find({
      status: 'ACTIVE',
      'settings.simulation.enabled': true,
      'settings.simulation.paused': false,
    }).select('_id');
    for (const o of simOrgs) {
      await syncSimulationTimer(o._id);
    }

    httpServer.listen(env.PORT, () => {
      console.log(`[AquaGrid] Server listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
    });
  } catch (err) {
    console.error('[AquaGrid] Failed to start server:', err);
    process.exit(1);
  }
};

startServer();
