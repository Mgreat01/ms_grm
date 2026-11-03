const test = require('node:test');
const assert = require('node:assert/strict');
const { loadConfig, parsePort } = require('../src/config');

test('parsePort valide le port gRPC', () => {
  assert.equal(parsePort('50051'), 50051);
  assert.throws(() => parsePort('70000'), /GRPC_PORT/);
  assert.throws(() => parsePort('incorrect'), /GRPC_PORT/);
});

test('loadConfig exige une URL PostgreSQL', () => {
  const previous = process.env.DATABASE_URL;
  try {
    process.env.DATABASE_URL = 'mysql://localhost/grm';
    assert.throws(() => loadConfig(), /PostgreSQL/);

    process.env.DATABASE_URL = 'postgresql://localhost/grm';
    assert.equal(loadConfig().databaseUrl, 'postgresql://localhost/grm');
  } finally {
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
  }
});
