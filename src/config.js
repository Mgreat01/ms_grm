const requireUrl = (name) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} est obligatoire.`);
  const url = new URL(value);
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error(`${name} doit être une URL PostgreSQL.`);
  return value;
};

const parsePort = (value = '50051') => {
  const port = Number.parseInt(value, 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('GRPC_PORT doit être un entier compris entre 1 et 65535.');
  }
  return port;
};

const loadConfig = () => ({
  databaseUrl: requireUrl('DATABASE_URL'),
  grpcHost: process.env.GRPC_HOST?.trim() || '0.0.0.0',
  grpcPort: parsePort(process.env.GRPC_PORT),
});

module.exports = { loadConfig, parsePort };
