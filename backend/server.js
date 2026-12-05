// backend/server.js
// Servidor Backend API REST de MassExpress (Node.js HTTP + JWT HS256 + Bloqueo Transaccional ACID)
// Corre sin requerir instalación externa: `node backend/server.js`

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const { URL } = require('url');
const { hashPassword, verifyPassword, buildSeedDatabase } = require('./seedData');

const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET || 'massexpress-jwt-secret-idat-2026';
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'mass_server_db.json');

// =============================================================================
// Persistencia transaccional serializada (equivalente en memoria/disco a ROWLOCK)
// =============================================================================
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function loadOrInitDb(forceReset = false) {
  if (!forceReset && fs.existsSync(DB_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    } catch (_) {}
  }
  const seeded = buildSeedDatabase();
  fs.writeFileSync(DB_FILE, JSON.stringify(seeded, null, 2), 'utf8');
  return seeded;
}

let db = loadOrInitDb(process.argv.includes('--reset'));
if (process.argv.includes('--reset')) {
  console.log('[MassExpress API] Base de datos reiniciada a semilla inicial.');
  process.exit(0);
}

let dbRev = Date.now();
let txQueue = Promise.resolve();
function runAcidTransaction(workFn) {
  const next = txQueue.then(async () => {
    const snapshot = JSON.parse(JSON.stringify(db));
    try {
      const result = await workFn(db);
      dbRev += 1;
      fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
      return result;
    } catch (err) {
      db = snapshot; // ROLLBACK íntegro ante cualquier excepción
      throw err;
    }
  });
  txQueue = next.catch(() => {});
  return next;
}

// =============================================================================
// Utilidades JWT (RFC 7519 HS256), Haversine y Formato de Fechas
// =============================================================================
function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function signJwt(payload, expiresInSec = 86400) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const body = { ...payload, iat: now, exp: now + expiresInSec };
  const unsigned = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(body))}`;
  const sig = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(unsigned)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${unsigned}.${sig}`;
}

function verifyJwt(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [h, b, sig] = parts;
  const expected = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${h}.${b}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  if (sig !== expected) return null;
  try {
    const payload = JSON.parse(Buffer.from(b, 'base64').toString('utf8'));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch (_) {
    return null;
  }
}

function calculateHaversineKm(lat1, lon1, lat2, lon2) {
  const toRad = deg => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

function formatNow() {
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function generatePin4() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function generateOpCode(metodoPago = 'Yape') {
  const prefix =
    metodoPago === 'Plin' ? 'PL' : String(metodoPago).includes('Tarjeta') ? 'TJ' : 'YP';
  return `${prefix}-${Math.floor(100000 + Math.random() * 900000)}`;
}

function sanitizeUser(u) {
  const { passwordHash, ...rest } = u;
  return rest;
}

function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 1e6) req.destroy();
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(new Error('JSON inválido en el cuerpo de la petición.'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data, startHr) {
  const elapsedMs = startHr ? Number(process.hrtime.bigint() - startHr) / 1e6 : 0;
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
    Pragma: 'no-cache',
    Expires: '0',
    'X-Response-Time': `${elapsedMs.toFixed(1)}ms`,
  });
  res.end(JSON.stringify(data));
}

function getAuthPayload(req) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  return verifyJwt(auth.slice(7).trim());
}

