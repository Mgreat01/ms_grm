require('dotenv').config();
const grpc = require('@grpc/grpc-js');
const { createGrpcServer } = require('./src/grpcServer');
const { disconnectDatabase } = require('./src/scheduler');
const { loadConfig } = require('./src/config');

let server;
let shuttingDown = false;

const shutdown = async (signal) => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Arrêt du scheduler demandé par ${signal}.`);

  await new Promise((resolve) => {
    if (!server) return resolve();
    const timeout = setTimeout(() => {
      server.forceShutdown();
      resolve();
    }, 10_000);
    timeout.unref();
    server.tryShutdown(() => {
      clearTimeout(timeout);
      resolve();
    });
  });
  await disconnectDatabase();
};

const start = () => {
  const { grpcHost, grpcPort } = loadConfig();
  server = createGrpcServer();
  server.bindAsync(
    `${grpcHost}:${grpcPort}`,
    grpc.ServerCredentials.createInsecure(),
    (error, boundPort) => {
      if (error) {
        console.error('Impossible de démarrer le scheduler gRPC:', error);
        process.exitCode = 1;
        return;
      }
      console.log(`Scheduler gRPC actif sur ${grpcHost}:${boundPort}`);
    },
  );
};

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => shutdown(signal).then(() => process.exit(0)));
}

process.on('uncaughtException', (error) => {
  console.error('Erreur non interceptée:', error);
  shutdown('uncaughtException').then(() => process.exit(1));
});

process.on('unhandledRejection', (error) => {
  console.error('Promesse rejetée non interceptée:', error);
  shutdown('unhandledRejection').then(() => process.exit(1));
});

try {
  start();
} catch (error) {
  console.error('Configuration invalide:', error.message);
  process.exitCode = 1;
}
