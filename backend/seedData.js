// backend/seedData.js
// Datos semilla multisede sincronizados dinámicamente con src/utils/mockData.js
// (15 sedes, 59 productos, 8 repartidores, 4 usuarios y 0 órdenes iniciales).

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function hashPassword(plain, salt = 'massexpress-salt-v1') {
  const derived = crypto.scryptSync(String(plain), salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(plain, storedHash) {
  if (!storedHash) return false;
  if (!storedHash.includes(':')) {
    return String(plain) === String(storedHash);
  }
  const [salt, hex] = storedHash.split(':');
  const check = crypto.scryptSync(String(plain), salt, 32).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hex, 'hex'), Buffer.from(check, 'hex'));
}

function loadFrontendMockCatalog() {
  const mockPath = path.join(__dirname, '..', 'src', 'utils', 'mockData.js');
  const raw = fs.readFileSync(mockPath, 'utf8');

  // Transformar imports/exports ES a variables en contexto aislado VM
  const transformed = raw
    .replace(
      /import\s*\{[^}]+\}\s*from\s*['"][^'"]+OrderModel['"];?/,
      `const ORDER_STATUS = { PENDIENTE: 'PENDIENTE', EN_ATENCION: 'EN_ATENCION', FINALIZADO: 'FINALIZADO', CANCELADO: 'CANCELADO' };
       const SERVICE_TYPES = { DELIVERY: 'Delivery Express', PICKUP: 'Recojo en Tienda' };
       const PRIORITY_LEVELS = { ALTA: 'ALTA', NORMAL: 'NORMAL' };
       const PAYMENT_METHODS = { YAPE: 'Yape', PLIN: 'Plin', CARD: 'Tarjeta Visa / Mastercard' };`
    )
    .replace(/export\s+const\s+/g, 'const ')
    .concat(
      '\nmodule.exports = { MASS_STORES, MASS_PRODUCTS, INITIAL_DRIVERS, INITIAL_ORDERS, INITIAL_USERS };'
    );

  const sandbox = { module: { exports: {} }, exports: {} };
  vm.runInNewContext(transformed, sandbox, { filename: mockPath });
  return sandbox.module.exports;
}

const CATALOG = loadFrontendMockCatalog();

const INITIAL_STORES = (CATALOG.MASS_STORES || []).map(st => ({
  ...st,
  costoEnvio: Number(st.costoEnvio ?? 2.5),
  pausada: false,
  motivoPausa: '',
}));

const INITIAL_PRODUCTS = (CATALOG.MASS_PRODUCTS || []).map(p => ({
  id: p.id,
  sku: p.sku,
  nombre: p.nombre,
  marca: p.marca,
  categoria: p.categoria,
  precio: Number(p.precio),
  precioRegular: Number(p.precioRegular),
  stock: Number(p.stock ?? 20),
  unidad: p.unidad,
  imagen: p.imagen || '',
}));

function buildInitialInventoryByStore() {
  const map = {};
  INITIAL_STORES.forEach(store => {
    map[store.id] = {};
    INITIAL_PRODUCTS.forEach(prod => {
      map[store.id][prod.id] = Number(prod.stock ?? 20);
    });
  });
  return map;
}

function buildSeedDatabase() {
  const users = (CATALOG.INITIAL_USERS || []).map(u => ({
    uid: u.uid,
    nombre: u.nombre,
    telefono: u.telefono,
    dni: u.dni || '',
    passwordHash: hashPassword(u.password || '123456'),
    rol: u.rol || 'Cliente',
    sedeAsignadaId: u.sedeAsignadaId || 'store-caj-1',
    direccionActual: u.direccionActual || '',
    coords: u.coords || { lat: -7.1558, lng: -78.5108 },
  }));

  const orders = (CATALOG.INITIAL_ORDERS || []).map(ord => {
    const num = parseInt(String(ord.id || '').replace(/\D/g, ''), 10) || 100;
    const comprobante = `B001-${String(num).padStart(6, '0')}`;
    const prefix =
      ord.metodoPago === 'Plin'
        ? 'PL'
        : String(ord.metodoPago || '').includes('Tarjeta')
        ? 'TJ'
        : 'YP';

    const history = [
      {
        estado: 'PENDIENTE',
        nota: 'Pedido recibido en tienda',
        createdAt: ord.fechaRegistro,
      },
    ];
    if (ord.estado === 'EN_ATENCION' || ord.estado === 'FINALIZADO') {
      history.push({
        estado: 'EN_ATENCION',
        nota:
          ord.tipoServicio === 'Recojo en Tienda'
            ? 'Pedido listo para recoger en tienda'
            : 'En camino con el motorizado',
        createdAt: ord.fechaRegistro,
      });
    }
    if (ord.estado === 'FINALIZADO') {
      history.push({
        estado: 'FINALIZADO',
        nota: `Entregado con clave ${ord.pickupPin || '1049'}`,
        createdAt: ord.fechaRegistro,
      });
    }

    return {
      id: ord.id,
      uid: ord.uid || null,
      driverId: ord.driverId || null,
      clienteNombre: ord.clienteNombre,
      telefono: ord.telefono,
      tipoServicio: ord.tipoServicio,
      prioridad: ord.prioridad,
      descripcion: ord.descripcion,
      estado: ord.estado,
      pickupPin: ord.pickupPin || '4829',
      checkedItems: Array.isArray(ord.checkedItems) ? ord.checkedItems : [],
      fechaRegistro: ord.fechaRegistro,
      sedeId: ord.sedeId,
      sedeNombre: ord.sedeNombre,
      metodoPago: ord.metodoPago,
      subtotal: Number(ord.subtotal ?? 0),
      costoEnvio: Number(ord.costoEnvio ?? 0),
      total: Number(ord.total ?? 0),
      comprobante,
      homeCoords: ord.homeCoords || { lat: -7.1558, lng: -78.5108 },
      payment: {
        id: `pay-${ord.id}`,
        orderId: ord.id,
        metodoPago: ord.metodoPago,
        monto: Number(ord.total ?? 0),
        estado: ord.estado === 'CANCELADO' ? 'REEMBOLSADO' : 'APROBADO',
        codigoOperacion: `${prefix}-${String(num).padStart(3, '0')}420`,
        comprobante,
        fechaPago: ord.fechaRegistro,
      },
      items: ord.items || [],
      statusHistory: history,
    };
  });

  return {
    stores: INITIAL_STORES,
    products: INITIAL_PRODUCTS,
    drivers: CATALOG.INITIAL_DRIVERS || [],
    inventoryByStore: buildInitialInventoryByStore(),
    users,
    orders,
  };
}

module.exports = {
  hashPassword,
  verifyPassword,
  buildSeedDatabase,
};