// =============================================================================
// Enrutador Principal API REST
// =============================================================================
const server = http.createServer(async (req, res) => {
  const startHr = process.hrtime.bigint();

  if (req.method === 'OPTIONS') {
    return sendJson(res, 200, { ok: true }, startHr);
  }

  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname.replace(/\/+$/, '') || '/';

  try {
    if (req.method === 'POST' || req.method === 'PUT') {
      console.log(`[API ${req.method}] ${pathname}`);
    }
    // 1. GET /api/health
    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(
        res,
        200,
        {
          ok: true,
          service: 'MassExpress Backend API REST',
          version: '1.1.0',
          storesCount: db.stores.length,
          ordersCount: db.orders.length,
          timestamp: formatNow(),
        },
        startHr
      );
    }

    // 1b. GET /api/sync (Instantánea ligera incremental para sincronizar Cliente, Operario y Admin)
    if (req.method === 'GET' && pathname === '/api/sync') {
      const sedeId = parsedUrl.searchParams.get('sedeId') || 'store-caj-1';
      const sinceRevParam = parsedUrl.searchParams.get('sinceRev');
      if (sinceRevParam !== null && sinceRevParam !== '' && Number(sinceRevParam) === dbRev) {
        return sendJson(res, 200, { ok: true, unchanged: true, rev: dbRev }, startHr);
      }
      const sedeInv = db.inventoryByStore[sedeId] || {};
      const storesLite = db.stores.map(s => ({
        id: s.id,
        pausada: Boolean(s.pausada),
        motivoPausa: s.motivoPausa || '',
      }));
      const productsLite = db.products.map(p => ({
        id: p.id,
        stock: sedeInv[p.id] !== undefined ? Number(sedeInv[p.id]) : Number(p.stock || 0),
      }));
      return sendJson(
        res,
        200,
        {
          ok: true,
          unchanged: false,
          rev: dbRev,
          timestamp: formatNow(),
          stores: storesLite,
          products: productsLite,
          orders: db.orders,
        },
        startHr
      );
    }

    // 2. POST /api/auth/register
    if (req.method === 'POST' && pathname === '/api/auth/register') {
      const body = await parseJsonBody(req);
      const telefono = String(body.telefono || '').trim();
      const nombre = String(body.nombre || '').trim();
      const password = String(body.password || '');

      if (!/^\d{9}$/.test(telefono) || nombre.length < 3 || password.length < 4) {
        return sendJson(
          res,
          400,
          { ok: false, error: 'Datos de registro incompletos o inválidos.' },
          startHr
        );
      }

      const result = await runAcidTransaction(state => {
        if (state.users.some(u => u.telefono === telefono)) {
          const dupErr = new Error('El número de celular ya se encuentra registrado.');
          dupErr.status = 409;
          throw dupErr;
        }
        const newUser = {
          uid: `u-${Date.now()}`,
          nombre,
          telefono,
          dni: String(body.dni || '').trim(),
          passwordHash: hashPassword(password),
          rol: body.rol || 'Cliente',
          sedeAsignadaId: body.sedeAsignadaId || 'store-caj-1',
          direccionActual: String(body.direccion || body.direccionActual || '').trim(),
          coords: body.coords || { lat: -7.1558, lng: -78.5108 },
        };
        state.users.unshift(newUser);
        return newUser;
      });

      const token = signJwt({ uid: result.uid, telefono: result.telefono, rol: result.rol });
      return sendJson(res, 201, { ok: true, token, user: sanitizeUser(result) }, startHr);
    }

    // 3. POST /api/auth/login
    if (req.method === 'POST' && pathname === '/api/auth/login') {
      const body = await parseJsonBody(req);
      const telefono = String(body.telefono || '').trim();
      const password = String(body.password || '');

      const found = db.users.find(u => u.telefono === telefono);
      if (!found || !verifyPassword(password, found.passwordHash)) {
        return sendJson(
          res,
          401,
          { ok: false, error: 'Credenciales inválidas. Verifica celular y contraseña.' },
          startHr
        );
      }

      const token = signJwt({ uid: found.uid, telefono: found.telefono, rol: found.rol });
      return sendJson(res, 200, { ok: true, token, user: sanitizeUser(found) }, startHr);
    }

    // 4. GET /api/sedes/cercanas?lat=...&lng=...
    if (req.method === 'GET' && pathname === '/api/sedes/cercanas') {
      const lat = Number(parsedUrl.searchParams.get('lat') ?? -7.1558);
      const lng = Number(parsedUrl.searchParams.get('lng') ?? -78.5108);
      const sedes = db.stores
        .map(s => ({
          ...s,
          distanceKm: calculateHaversineKm(lat, lng, s.lat, s.lng),
        }))
        .sort((a, b) => a.distanceKm - b.distanceKm);

      return sendJson(res, 200, { ok: true, total: sedes.length, sedes }, startHr);
    }

    // 5. PUT /api/sedes/:idSede/estado (Pausar / Reanudar recepción - Administrador)
    const matchSedeEstado = pathname.match(/^\/api\/sedes\/([^/]+)\/estado$/);
    if (req.method === 'PUT' && matchSedeEstado) {
      const idSede = decodeURIComponent(matchSedeEstado[1]);
      const body = await parseJsonBody(req);

      const updatedStore = await runAcidTransaction(state => {
        const st = state.stores.find(s => s.id === idSede);
        if (!st) {
          const err = new Error('Sede no encontrada.');
          err.status = 404;
          throw err;
        }
        st.pausada = Boolean(body.pausada);
        st.motivoPausa = st.pausada
          ? String(body.motivoPausa || 'Pausa temporal por descarga de camión en tienda').trim()
          : '';
        return st;
      });

      return sendJson(
        res,
        200,
        {
          ok: true,
          message: updatedStore.pausada
            ? 'Recepción de pedidos pausada temporalmente en la sede.'
            : 'Recepción de pedidos reanudada en la sede.',
          sede: updatedStore,
        },
        startHr
      );
    }

    // 6. GET /api/inventario/:idSede
    const matchInv = pathname.match(/^\/api\/inventario\/([^/]+)$/);
    if (req.method === 'GET' && matchInv) {
      const idSede = decodeURIComponent(matchInv[1]);
      const store = db.stores.find(s => s.id === idSede);
      if (!store) {
        return sendJson(res, 404, { ok: false, error: 'Sede no registrada.' }, startHr);
      }
      const sedeStock = db.inventoryByStore[idSede] || {};
      const productos = db.products.map(p => ({
        ...p,
        stock: sedeStock[p.id] !== undefined ? sedeStock[p.id] : p.stock,
      }));

      return sendJson(res, 200, { ok: true, sede: store, productos }, startHr);
    }

    // 6b. PUT /api/inventario/:idSede/:idProducto (Ajuste operativo: reposición jaba, merma o conteo físico)
    const matchInvUpdate = pathname.match(/^\/api\/inventario\/([^/]+)\/([^/]+)$/);
    if (req.method === 'PUT' && matchInvUpdate) {
      const idSede = decodeURIComponent(matchInvUpdate[1]);
      const idProducto = decodeURIComponent(matchInvUpdate[2]);
      const body = await parseJsonBody(req);

      const result = await runAcidTransaction(state => {
        const store = state.stores.find(s => s.id === idSede);
        if (!store) {
          const e = new Error('Sede no registrada.');
          e.status = 404;
          throw e;
        }
        const prod = state.products.find(p => p.id === idProducto);
        if (!prod) {
          const e = new Error('Producto no registrado en maestro.');
          e.status = 404;
          throw e;
        }
        if (!state.inventoryByStore[idSede]) {
          state.inventoryByStore[idSede] = {};
        }
        const prevStock =
          state.inventoryByStore[idSede][idProducto] !== undefined
            ? Number(state.inventoryByStore[idSede][idProducto])
            : Number(prod.stock || 0);

        let nextStock = prevStock;
        if (body.stock !== undefined && body.stock !== null) {
          nextStock = Math.max(0, Math.round(Number(body.stock)));
        } else if (body.delta !== undefined && body.delta !== null) {
          nextStock = Math.max(0, Math.round(prevStock + Number(body.delta)));
        }

        state.inventoryByStore[idSede][idProducto] = nextStock;
        if (idSede === 'store-caj-1') {
          prod.stock = nextStock;
        }

        return {
          idSede,
          idProducto,
          stockAnterior: prevStock,
          stockActual: nextStock,
          producto: { ...prod, stock: nextStock },
        };
      });

      return sendJson(res, 200, { ok: true, ...result }, startHr);
    }

    // 7. GET /api/pedidos (filtrable por sedeId y estado)
    if (req.method === 'GET' && pathname === '/api/pedidos') {
      const sedeId = parsedUrl.searchParams.get('sedeId');
      const estado = parsedUrl.searchParams.get('estado');
      let list = [...db.orders];
      if (sedeId) {
        list = list.filter(o => o.sedeId === sedeId);
      }
      if (estado) {
        list = list.filter(o => o.estado === estado);
      }
      return sendJson(res, 200, { ok: true, total: list.length, pedidos: list }, startHr);
    }

    // 8. POST /api/pedidos/procesar (Transacción ACID con validación de sede activa y stock)
    if (req.method === 'POST' && pathname === '/api/pedidos/procesar') {
      const body = await parseJsonBody(req);
      const authUser = getAuthPayload(req);
      const idSede = body.sedeId || 'store-caj-1';
      const items = Array.isArray(body.items) ? body.items : [];

      if (items.length === 0) {
        return sendJson(
          res,
          400,
          { ok: false, error: 'El pedido debe contener al menos un producto.' },
          startHr
        );
      }

      const outcome = await runAcidTransaction(state => {
        if (body.id) {
          const alreadyExists = state.orders.find(o => o.id === body.id);
          if (alreadyExists) {
            const sameOrder =
              String(alreadyExists.telefono || '') === String(body.telefono || alreadyExists.telefono || '') &&
              String(alreadyExists.sedeId || '') === String(idSede);
            if (sameOrder) {
              return { pedido: alreadyExists, deduplicated: true };
            }
          }
        }

        const store = state.stores.find(s => s.id === idSede);
        if (!store) {
          const e = new Error('La sede indicada no existe.');
          e.status = 404;
          throw e;
        }
        if (store.pausada) {
          const e = new Error(
            `La sede ${store.nombre} tiene pausada temporalmente la recepción de pedidos (${store.motivoPausa || 'reposición en sala'}).`
          );
          e.status = 409;
          throw e;
        }

        if (!state.inventoryByStore[idSede]) {
          state.inventoryByStore[idSede] = {};
        }
        const sedeInv = state.inventoryByStore[idSede];

        // 1) Bloqueo y verificación de existencias antes de modificar ninguna fila
        const isAlreadyDelivered = body.estado === 'FINALIZADO';
        for (const it of items) {
          const prod = state.products.find(p => p.id === it.id);
          const currentStock =
            sedeInv[it.id] !== undefined
              ? Number(sedeInv[it.id])
              : prod
              ? Number(prod.stock)
              : 30;
          const reqQty = Number(it.qty || 1);
          if (reqQty <= 0 || (!isAlreadyDelivered && currentStock < reqQty)) {
            const e = new Error(
              `Stock insuficiente para "${it.nombre || it.id}" en ${store.nombre} (disponible: ${currentStock}).`
            );
            e.status = 409;
            throw e;
          }
        }

        // 2) Descuento inmediato ACID por sede (sin doble descuento en órdenes históricas finalizadas)
        let subtotal = 0;
        const normalizedItems = items.map(it => {
          const prod = state.products.find(p => p.id === it.id);
          const qty = Number(it.qty || 1);
          const unitPrice = Number(prod ? prod.precio : it.precio || 0);
          const regPrice = Number(prod ? prod.precioRegular : it.precioRegular || unitPrice);
          const prevStock =
            sedeInv[it.id] !== undefined ? Number(sedeInv[it.id]) : Number(prod?.stock ?? 30);
          if (!isAlreadyDelivered) {
            sedeInv[it.id] = Math.max(0, prevStock - qty);
          }
          subtotal += unitPrice * qty;
          return {
            id: it.id,
            sku: prod?.sku || it.sku || '',
            nombre: prod?.nombre || it.nombre || 'Producto Mass',
            marca: prod?.marca || it.marca || '',
            unidad: prod?.unidad || it.unidad || '',
            precio: unitPrice,
            precioRegular: regPrice,
            qty,
          };
        });

        subtotal = Number(subtotal.toFixed(2));
        const tipoServicio = body.tipoServicio || 'Recojo en Tienda';
        const costoEnvio = tipoServicio === 'Delivery Express' ? Number(store.costoEnvio || 2.5) : 0.0;
        const total = Number((subtotal + costoEnvio).toFixed(2));

        const maxNum = state.orders.reduce((mx, o) => {
          const n = parseInt(String(o.id || '').replace(/\D/g, ''), 10);
          return Number.isNaN(n) ? mx : Math.max(mx, n);
        }, 106);
        const nextNum = maxNum + 1;
        const collisionWithOther =
          body.id && state.orders.some(o => o.id === body.id);
        const idPedido = !body.id || collisionWithOther ? `MASS-${nextNum}` : body.id;
        const codigoPin =
          body.pickupPin && /^\d{4}$/.test(String(body.pickupPin))
            ? String(body.pickupPin)
            : generatePin4();
        const comprobante = `B001-${String(nextNum).padStart(6, '0')}`;
        const metodoPago = body.metodoPago || 'Yape';
        const codigoOperacion = body.payment?.codigoOperacion || generateOpCode(metodoPago);
        const fechaRegistro = formatNow();

        const newOrder = {
          id: idPedido,
          uid: body.uid || authUser?.uid || null,
          driverId: body.driverId || null,
          clienteNombre: String(body.clienteNombre || 'Cliente MassExpress').trim(),
          telefono: String(body.telefono || '900000000').trim(),
          tipoServicio,
          prioridad: body.prioridad || 'ALTA',
          descripcion: String(body.descripcion || `Pedido en ${store.nombre}`).trim(),
          estado: body.estado || 'PENDIENTE',
          pickupPin: codigoPin,
          checkedItems: Array.isArray(body.checkedItems) ? body.checkedItems : [],
          fechaRegistro: body.fechaRegistro || fechaRegistro,
          sedeId: store.id,
          sedeNombre: store.nombre,
          metodoPago,
          subtotal,
          costoEnvio,
          total,
          comprobante,
          homeCoords: body.homeCoords || { lat: store.lat, lng: store.lng },
          payment: {
            id: `pay-${idPedido}`,
            orderId: idPedido,
            metodoPago,
            monto: total,
            estado: body.estado === 'CANCELADO' ? 'REEMBOLSADO' : 'APROBADO',
            codigoOperacion,
            comprobante,
            fechaPago: body.fechaRegistro || fechaRegistro,
          },
          items: normalizedItems,
          statusHistory:
            Array.isArray(body.statusHistory) && body.statusHistory.length > 0
              ? body.statusHistory
              : [
                  {
                    estado: 'PENDIENTE',
                    nota: 'Pago confirmado, pedido recibido en tienda',
                    createdAt: body.fechaRegistro || fechaRegistro,
                  },
                ],
        };

        state.orders.unshift(newOrder);
        return { pedido: newOrder, deduplicated: false };
      });

      const created = outcome.pedido;
      return sendJson(
        res,
        outcome.deduplicated ? 200 : 201,
        {
          ok: true,
          idPedido: created.id,
          sede: created.sedeId,
          modalidad: created.tipoServicio,
          metodoPago: created.metodoPago,
          total: created.total,
          codigoPin: created.pickupPin,
          comprobante: created.comprobante,
          stockDescontadoACID: !outcome.deduplicated,
          pedido: created,
        },
        startHr
      );
    }

    // 9. PUT /api/pedidos/:id/alistamiento (Checklist de góndola y pase a Listo/En Atención)
    const matchPick = pathname.match(/^\/api\/pedidos\/([^/]+)\/alistamiento$/);
    if (req.method === 'PUT' && matchPick) {
      const orderId = decodeURIComponent(matchPick[1]);
      const body = await parseJsonBody(req);

      const updated = await runAcidTransaction(state => {
        const ord = state.orders.find(o => o.id === orderId);
        if (!ord) {
          const e = new Error('Pedido no encontrado.');
          e.status = 404;
          throw e;
        }
        if (Array.isArray(body.checkedItems)) {
          ord.checkedItems = body.checkedItems;
        }
        if (body.marcarListo && ord.estado === 'PENDIENTE') {
          ord.estado = 'EN_ATENCION';
          ord.checkedItems = ord.items.map(i => i.id);
          ord.statusHistory = [
            ...(ord.statusHistory || []),
            {
              estado: 'EN_ATENCION',
              nota:
                ord.tipoServicio === 'Recojo en Tienda'
                  ? 'Pedido listo para recoger en tienda'
                  : 'En camino con el motorizado',
              createdAt: formatNow(),
            },
          ];
        }
        return ord;
      });

      return sendJson(res, 200, { ok: true, pedido: updated }, startHr);
    }

    // 10. PUT /api/pedidos/:id/entregar (Validación estricta del PIN de 4 dígitos)
    const matchDeliver = pathname.match(/^\/api\/pedidos\/([^/]+)\/entregar$/);
    if (req.method === 'PUT' && matchDeliver) {
      const orderId = decodeURIComponent(matchDeliver[1]);
      const body = await parseJsonBody(req);
      const pinIngresado = String(body.codigoPin || '').trim();

      const delivered = await runAcidTransaction(state => {
        const ord = state.orders.find(o => o.id === orderId);
        if (!ord) {
          const e = new Error('Pedido no encontrado.');
          e.status = 404;
          throw e;
        }
        if (ord.estado === 'FINALIZADO') {
          return ord;
        }
        if (!/^\d{4}$/.test(pinIngresado) || pinIngresado !== String(ord.pickupPin)) {
          const e = new Error(
            'Código PIN inválido. Verifica los 4 dígitos presentados por el cliente.'
          );
          e.status = 400;
          throw e;
        }

        const isPickup = ord.tipoServicio === 'Recojo en Tienda';
        ord.estado = 'FINALIZADO';
        ord.checkedItems = ord.items.map(i => i.id);
        ord.fechaEntrega = formatNow();
        ord.statusHistory = [
          ...(ord.statusHistory || []),
          {
            estado: 'FINALIZADO',
            nota: isPickup
              ? `Entregado en tienda con clave ${pinIngresado}`
              : `Entregado al cliente con clave ${pinIngresado}`,
            createdAt: ord.fechaEntrega,
          },
        ];
        return ord;
      });

      return sendJson(
        res,
        200,
        {
          ok: true,
          message: `Orden ${delivered.id} entregada y cerrada con PIN válido.`,
          pedido: delivered,
        },
        startHr
      );
    }

    // 10b. PUT /api/pedidos/:id (Actualización de contacto/referencia o cancelación por el cliente)
    const matchOrderPatch = pathname.match(/^\/api\/pedidos\/([^/]+)$/);
    if (req.method === 'PUT' && matchOrderPatch) {
      const orderId = decodeURIComponent(matchOrderPatch[1]);
      const body = await parseJsonBody(req);

      const patched = await runAcidTransaction(state => {
        const ord = state.orders.find(o => o.id === orderId);
        if (!ord) {
          const e = new Error('Pedido no encontrado.');
          e.status = 404;
          throw e;
        }
        if (body.telefono !== undefined) ord.telefono = String(body.telefono).trim();
        if (body.descripcion !== undefined) ord.descripcion = String(body.descripcion).trim();
        if (body.prioridad !== undefined) ord.prioridad = body.prioridad;
        if (body.homeCoords && body.homeCoords.lat !== undefined) ord.homeCoords = body.homeCoords;

        if (body.estado === 'CANCELADO' && ord.estado !== 'CANCELADO') {
          ord.estado = 'CANCELADO';
          if (ord.payment) {
            ord.payment.estado = 'REEMBOLSADO';
          }
          // Reintegrar stock reservado a la sede
          const sedeInv = state.inventoryByStore[ord.sedeId] || {};
          (ord.items || []).forEach(it => {
            const prod = state.products.find(p => p.id === it.id);
            const cur =
              sedeInv[it.id] !== undefined ? Number(sedeInv[it.id]) : Number(prod?.stock || 0);
            sedeInv[it.id] = cur + Number(it.qty || 1);
          });
          state.inventoryByStore[ord.sedeId] = sedeInv;
          ord.statusHistory = [
            ...(ord.statusHistory || []),
            {
              estado: 'CANCELADO',
              nota: 'Pedido cancelado por el cliente (stock reintegrado)',
              createdAt: formatNow(),
            },
          ];
        }
        return ord;
      });

      return sendJson(res, 200, { ok: true, pedido: patched }, startHr);
    }

    // 11. GET /api/reportes/resumen-dia?sedeId=...
    if (req.method === 'GET' && pathname === '/api/reportes/resumen-dia') {
      const sedeId = parsedUrl.searchParams.get('sedeId');
      const scopedOrders = sedeId
        ? db.orders.filter(o => o.sedeId === sedeId)
        : db.orders;

      const validOrders = scopedOrders.filter(o => o.estado !== 'CANCELADO');
      const totalVentasSoles = Number(
        validOrders.reduce((acc, o) => acc + Number(o.total || 0), 0).toFixed(2)
      );
      const entregados = scopedOrders.filter(o => o.estado === 'FINALIZADO').length;
      const enCola = scopedOrders.filter(
        o => o.estado === 'PENDIENTE' || o.estado === 'EN_ATENCION'
      ).length;
      const cancelados = scopedOrders.filter(o => o.estado === 'CANCELADO').length;
      const ticketPromedio =
        validOrders.length > 0 ? Number((totalVentasSoles / validOrders.length).toFixed(2)) : 0;

      const porMetodoPago = { Yape: 0, Plin: 0, Tarjeta: 0 };
      const porModalidad = { recojo: 0, delivery: 0 };
      validOrders.forEach(o => {
        if (o.metodoPago === 'Plin') porMetodoPago.Plin += 1;
        else if (String(o.metodoPago).includes('Tarjeta')) porMetodoPago.Tarjeta += 1;
        else porMetodoPago.Yape += 1;

        if (o.tipoServicio === 'Recojo en Tienda') porModalidad.recojo += 1;
        else porModalidad.delivery += 1;
      });

      return sendJson(
        res,
        200,
        {
          ok: true,
          sedeId: sedeId || 'TODAS',
          totalOrdenes: scopedOrders.length,
          ordenesEntregadas: entregados,
          ordenesEnCola: enCola,
          ordenesCanceladas: cancelados,
          totalVentasSoles,
          ticketPromedio,
          porMetodoPago,
          porModalidad,
        },
        startHr
      );
    }

    return sendJson(res, 404, { ok: false, error: `Ruta no encontrada: ${pathname}` }, startHr);
  } catch (err) {
    return sendJson(
      res,
      err.status || 500,
      { ok: false, error: err.message || 'Error interno en el servidor.' },
      startHr
    );
  }
});

if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`\n[MassExpress API REST] Servidor compartido activo en el puerto ${PORT}`);
    console.log(`  - Local / Emulador (10.0.2.2): http://localhost:${PORT}/api/health`);
    const nets = os.networkInterfaces();
    Object.values(nets).forEach(ifaces => {
      (ifaces || []).forEach(info => {
        if (info.family === 'IPv4' && !info.internal) {
          console.log(`  - Red Wi-Fi / LAN (Celular):   http://${info.address}:${PORT}/api/health`);
        }
      });
    });
    console.log('');
  });
}

module.exports = { server };
