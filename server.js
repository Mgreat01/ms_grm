require('dotenv').config();
const grpc = require('@grpc/grpc-js');
const { createGrpcServer } = require('./src/grpcServer');

const host = process.env.GRPC_HOST || '0.0.0.0';
const port = process.env.GRPC_PORT || 50051;
const address = `${host}:${port}`;
const server = createGrpcServer();

server.bindAsync(address, grpc.ServerCredentials.createInsecure(), (error, boundPort) => {
  if (error) {
    console.error('Impossible de démarrer le scheduler gRPC:', error);
    process.exitCode = 1;
    return;
  }

  console.log(`Scheduler gRPC actif sur ${host}:${boundPort}`);
});
