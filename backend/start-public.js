// backend/start-public.js
// Inicia el servidor REST local en el puerto 3000 y abre un túnel público HTTPS
// automático (cloudflared si está instalado, o ssh localhost.run incluido en Windows)
// escribiendo la URL resultante en src/services/publicApiUrl.js para que Expo conecte
// desde cualquier celular o emulador sin depender de IPs ni puertos de red.

const { spawn, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { server } = require('./server');

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_URL_FILE = path.join(__dirname, '..', 'src', 'services', 'publicApiUrl.js');
const LOCAL_CLOUDFLARED = path.join(__dirname, 'bin', 'cloudflared.exe');

function writePublicApiUrl(url) {
  const clean = url ? `${String(url).replace(/\/+$/, '')}/api` : '';
  const content =
    '// src/services/publicApiUrl.js\n' +
    '// Actualizado automáticamente al iniciar `node backend/start-public.js`\n' +
    `export const PUBLIC_API_URL = '${clean}';\n`;
  fs.writeFileSync(PUBLIC_URL_FILE, content, 'utf8');
}

function hasBinary(name) {
  try {
    execSync(`where ${name}`, { stdio: 'ignore' });
    return true;
  } catch (_) {
    return false;
  }
}

function resolveCloudflaredBin() {
  if (fs.existsSync(LOCAL_CLOUDFLARED)) return LOCAL_CLOUDFLARED;
  if (hasBinary('cloudflared')) return 'cloudflared';
  return null;
}

function getLocalHealthInfo() {
  return new Promise(resolve => {
    const req = http.get(`http://127.0.0.1:${PORT}/api/health`, res => {
      let body = '';
      res.on('data', d => (body += d));
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          resolve({ up: res.statusCode === 200, storesCount: parsed.storesCount || 0 });
        } catch (_) {
          resolve({ up: res.statusCode === 200, storesCount: 0 });
        }
      });
    });
    req.on('error', () => resolve({ up: false, storesCount: 0 }));
    req.setTimeout(900, () => {
      req.destroy();
      resolve({ up: false, storesCount: 0 });
    });
  });
}

function stripAnsi(str) {
  return String(str || '').replace(/\x1B\[[0-9;]*[a-zA-Z]/g, '');
}

async function ensureBackendRunning() {
  const info = await getLocalHealthInfo();
  if (info.up) {
    console.log(
      `[MassExpress] Backend ya escuchando en http://127.0.0.1:${PORT} (${info.storesCount} sedes cargadas).`
    );
    return false;
  }
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(PORT, '0.0.0.0', resolve);
  });
  console.log(`[MassExpress] Backend API REST iniciado en http://127.0.0.1:${PORT}`);
  return true;
}

async function main() {
  const startedServerHere = await ensureBackendRunning();

  const cloudflaredBin = resolveCloudflaredBin();
  const useCloudflared = Boolean(cloudflaredBin);
  const cmd = useCloudflared ? cloudflaredBin : 'ssh';
  const args = useCloudflared
    ? ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${PORT}`]
    : [
        '-T',
        '-o',
        'StrictHostKeyChecking=no',
        '-o',
        'UserKnownHostsFile=NUL',
        '-o',
        'ServerAliveInterval=30',
        '-o',
        'ExitOnForwardFailure=yes',
        '-R',
        `80:127.0.0.1:${PORT}`,
        'nokey@localhost.run',
        '--',
        '--output',
        'json',
      ];

  console.log(
    `[MassExpress Túnel] Abriendo túnel HTTPS público con ${useCloudflared ? 'cloudflared' : 'OpenSSH (localhost.run)'}...`
  );

  const tunnelProc = spawn(cmd, args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  let publishedUrl = '';

  const publish = url => {
    if (!url || publishedUrl) return;
    publishedUrl = url;
    writePublicApiUrl(publishedUrl);
    console.log('');
    console.log('==============================================================');
    console.log('  [LISTO] Backend público HTTPS activo para cualquier celular:');
    console.log(`  URL Pública: ${publishedUrl}/api/health`);
    console.log('  Expo actualizado en src/services/publicApiUrl.js');
    console.log('==============================================================');
    console.log('');
  };

  const handleStdout = chunk => {
    const raw = chunk.toString('utf8');
    if (useCloudflared) {
      const m = stripAnsi(raw).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
      if (m) publish(m[0]);
      return;
    }

    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      if (trimmed.startsWith('{')) {
        try {
          const evt = JSON.parse(trimmed);
          const addr = evt?.data?.address || evt?.subject;
          if (addr && !addr.includes('admin.localhost.run')) {
            publish(`https://${addr}`);
            return;
          }
        } catch (_) {}
      }
      const m = stripAnsi(trimmed).match(/https:\/\/[a-z0-9.-]+\.lhr\.life/i);
      if (m) publish(m[0]);
    }
  };

  tunnelProc.stdout.on('data', handleStdout);
  tunnelProc.stderr.on('data', chunk => {
    const text = stripAnsi(chunk.toString('utf8'));
    if (useCloudflared) {
      const m = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
      if (m) publish(m[0]);
    } else {
      const m = text.match(/https:\/\/[a-z0-9.-]+\.lhr\.life/i);
      if (m) publish(m[0]);
    }
    if (text.toLowerCase().includes('permission denied')) {
      console.error('[Túnel stderr]', text.trim());
    }
  });

  let cleaningUp = false;
  const cleanup = () => {
    if (cleaningUp) return;
    cleaningUp = true;
    try {
      writePublicApiUrl('');
    } catch (_) {}
    try {
      tunnelProc.kill();
    } catch (_) {}
    if (startedServerHere) {
      try {
        server.close();
      } catch (_) {}
    }
    process.exit(0);
  };

  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);

  tunnelProc.on('exit', code => {
    console.log(`[MassExpress Túnel] Túnel cerrado (código ${code}).`);
    try {
      writePublicApiUrl('');
    } catch (_) {}
    if (startedServerHere) {
      try {
        server.close();
      } catch (_) {}
    }
    process.exit(code || 0);
  });
}

main().catch(err => {
  console.error('[MassExpress Túnel] Error al iniciar:', err.message);
  process.exit(1);
});
