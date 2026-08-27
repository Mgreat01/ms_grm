const test = require('node:test');
const assert = require('node:assert/strict');
const grpc = require('@grpc/grpc-js');
const { executeScheduler, serializeAppointment } = require('../src/grpcServer');

test('executeScheduler traduit une demande invalide en statut gRPC', async () => {
  await assert.rejects(
    executeScheduler({ symptomeIds: [] }),
    (error) => error.code === grpc.status.FAILED_PRECONDITION,
  );
});

test('serializeAppointment produit le contrat protobuf', () => {
  const date = new Date('2026-09-10T00:00:00.000Z');
  const heure = new Date('2026-09-10T09:30:00.000Z');
  const serialized = serializeAppointment({
    id: 7,
    date_rdv: date,
    heure_rdv: heure,
    specialiteId: 2,
    medecinId: 3,
  });

  assert.equal(serialized.date_rdv, date.toISOString());
  assert.equal(serialized.heure_rdv, heure.toISOString());
  assert.equal(serialized.specialite_id, 2);
  assert.equal(serialized.medecin_id, 3);
});
