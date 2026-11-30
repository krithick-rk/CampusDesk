import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { createApp } from './app.js';
import { loadApiRuntimeConfig, loadEnvIfPresent } from './config/env.js';
import { openDatabase, runMigrations } from './db/connection.js';

function resolveOpenSslBinary(): string | null {
  const gitOpenSsl = 'C:\\Program Files\\Git\\usr\\bin\\openssl.exe';
  if (fs.existsSync(gitOpenSsl)) {
    return gitOpenSsl;
  }
  return 'openssl';
}

function ensureLocalTlsCertificates(certPath: string, keyPath: string): {
  cert: Buffer;
  key: Buffer;
} {
  const resolvedCert = path.resolve(certPath);
  const resolvedKey = path.resolve(keyPath);

  if (!fs.existsSync(resolvedCert) || !fs.existsSync(resolvedKey)) {
    const opensslBin = resolveOpenSslBinary();
    if (!opensslBin) {
      throw new Error(
        `TLS certificates missing (${certPath}, ${keyPath}) and OpenSSL is unavailable.`,
      );
    }

    fs.mkdirSync(path.dirname(resolvedCert), { recursive: true });
    fs.mkdirSync(path.dirname(resolvedKey), { recursive: true });

    execFileSync(
      opensslBin,
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-sha256',
        '-days',
        '365',
        '-subj',
        '/CN=127.0.0.1',
        '-addext',
        'subjectAltName=IP:127.0.0.1',
        '-keyout',
        resolvedKey,
        '-out',
        resolvedCert,
      ],
      { stdio: 'pipe' },
    );
  }

  return {
    cert: fs.readFileSync(resolvedCert),
    key: fs.readFileSync(resolvedKey),
  };
}

function bootstrap(): void {
  loadEnvIfPresent();
  const config = loadApiRuntimeConfig(process.env);

  const db = openDatabase(config.dbPath);
  runMigrations(db);

  const { app } = createApp({
    db,
    allowedOrigins: config.allowedOrigins,
    isTls: config.isTls,
  });

  if (config.isTls) {
    const { cert, key } = ensureLocalTlsCertificates(
      config.tlsCertPath,
      config.tlsKeyPath,
    );
    const server = https.createServer({ cert, key }, app);
    server.listen(config.httpsPort, config.host, () => {
      console.log(
        `[campusdesk-api] Secure HTTPS listening on https://${config.host}:${String(config.httpsPort)}`,
      );
    });

    const shutdown = () => {
      server.close(() => {
        db.close();
        process.exit(0);
      });
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
    return;
  }

  const server = http.createServer(app);
  server.listen(config.port, config.host, () => {
    console.log(
      `[campusdesk-api] Secure HTTP listening on http://${config.host}:${String(config.port)}`,
    );
  });

  const shutdown = () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

try {
  bootstrap();
} catch (err) {
  console.error(
    '[campusdesk-api] Fatal startup error:',
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
}
