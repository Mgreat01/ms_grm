const path = require('node:path');
const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const { analyzeAndSchedule } = require('./scheduler');

const definition = protoLoader.loadSync(
  path.join(__dirname, '..', 'proto', 'scheduler.proto'),
  { keepCase: true, longs: String, enums: String, defaults: true, oneofs: true },
);
const schedulerPackage = grpc.loadPackageDefinition(definition).grm.scheduler.v1;

const grpcStatusByHttpStatus = {
  400: grpc.status.FAILED_PRECONDITION,
  404: grpc.status.NOT_FOUND,
  409: grpc.status.ABORTED,
  500: grpc.status.INTERNAL,
};

const executeScheduler = (request) => new Promise((resolve, reject) => {
  let statusCode = 200;
  const response = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      if (statusCode >= 400) {
        reject({
          code: grpcStatusByHttpStatus[statusCode] ?? grpc.status.UNKNOWN,
          message: payload.error || payload.message || 'Échec de la planification.',
        });
        return;
      }
      resolve(payload.data);
    },
  };

  Promise.resolve(analyzeAndSchedule({ body: request }, response)).catch(reject);
});

const serializeAppointment = (appointment) => ({
  ...appointment,
  date_rdv: appointment.date_rdv.toISOString(),
  heure_rdv: appointment.heure_rdv.toISOString(),
  specialite_id: appointment.specialiteId,
  medecin_id: appointment.medecinId,
});

const createGrpcServer = () => {
  const server = new grpc.Server();
  server.addService(schedulerPackage.SchedulerService.service, {
    async scheduleAppointment(call, callback) {
      try {
        const appointment = await executeScheduler({
          ...call.request,
          symptomeIds: call.request.symptome_ids,
        });
        callback(null, { appointment: serializeAppointment(appointment) });
      } catch (error) {
        callback({
          code: Number.isInteger(error.code) ? error.code : grpc.status.INTERNAL,
          message: error.message || 'Erreur interne de planification.',
        });
      }
    },
    checkHealth: (_call, callback) => callback(null, { status: 'SERVING' }),
  });
  return server;
};

module.exports = { createGrpcServer, executeScheduler, serializeAppointment };
