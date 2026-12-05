// src/database/massDb.js
import * as SQLite from 'expo-sqlite';
import {
  INITIAL_USERS,
  INITIAL_ORDERS,
  INITIAL_DRIVERS,
  MASS_STORES,
  PRODUCT_CATEGORIES,
  MASS_PRODUCTS,
} from '../utils/mockData';
import {
  ORDER_STATUS,
  SERVICE_TYPES,
  generatePickupPin,
  normalizePin4,
  generateOperationCode,
  obtenerFechaActualFormateada,
} from '../models/OrderModel';

let dbInstance = null;
let dbOpeningPromise = null;
let writeChain = Promise.resolve();

/**
 * Serializa todas las operaciones de escritura para evitar conflictos de transacciones
 * concurrentes en SQLite ante toques rápidos o confirmaciones de compra.
 */
const enqueueWrite = task => {
  const next = writeChain.then(
    () => task(),
    () => task()
  );
  writeChain = next.catch(() => {});
  return next;
};

/**
 * Devuelve una conexión singleton a la base de datos SQLite local.
 */
export const getDb = async () => {
  if (dbInstance) {
    return dbInstance;
  }
  if (!dbOpeningPromise) {
    dbOpeningPromise = SQLite.openDatabaseAsync('massexpress.db')
      .then(db => {
        dbInstance = db;
        return db;
      })
      .catch(err => {
        dbOpeningPromise = null;
        throw err;
      });
  }
  return dbOpeningPromise;
};

const createTablesSql = `
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS stores (
    id TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    direccion TEXT NOT NULL,
    ciudad TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    tiempo_estimado TEXT NOT NULL,
    stock_disponibilidad TEXT DEFAULT '98%',
    horario TEXT NOT NULL DEFAULT '7:00 am - 10:00 pm',
    costo_envio REAL NOT NULL DEFAULT 2.50,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    icon TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    sku TEXT NOT NULL UNIQUE,
    nombre TEXT NOT NULL,
    marca TEXT NOT NULL,
    category_id TEXT NOT NULL,
    precio REAL NOT NULL,
    precio_regular REAL NOT NULL,
    stock INTEGER NOT NULL DEFAULT 0,
    unidad TEXT NOT NULL,
    imagen TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (category_id) REFERENCES categories(id)
  );

  CREATE TABLE IF NOT EXISTS drivers (
    id TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    telefono TEXT NOT NULL,
    placa TEXT NOT NULL UNIQUE,
    vehiculo TEXT NOT NULL,
    sede_id TEXT NOT NULL,
    ciudad TEXT NOT NULL,
    calificacion REAL NOT NULL DEFAULT 4.8,
    disponible INTEGER NOT NULL DEFAULT 1,
    FOREIGN KEY (sede_id) REFERENCES stores(id)
  );

  CREATE TABLE IF NOT EXISTS users (
    uid TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    telefono TEXT NOT NULL UNIQUE,
    dni TEXT DEFAULT '',
    password TEXT NOT NULL DEFAULT '',
    rol TEXT NOT NULL DEFAULT 'Cliente',
    direccion_actual TEXT DEFAULT '',
    lat REAL DEFAULT -7.1558,
    lng REAL DEFAULT -78.5108,
    metodo_pago_preferido TEXT DEFAULT 'Yape',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS user_addresses (
    id TEXT PRIMARY KEY,
    user_uid TEXT NOT NULL,
    etiqueta TEXT NOT NULL,
    direccion TEXT NOT NULL,
    lat REAL DEFAULT -7.1558,
    lng REAL DEFAULT -78.5108,
    es_principal INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (user_uid) REFERENCES users(uid) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    uid TEXT,
    driver_id TEXT,
    pickup_pin TEXT,
    cliente_nombre TEXT NOT NULL,
    telefono TEXT NOT NULL,
    tipo_servicio TEXT NOT NULL,
    prioridad TEXT NOT NULL,
    descripcion TEXT NOT NULL,
    estado TEXT NOT NULL,
    fecha_registro TEXT NOT NULL,
    sede_id TEXT NOT NULL,
    sede_nombre TEXT NOT NULL,
    metodo_pago TEXT NOT NULL,
    subtotal REAL NOT NULL DEFAULT 0,
    costo_envio REAL NOT NULL DEFAULT 0,
    total REAL NOT NULL DEFAULT 0,
    home_lat REAL DEFAULT -7.1558,
    home_lng REAL DEFAULT -78.5108,
    sort_order INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE SET NULL,
    FOREIGN KEY (sede_id) REFERENCES stores(id),
    FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL,
    product_id TEXT NOT NULL,
    sku TEXT DEFAULT '',
    nombre TEXT NOT NULL,
    marca TEXT DEFAULT '',
    unidad TEXT DEFAULT '',
    precio REAL NOT NULL,
    precio_regular REAL DEFAULT 0,
    qty INTEGER NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id)
  );

  CREATE TABLE IF NOT EXISTS order_status_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL,
    estado TEXT NOT NULL,
    nota TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS comprobantes_pago (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL UNIQUE,
    tipo_comprobante TEXT NOT NULL DEFAULT 'BOLETA ELECTRONICA',
    serie_numero TEXT NOT NULL DEFAULT '',
    metodo_pago TEXT NOT NULL,
    monto REAL NOT NULL,
    estado TEXT NOT NULL DEFAULT 'APROBADO',
    estado_sunat TEXT NOT NULL DEFAULT 'ACEPTADO_SANDBOX',
    codigo_operacion TEXT NOT NULL,
    fecha_emision TEXT NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS cart_items (
    product_id TEXT PRIMARY KEY,
    qty INTEGER NOT NULL,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS app_session (
    key TEXT PRIMARY KEY,
    value TEXT
  );
`;

const defaultStatusNote = (estado, isPickup = false) => {
  switch (estado) {
    case ORDER_STATUS.PENDIENTE:
      return 'Pedido recibido en tienda';
    case ORDER_STATUS.EN_ATENCION:
      return isPickup ? 'Pedido listo para recojo en tienda' : 'Repartidor en camino a tu dirección';
    case ORDER_STATUS.FINALIZADO:
      return 'Pedido entregado al cliente';
    case ORDER_STATUS.CANCELADO:
      return 'Pedido cancelado por el cliente';
    default:
      return 'Actualización de pedido';
  }
};

const buildSerieNumero = orderId => {
  const digits = String(orderId || '').replace(/\D/g, '');
  const num = parseInt(digits, 10);
  return `B001-${String(Number.isNaN(num) ? 1 : num).padStart(6, '0')}`;
};

/**
 * Migración segura de columnas nuevas sobre bases de datos existentes en dispositivos previos.
 */
const runSchemaMigrations = async db => {
  const storeCols = await db.getAllAsync('PRAGMA table_info(stores)');
  if (!storeCols.some(c => c.name === 'costo_envio')) {
    await db.execAsync('ALTER TABLE stores ADD COLUMN costo_envio REAL NOT NULL DEFAULT 2.50;');
  }
  if (!storeCols.some(c => c.name === 'pausada')) {
    await db.execAsync('ALTER TABLE stores ADD COLUMN pausada INTEGER NOT NULL DEFAULT 0;');
  }
  if (!storeCols.some(c => c.name === 'motivo_pausa')) {
    await db.execAsync("ALTER TABLE stores ADD COLUMN motivo_pausa TEXT NOT NULL DEFAULT '';");
  }

  const userCols = await db.getAllAsync('PRAGMA table_info(users)');
  if (!userCols.some(c => c.name === 'sede_asignada_id')) {
    await db.execAsync(
      "ALTER TABLE users ADD COLUMN sede_asignada_id TEXT NOT NULL DEFAULT 'store-caj-1';"
    );
  }

  const orderCols = await db.getAllAsync('PRAGMA table_info(orders)');
  if (!orderCols.some(c => c.name === 'driver_id')) {
    await db.execAsync('ALTER TABLE orders ADD COLUMN driver_id TEXT;');
  }
  if (!orderCols.some(c => c.name === 'pickup_pin')) {
    await db.execAsync('ALTER TABLE orders ADD COLUMN pickup_pin TEXT;');
  }
  if (!orderCols.some(c => c.name === 'checked_items_json')) {
    await db.execAsync(
      "ALTER TABLE orders ADD COLUMN checked_items_json TEXT NOT NULL DEFAULT '[]';"
    );
  }

  const legacyPaymentsTable = await db.getFirstAsync(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'payments'"
  );
  if (legacyPaymentsTable) {
    const legacyRows = await db.getAllAsync('SELECT * FROM payments');
    for (const row of legacyRows) {
      await db.runAsync(
        `INSERT OR IGNORE INTO comprobantes_pago (
          id, order_id, tipo_comprobante, serie_numero, metodo_pago, monto, estado, estado_sunat, codigo_operacion, fecha_emision
        ) VALUES (?, ?, 'BOLETA ELECTRONICA', ?, ?, ?, ?, 'ACEPTADO_SANDBOX', ?, ?)`,
        [
          row.id,
          row.order_id,
          buildSerieNumero(row.order_id),
          row.metodo_pago,
          Number(row.monto ?? 0),
          row.estado || 'APROBADO',
          row.codigo_operacion,
          row.fecha_pago,
        ]
      );
    }
    await db.execAsync('DROP TABLE IF EXISTS payments;');
  }
};

/**
 * Semilla idempotente para entidades maestras (sedes, categorías y catálogo de productos).
 */
const seedCatalogIfNeeded = async db => {
  const catalogSeededRow = await db.getFirstAsync(
    "SELECT value FROM app_session WHERE key = 'seeded_catalog_v1'"
  );
  if (catalogSeededRow && catalogSeededRow.value === '1') {
    return;
  }

  await db.withTransactionAsync(async () => {
    for (let idx = 0; idx < MASS_STORES.length; idx += 1) {
      const store = MASS_STORES[idx];
      await db.runAsync(
        `INSERT OR IGNORE INTO stores (
          id, nombre, direccion, ciudad, lat, lng, tiempo_estimado, stock_disponibilidad, horario, costo_envio, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          store.id,
          store.nombre,
          store.direccion,
          store.ciudad,
          Number(store.lat),
          Number(store.lng),
          store.tiempoEstimado || '15 - 20 min',
          store.stockDisponibilidad || '98%',
          store.horario || '7:00 am - 10:00 pm',
          Number(store.costoEnvio ?? 2.5),
          idx,
        ]
      );
    }

    for (let idx = 0; idx < PRODUCT_CATEGORIES.length; idx += 1) {
      const cat = PRODUCT_CATEGORIES[idx];
      await db.runAsync(
        'INSERT OR IGNORE INTO categories (id, label, icon, sort_order) VALUES (?, ?, ?, ?)',
        [cat.id, cat.label, cat.icon, idx]
      );
    }

    for (let idx = 0; idx < MASS_PRODUCTS.length; idx += 1) {
      const prod = MASS_PRODUCTS[idx];
      await db.runAsync(
        `INSERT OR IGNORE INTO products (
          id, sku, nombre, marca, category_id, precio, precio_regular, stock, unidad, imagen, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          prod.id,
          prod.sku,
          prod.nombre,
          prod.marca,
          prod.categoria,
          Number(prod.precio),
          Number(prod.precioRegular),
          Number(prod.stock ?? 0),
          prod.unidad,
          prod.imagen,
          idx,
        ]
      );
    }

    await db.runAsync(
      "INSERT OR REPLACE INTO app_session (key, value) VALUES ('seeded_catalog_v1', '1')"
    );
    await db.runAsync(
      "INSERT OR IGNORE INTO app_session (key, value) VALUES ('selected_store_id', ?)",
      [MASS_STORES[0].id]
    );
  });
};

const seedInitialDataIfNeeded = async db => {
  const seededRow = await db.getFirstAsync(
    "SELECT value FROM app_session WHERE key = 'seeded_v1'"
  );
  if (seededRow && seededRow.value === '1') {
    return;
  }

  await db.withTransactionAsync(async () => {
    for (const user of INITIAL_USERS) {
      await db.runAsync(
        `INSERT OR IGNORE INTO users (
          uid, nombre, telefono, dni, password, rol, direccion_actual, lat, lng, metodo_pago_preferido
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          user.uid,
          user.nombre,
          user.telefono,
          user.dni || '',
          user.password || '',
          user.rol || 'Cliente',
          user.direccionActual || '',
          Number(user.coords?.lat ?? -7.1558),
          Number(user.coords?.lng ?? -78.5108),
          user.metodoPagoPreferido || 'Yape',
        ]
      );

      for (const dir of user.direcciones || []) {
        await db.runAsync(
          `INSERT OR IGNORE INTO user_addresses (
            id, user_uid, etiqueta, direccion, lat, lng, es_principal
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            dir.id,
            user.uid,
            dir.etiqueta || 'Casa',
            dir.direccion || '',
            Number(dir.coords?.lat ?? -7.1558),
            Number(dir.coords?.lng ?? -78.5108),
            dir.esPrincipal ? 1 : 0,
          ]
        );
      }
    }

    const totalInitial = INITIAL_ORDERS.length;
    for (let idx = 0; idx < totalInitial; idx += 1) {
      const order = INITIAL_ORDERS[idx];
      const sortOrder = totalInitial - idx;
      await db.runAsync(
        `INSERT OR IGNORE INTO orders (
          id, uid, driver_id, pickup_pin, cliente_nombre, telefono, tipo_servicio, prioridad,
          descripcion, estado, fecha_registro, sede_id, sede_nombre, metodo_pago, subtotal,
          costo_envio, total, home_lat, home_lng, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          order.id,
          order.uid || null,
          order.driverId || null,
          order.pickupPin || null,
          order.clienteNombre,
          order.telefono,
          order.tipoServicio,
          order.prioridad,
          order.descripcion,
          order.estado,
          order.fechaRegistro,
          order.sedeId,
          order.sedeNombre,
          order.metodoPago,
          Number(order.subtotal ?? 0),
          Number(order.costoEnvio ?? 0),
          Number(order.total ?? 0),
          Number(order.homeCoords?.lat ?? -7.1558),
          Number(order.homeCoords?.lng ?? -78.5108),
          sortOrder,
        ]
      );

      await db.runAsync('DELETE FROM order_items WHERE order_id = ?', [order.id]);
      for (const item of order.items || []) {
        await db.runAsync(
          `INSERT INTO order_items (
            order_id, product_id, sku, nombre, marca, unidad, precio, precio_regular, qty
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            order.id,
            item.id,
            item.sku || '',
            item.nombre,
            item.marca || '',
            item.unidad || '',
            Number(item.precio ?? 0),
            Number(item.precioRegular ?? item.precio ?? 0),
            Number(item.qty ?? 1),
          ]
        );
      }
    }

    await db.runAsync(
      "INSERT OR REPLACE INTO app_session (key, value) VALUES ('seeded_v1', '1')"
    );
    await db.runAsync(
      "INSERT OR IGNORE INTO app_session (key, value) VALUES ('selected_store_id', ?)",
      [MASS_STORES[0].id]
    );
  });
};

/**
 * Semilla/backfill idempotente v2: pobla repartidores, tarifa por sede,
 * pagos, historial de estados y regulariza precios regulares en ítems previos.
 */
const seedOperationsV2IfNeeded = async db => {
  const opsSeededRow = await db.getFirstAsync(
    "SELECT value FROM app_session WHERE key = 'seeded_ops_v2'"
  );
  if (opsSeededRow && opsSeededRow.value === '1') {
    return;
  }

  await db.withTransactionAsync(async () => {
    for (const store of MASS_STORES) {
      await db.runAsync('UPDATE stores SET costo_envio = ? WHERE id = ?', [
        Number(store.costoEnvio ?? 2.5),
        store.id,
      ]);
    }

    for (const drv of INITIAL_DRIVERS) {
      await db.runAsync(
        `INSERT OR IGNORE INTO drivers (
          id, nombre, telefono, placa, vehiculo, sede_id, ciudad, calificacion, disponible
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          drv.id,
          drv.nombre,
          drv.telefono,
          drv.placa,
          drv.vehiculo,
          drv.sedeId,
          drv.ciudad,
          Number(drv.calificacion ?? 4.8),
          drv.disponible === false ? 0 : 1,
        ]
      );
    }

    const existingOrders = await db.getAllAsync('SELECT * FROM orders');
    for (const ord of existingOrders) {
      const initialRef = INITIAL_ORDERS.find(o => o.id === ord.id);
      const isPickup = ord.tipo_servicio === SERVICE_TYPES.PICKUP;

      if (isPickup && !ord.pickup_pin) {
        const pin = initialRef?.pickupPin || generatePickupPin(ord.id);
        await db.runAsync('UPDATE orders SET pickup_pin = ? WHERE id = ?', [pin, ord.id]);
      } else if (!isPickup && !ord.driver_id) {
        const driverId =
          initialRef?.driverId ||
          INITIAL_DRIVERS.find(d => d.sedeId === ord.sede_id)?.id ||
          INITIAL_DRIVERS[0].id;
        await db.runAsync('UPDATE orders SET driver_id = ? WHERE id = ?', [driverId, ord.id]);
      }

      const existingPay = await db.getFirstAsync(
        'SELECT id FROM comprobantes_pago WHERE order_id = ?',
        [ord.id]
      );
      if (!existingPay) {
        const opCode =
          ord.id === 'MASS-104'
            ? 'YP-841920'
            : ord.id === 'MASS-103'
            ? 'PL-509312'
            : ord.id === 'MASS-102'
            ? 'TJ-310485'
            : generateOperationCode(ord.metodo_pago);
        await db.runAsync(
          `INSERT INTO comprobantes_pago (
            id, order_id, tipo_comprobante, serie_numero, metodo_pago, monto, estado, estado_sunat, codigo_operacion, fecha_emision
          ) VALUES (?, ?, 'BOLETA ELECTRONICA', ?, ?, ?, ?, ?, ?, ?)`,
          [
            `pay-${ord.id}`,
            ord.id,
            buildSerieNumero(ord.id),
            ord.metodo_pago,
            Number(ord.total ?? 0),
            ord.estado === ORDER_STATUS.CANCELADO ? 'REEMBOLSADO' : 'APROBADO',
            ord.estado === ORDER_STATUS.CANCELADO ? 'ANULADO_SANDBOX' : 'ACEPTADO_SANDBOX',
            opCode,
            ord.fecha_registro,
          ]
        );
      }

      const historyCountRow = await db.getFirstAsync(
        'SELECT COUNT(*) AS cnt FROM order_status_history WHERE order_id = ?',
        [ord.id]
      );
      if (!historyCountRow || Number(historyCountRow.cnt) === 0) {
        await db.runAsync(
          'INSERT INTO order_status_history (order_id, estado, nota, created_at) VALUES (?, ?, ?, ?)',
          [ord.id, ORDER_STATUS.PENDIENTE, defaultStatusNote(ORDER_STATUS.PENDIENTE, isPickup), ord.fecha_registro]
        );
        if (
          ord.estado === ORDER_STATUS.EN_ATENCION ||
          ord.estado === ORDER_STATUS.FINALIZADO
        ) {
          await db.runAsync(
            'INSERT INTO order_status_history (order_id, estado, nota, created_at) VALUES (?, ?, ?, ?)',
            [
              ord.id,
              ORDER_STATUS.EN_ATENCION,
              defaultStatusNote(ORDER_STATUS.EN_ATENCION, isPickup),
              ord.fecha_registro,
            ]
          );
        }
        if (ord.estado === ORDER_STATUS.FINALIZADO) {
          await db.runAsync(
            'INSERT INTO order_status_history (order_id, estado, nota, created_at) VALUES (?, ?, ?, ?)',
            [
              ord.id,
              ORDER_STATUS.FINALIZADO,
              defaultStatusNote(ORDER_STATUS.FINALIZADO, isPickup),
              ord.fecha_registro,
            ]
          );
        }
        if (ord.estado === ORDER_STATUS.CANCELADO) {
          await db.runAsync(
            'INSERT INTO order_status_history (order_id, estado, nota, created_at) VALUES (?, ?, ?, ?)',
            [
              ord.id,
              ORDER_STATUS.CANCELADO,
              defaultStatusNote(ORDER_STATUS.CANCELADO, isPickup),
              ord.fecha_registro,
            ]
          );
        }
      }
    }

    await db.runAsync(
      `UPDATE order_items
       SET precio_regular = COALESCE(
         (SELECT p.precio_regular FROM products p WHERE p.id = order_items.product_id),
         precio
       )
       WHERE precio_regular <= precio`
    );

    await db.runAsync(
      "INSERT OR REPLACE INTO app_session (key, value) VALUES ('seeded_ops_v2', '1')"
    );
  });
};

/**
 * Semilla idempotente v3: asegura cuentas de Operario y Administrador,
 * normaliza los códigos PIN a 4 dígitos numéricos y carga pedidos activos para la bandeja de sala.
 */
const seedStaffAndStoreOpsV3IfNeeded = async db => {
  const v3Row = await db.getFirstAsync(
    "SELECT value FROM app_session WHERE key = 'seeded_staff_v3'"
  );
  if (v3Row && v3Row.value === '1') {
    return;
  }

  await db.withTransactionAsync(async () => {
    for (const user of INITIAL_USERS) {
      await db.runAsync(
        `INSERT OR IGNORE INTO users (
          uid, nombre, telefono, dni, password, rol, sede_asignada_id, direccion_actual, lat, lng, metodo_pago_preferido
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          user.uid,
          user.nombre,
          user.telefono,
          user.dni || '',
          user.password || '123456',
          user.rol || 'Cliente',
          user.sedeAsignadaId || 'store-caj-1',
          user.direccionActual || '',
          Number(user.coords?.lat ?? -7.1558),
          Number(user.coords?.lng ?? -78.5108),
          user.metodoPagoPreferido || 'Yape',
        ]
      );
    }

    // Sembrar las órdenes activas MASS-106 y MASS-105 si no existían aún
    for (const order of INITIAL_ORDERS) {
      const exists = await db.getFirstAsync('SELECT id FROM orders WHERE id = ?', [order.id]);
      if (!exists) {
        await db.runAsync(
          `INSERT INTO orders (
            id, uid, driver_id, pickup_pin, checked_items_json, cliente_nombre, telefono,
            tipo_servicio, prioridad, descripcion, estado, fecha_registro, sede_id, sede_nombre,
            metodo_pago, subtotal, costo_envio, total, home_lat, home_lng, sort_order
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            order.id,
            order.uid || null,
            order.driverId || null,
            normalizePin4(order.pickupPin, order.id),
            JSON.stringify(order.checkedItems || []),
            order.clienteNombre,
            order.telefono,
            order.tipoServicio,
            order.prioridad,
            order.descripcion,
            order.estado,
            order.fechaRegistro,
            order.sedeId,
            order.sedeNombre,
            order.metodoPago,
            Number(order.subtotal ?? 0),
            Number(order.costoEnvio ?? 0),
            Number(order.total ?? 0),
            Number(order.homeCoords?.lat ?? -7.1558),
            Number(order.homeCoords?.lng ?? -78.5108),
            Date.now(),
          ]
        );

        for (const item of order.items || []) {
          await db.runAsync(
            `INSERT INTO order_items (
              order_id, product_id, sku, nombre, marca, unidad, precio, precio_regular, qty
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              order.id,
              item.id,
              item.sku || '',
              item.nombre,
              item.marca || '',
              item.unidad || '',
              Number(item.precio ?? 0),
              Number(item.precioRegular ?? item.precio ?? 0),
              Number(item.qty ?? 1),
            ]
          );
        }

        await db.runAsync(
          `INSERT OR IGNORE INTO comprobantes_pago (
            id, order_id, tipo_comprobante, serie_numero, metodo_pago, monto, estado, estado_sunat, codigo_operacion, fecha_emision
          ) VALUES (?, ?, 'BOLETA ELECTRONICA', ?, ?, ?, 'APROBADO', 'ACEPTADO_SANDBOX', ?, ?)`,
          [
            `pay-${order.id}`,
            order.id,
            order.comprobante || buildSerieNumero(order.id),
            order.metodoPago,
            Number(order.total ?? 0),
            generateOperationCode(order.metodoPago),
            order.fechaRegistro,
          ]
        );

        await db.runAsync(
          'INSERT INTO order_status_history (order_id, estado, nota, created_at) VALUES (?, ?, ?, ?)',
          [
            order.id,
            order.estado,
            defaultStatusNote(order.estado, order.tipoServicio === SERVICE_TYPES.PICKUP),
            order.fechaRegistro,
          ]
        );
      }
    }

    // Normalizar cualquier PIN antiguo al formato estricto de 4 dígitos
    const allOrd = await db.getAllAsync('SELECT id, pickup_pin FROM orders');
    for (const r of allOrd) {
      const cleanPin = normalizePin4(r.pickup_pin, r.id);
      if (cleanPin !== r.pickup_pin) {
        await db.runAsync('UPDATE orders SET pickup_pin = ? WHERE id = ?', [cleanPin, r.id]);
      }
    }

    await db.runAsync(
      "INSERT OR REPLACE INTO app_session (key, value) VALUES ('seeded_staff_v3', '1')"
    );
  });
};

/**
 * Limpieza idempotente v4: elimina únicamente los 5 pedidos mock heredados
 * (MASS-102..MASS-106 con sus fechas fijas de semilla) en instalaciones previas.
 */
const cleanupLegacyMockOrdersV4IfNeeded = async db => {
  const v4Row = await db.getFirstAsync(
    "SELECT value FROM app_session WHERE key = 'cleaned_mock_orders_v4'"
  );
  if (v4Row && v4Row.value === '1') {
    return;
  }

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `DELETE FROM orders
       WHERE id IN ('MASS-102', 'MASS-103', 'MASS-104', 'MASS-105', 'MASS-106')
         AND fecha_registro IN (
           '25/11/2026 16:15',
           '25/11/2026 15:50',
           '13/10/2026 09:30',
           '12/10/2026 08:45',
           '12/10/2026 19:15'
         )`
    );
    await db.runAsync(
      "INSERT OR REPLACE INTO app_session (key, value) VALUES ('cleaned_mock_orders_v4', '1')"
    );
  });
};

/**
 * Respaldo seguro solo si SQLite fallara al abrirse, manteniendo mockData aislado aquí.
 */
export const getFallbackAppState = () => ({
  stores: MASS_STORES,
  categories: PRODUCT_CATEGORIES,
  products: MASS_PRODUCTS,
  drivers: INITIAL_DRIVERS,
  users: INITIAL_USERS,
  selectedStore: MASS_STORES[0],
  orders: INITIAL_ORDERS.map(o => ({
    ...o,
    payment: {
      id: `pay-${o.id}`,
      orderId: o.id,
      tipoComprobante: 'BOLETA ELECTRONICA',
      comprobante: o.comprobante || buildSerieNumero(o.id),
      serieNumero: o.comprobante || buildSerieNumero(o.id),
      metodoPago: o.metodoPago,
      monto: o.total,
      estado: o.estado === ORDER_STATUS.CANCELADO ? 'REEMBOLSADO' : 'APROBADO',
      estadoSunat: o.estado === ORDER_STATUS.CANCELADO ? 'ANULADO_SANDBOX' : 'ACEPTADO_SANDBOX',
      codigoOperacion: generateOperationCode(o.metodoPago),
      fechaEmision: o.fechaRegistro,
      fechaPago: o.fechaRegistro,
    },
    statusHistory: [
      {
        estado: o.estado,
        nota: defaultStatusNote(o.estado, o.tipoServicio === SERVICE_TYPES.PICKUP),
        createdAt: o.fechaRegistro,
      },
    ],
  })),
  cart: {},
});

/**
 * Inicializa el esquema SQLite (12 tablas), ejecuta migraciones y semillas idempotentes,
 * y devuelve todo el estado persistido en el formato esperado por el reducer.
 */
export const initAndLoadAppState = () =>
  enqueueWrite(async () => {
    const db = await getDb();
    await db.execAsync(createTablesSql);
    await runSchemaMigrations(db);
    await seedCatalogIfNeeded(db);
    await seedInitialDataIfNeeded(db);
    await seedOperationsV2IfNeeded(db);
    await seedStaffAndStoreOpsV3IfNeeded(db);
    await cleanupLegacyMockOrdersV4IfNeeded(db);
    await db.runAsync(
      "UPDATE users SET nombre = 'Lucía Paredes Soto' WHERE uid = 'u-adm-1' AND nombre LIKE 'Supervisor%'"
    );
    await db.runAsync(
      "UPDATE users SET nombre = 'Joel Yaro Leguía' WHERE uid = 'u-op-1' AND nombre LIKE '%(Operario%'"
    );

    const storeRows = await db.getAllAsync('SELECT * FROM stores ORDER BY sort_order ASC');
    const categoryRows = await db.getAllAsync('SELECT * FROM categories ORDER BY sort_order ASC');
    const productRows = await db.getAllAsync('SELECT * FROM products ORDER BY sort_order ASC');
    const driverRows = await db.getAllAsync('SELECT * FROM drivers ORDER BY id ASC');
    const userRows = await db.getAllAsync('SELECT * FROM users');
    const addrRows = await db.getAllAsync('SELECT * FROM user_addresses');
    const sessionRows = await db.getAllAsync('SELECT key, value FROM app_session');
    const cartRows = await db.getAllAsync('SELECT product_id, qty FROM cart_items');
    const orderRows = await db.getAllAsync('SELECT * FROM orders ORDER BY sort_order DESC');
    const itemRows = await db.getAllAsync('SELECT * FROM order_items ORDER BY id ASC');
    const paymentRows = await db.getAllAsync('SELECT * FROM comprobantes_pago');
    const historyRows = await db.getAllAsync(
      'SELECT * FROM order_status_history ORDER BY id ASC'
    );

    const stores = storeRows.map(row => ({
      id: row.id,
      nombre: row.nombre,
      direccion: row.direccion,
      ciudad: row.ciudad,
      lat: Number(row.lat),
      lng: Number(row.lng),
      tiempoEstimado: row.tiempo_estimado,
      stockDisponibilidad: row.stock_disponibilidad || '98%',
      horario: row.horario || '7:00 am - 10:00 pm',
      costoEnvio: Number(row.costo_envio ?? 2.5),
      pausada: Boolean(row.pausada),
      motivoPausa: row.motivo_pausa || '',
    }));

    const categories = categoryRows.map(row => ({
      id: row.id,
      label: row.label,
      icon: row.icon,
    }));

    const products = productRows.map(row => ({
      id: row.id,
      sku: row.sku,
      nombre: row.nombre,
      marca: row.marca,
      categoria: row.category_id,
      categoryId: row.category_id,
      precio: Number(row.precio),
      precioRegular: Number(row.precio_regular),
      stock: Number(row.stock ?? 0),
      unidad: row.unidad,
      imagen: row.imagen,
    }));

    const drivers = driverRows.map(row => ({
      id: row.id,
      nombre: row.nombre,
      telefono: row.telefono,
      placa: row.placa,
      vehiculo: row.vehiculo,
      sedeId: row.sede_id,
      ciudad: row.ciudad,
      calificacion: Number(row.calificacion ?? 4.8),
      disponible: Boolean(row.disponible),
    }));

    const addressesByUid = {};
    for (const row of addrRows) {
      if (!addressesByUid[row.user_uid]) {
        addressesByUid[row.user_uid] = [];
      }
      addressesByUid[row.user_uid].push({
        id: row.id,
        etiqueta: row.etiqueta,
        direccion: row.direccion,
        coords: {
          lat: Number(row.lat ?? -7.1558),
          lng: Number(row.lng ?? -78.5108),
        },
        esPrincipal: Boolean(row.es_principal),
      });
    }

    const users = userRows.map(row => ({
      uid: row.uid,
      nombre: row.nombre,
      telefono: row.telefono,
      dni: row.dni || '',
      password: row.password || '',
      rol: row.rol || 'Cliente',
      sedeAsignadaId: row.sede_asignada_id || 'store-caj-1',
      direccionActual: row.direccion_actual || '',
      coords: {
        lat: Number(row.lat ?? -7.1558),
        lng: Number(row.lng ?? -78.5108),
      },
      metodoPagoPreferido: row.metodo_pago_preferido || 'Yape',
      direcciones: addressesByUid[row.uid] || [],
    }));

    const sessionMap = {};
    for (const row of sessionRows) {
      sessionMap[row.key] = row.value;
    }

    const cart = {};
    for (const row of cartRows) {
      if (row.qty > 0) {
        cart[row.product_id] = Number(row.qty);
      }
    }

    const itemsByOrderId = {};
    for (const row of itemRows) {
      if (!itemsByOrderId[row.order_id]) {
        itemsByOrderId[row.order_id] = [];
      }
      itemsByOrderId[row.order_id].push({
        id: row.product_id,
        sku: row.sku || '',
        nombre: row.nombre,
        marca: row.marca || '',
        unidad: row.unidad || '',
        precio: Number(row.precio ?? 0),
        precioRegular: Number(row.precio_regular ?? 0),
        qty: Number(row.qty ?? 1),
      });
    }

    const paymentByOrderId = {};
    for (const row of paymentRows) {
      const serie = row.serie_numero || buildSerieNumero(row.order_id);
      paymentByOrderId[row.order_id] = {
        id: row.id,
        orderId: row.order_id,
        tipoComprobante: row.tipo_comprobante || 'BOLETA ELECTRONICA',
        comprobante: serie,
        serieNumero: serie,
        metodoPago: row.metodo_pago,
        monto: Number(row.monto ?? 0),
        estado: row.estado,
        estadoSunat: row.estado_sunat || 'ACEPTADO_SANDBOX',
        codigoOperacion: row.codigo_operacion,
        fechaEmision: row.fecha_emision,
        fechaPago: row.fecha_emision,
      };
    }

    const historyByOrderId = {};
    for (const row of historyRows) {
      if (!historyByOrderId[row.order_id]) {
        historyByOrderId[row.order_id] = [];
      }
      historyByOrderId[row.order_id].push({
        id: row.id,
        estado: row.estado,
        nota: row.nota || '',
        createdAt: row.created_at,
      });
    }

    const orders = orderRows.map(row => {
      let parsedChecked = [];
      try {
        parsedChecked = JSON.parse(row.checked_items_json || '[]');
      } catch (_) {}
      return {
        id: row.id,
        uid: row.uid || null,
        driverId: row.driver_id || null,
        pickupPin: normalizePin4(row.pickup_pin, row.id),
        checkedItems: Array.isArray(parsedChecked) ? parsedChecked : [],
        clienteNombre: row.cliente_nombre,
      cliente: row.cliente_nombre,
      telefono: row.telefono,
      tipoServicio: row.tipo_servicio,
      prioridad: row.prioridad,
      descripcion: row.descripcion,
      estado: row.estado,
      fechaRegistro: row.fecha_registro,
      sedeId: row.sede_id,
      sedeNombre: row.sede_nombre,
      metodoPago: row.metodo_pago,
      subtotal: Number(row.subtotal ?? 0),
      costoEnvio: Number(row.costo_envio ?? 0),
      total: Number(row.total ?? 0),
      homeCoords: {
        lat: Number(row.home_lat ?? -7.1558),
        lng: Number(row.home_lng ?? -78.5108),
      },
      items: itemsByOrderId[row.id] || [],
      payment: paymentByOrderId[row.id] || null,
      statusHistory: historyByOrderId[row.id] || [],
      };
    });

    return {
      stores,
      categories,
      products,
      drivers,
      users,
      activeUserUid: sessionMap.active_user_uid || null,
      selectedStoreId: sessionMap.selected_store_id || stores[0]?.id || MASS_STORES[0].id,
      customApiUrl: sessionMap.custom_api_url || null,
      cart,
      orders,
    };
  });

export const dbRegisterUser = user =>
  enqueueWrite(async () => {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync(
        `INSERT OR REPLACE INTO users (
          uid, nombre, telefono, dni, password, rol, direccion_actual, lat, lng, metodo_pago_preferido
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          user.uid,
          user.nombre,
          user.telefono,
          user.dni || '',
          user.password || '',
          user.rol || 'Cliente MassExpress',
          user.direccionActual || '',
          Number(user.coords?.lat ?? -7.1558),
          Number(user.coords?.lng ?? -78.5108),
          user.metodoPagoPreferido || 'Yape',
        ]
      );

      for (const dir of user.direcciones || []) {
        await db.runAsync(
          `INSERT OR REPLACE INTO user_addresses (
            id, user_uid, etiqueta, direccion, lat, lng, es_principal
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            dir.id,
            user.uid,
            dir.etiqueta || 'Principal',
            dir.direccion || '',
            Number(dir.coords?.lat ?? -7.1558),
            Number(dir.coords?.lng ?? -78.5108),
            dir.esPrincipal ? 1 : 0,
          ]
        );
      }

      await db.runAsync(
        "INSERT OR REPLACE INTO app_session (key, value) VALUES ('active_user_uid', ?)",
        [user.uid]
      );
      await db.runAsync('DELETE FROM cart_items');
    });
  });

export const dbSetActiveSession = uid =>
  enqueueWrite(async () => {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      if (uid) {
        await db.runAsync(
          "INSERT OR REPLACE INTO app_session (key, value) VALUES ('active_user_uid', ?)",
          [uid]
        );
      } else {
        await db.runAsync("DELETE FROM app_session WHERE key = 'active_user_uid'");
      }
      await db.runAsync('DELETE FROM cart_items');
    });
  });

export const dbUpdateUserProfile = (uid, fields = {}) =>
  enqueueWrite(async () => {
    if (!uid) return;
    const setClauses = [];
    const params = [];

    if (fields.nombre !== undefined) {
      setClauses.push('nombre = ?');
      params.push(fields.nombre);
    }
    if (fields.telefono !== undefined) {
      setClauses.push('telefono = ?');
      params.push(fields.telefono);
    }
    if (fields.dni !== undefined) {
      setClauses.push('dni = ?');
      params.push(fields.dni);
    }
    if (fields.direccionActual !== undefined) {
      setClauses.push('direccion_actual = ?');
      params.push(fields.direccionActual);
    }
    if (fields.password !== undefined) {
      setClauses.push('password = ?');
      params.push(fields.password);
    }
    if (fields.metodoPagoPreferido !== undefined) {
      setClauses.push('metodo_pago_preferido = ?');
      params.push(fields.metodoPagoPreferido);
    }
    if (fields.coords && fields.coords.lat !== undefined && fields.coords.lng !== undefined) {
      setClauses.push('lat = ?', 'lng = ?');
      params.push(Number(fields.coords.lat), Number(fields.coords.lng));
    }

    if (setClauses.length === 0) return;

    const db = await getDb();
    params.push(uid);
    await db.runAsync(`UPDATE users SET ${setClauses.join(', ')} WHERE uid = ?`, params);
  });

export const dbUpdateUserLocation = (uid, { direccionActual, coords } = {}) =>
  enqueueWrite(async () => {
    if (!uid) return;
    const setClauses = [];
    const params = [];

    if (direccionActual !== undefined) {
      setClauses.push('direccion_actual = ?');
      params.push(direccionActual);
    }
    if (coords && coords.lat !== undefined && coords.lng !== undefined) {
      setClauses.push('lat = ?', 'lng = ?');
      params.push(Number(coords.lat), Number(coords.lng));
    }

    if (setClauses.length === 0) return;

    const db = await getDb();
    params.push(uid);
    await db.runAsync(`UPDATE users SET ${setClauses.join(', ')} WHERE uid = ?`, params);
  });

export const dbAddUserAddress = (uid, address) =>
  enqueueWrite(async () => {
    if (!uid || !address) return;
    const db = await getDb();
    await db.runAsync(
      `INSERT OR REPLACE INTO user_addresses (
        id, user_uid, etiqueta, direccion, lat, lng, es_principal
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        address.id,
        uid,
        address.etiqueta || 'Entrega',
        address.direccion || '',
        Number(address.coords?.lat ?? -7.1558),
        Number(address.coords?.lng ?? -78.5108),
        address.esPrincipal ? 1 : 0,
      ]
    );
  });

export const dbSetSelectedStore = storeId =>
  enqueueWrite(async () => {
    if (!storeId) return;
    const db = await getDb();
    await db.runAsync(
      "INSERT OR REPLACE INTO app_session (key, value) VALUES ('selected_store_id', ?)",
      [storeId]
    );
  });

export const dbSetCustomApiUrl = url =>
  enqueueWrite(async () => {
    const db = await getDb();
    const clean = String(url || '').trim();
    if (!clean) {
      await db.runAsync("DELETE FROM app_session WHERE key = 'custom_api_url'");
    } else {
      await db.runAsync(
        "INSERT OR REPLACE INTO app_session (key, value) VALUES ('custom_api_url', ?)",
        [clean]
      );
    }
  });

export const dbSetCartQty = (productId, qty) =>
  enqueueWrite(async () => {
    if (!productId) return;
    const db = await getDb();
    if (qty <= 0) {
      await db.runAsync('DELETE FROM cart_items WHERE product_id = ?', [productId]);
    } else {
      await db.runAsync(
        'INSERT OR REPLACE INTO cart_items (product_id, qty) VALUES (?, ?)',
        [productId, Number(qty)]
      );
    }
  });

export const dbReplaceCart = cartObj =>
  enqueueWrite(async () => {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM cart_items');
      for (const [productId, qty] of Object.entries(cartObj || {})) {
        if (qty > 0) {
          await db.runAsync(
            'INSERT INTO cart_items (product_id, qty) VALUES (?, ?)',
            [productId, Number(qty)]
          );
        }
      }
    });
  });

export const dbClearCart = () =>
  enqueueWrite(async () => {
    const db = await getDb();
    await db.runAsync('DELETE FROM cart_items');
  });

export const dbCreateOrder = order =>
  enqueueWrite(async () => {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync(
        `INSERT OR REPLACE INTO orders (
          id, uid, driver_id, pickup_pin, checked_items_json, cliente_nombre, telefono, tipo_servicio, prioridad,
          descripcion, estado, fecha_registro, sede_id, sede_nombre, metodo_pago, subtotal,
          costo_envio, total, home_lat, home_lng, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          order.id,
          order.uid || null,
          order.driverId || null,
          normalizePin4(order.pickupPin, order.id),
          JSON.stringify(order.checkedItems || []),
          order.clienteNombre,
          order.telefono,
          order.tipoServicio,
          order.prioridad,
          order.descripcion,
          order.estado,
          order.fechaRegistro,
          order.sedeId,
          order.sedeNombre,
          order.metodoPago,
          Number(order.subtotal ?? 0),
          Number(order.costoEnvio ?? 0),
          Number(order.total ?? 0),
          Number(order.homeCoords?.lat ?? -7.1558),
          Number(order.homeCoords?.lng ?? -78.5108),
          Date.now(),
        ]
      );

      await db.runAsync('DELETE FROM order_items WHERE order_id = ?', [order.id]);
      for (const item of order.items || []) {
        await db.runAsync(
          `INSERT INTO order_items (
            order_id, product_id, sku, nombre, marca, unidad, precio, precio_regular, qty
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            order.id,
            item.id,
            item.sku || '',
            item.nombre,
            item.marca || '',
            item.unidad || '',
            Number(item.precio ?? 0),
            Number(item.precioRegular ?? item.precio ?? 0),
            Number(item.qty ?? 1),
          ]
        );

        await db.runAsync(
          'UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?',
          [Number(item.qty ?? 1), item.id]
        );
      }

      const pay = order.payment || {
        id: `pay-${order.id}`,
        orderId: order.id,
        tipoComprobante: 'BOLETA ELECTRONICA',
        comprobante: order.comprobante || buildSerieNumero(order.id),
        serieNumero: order.comprobante || buildSerieNumero(order.id),
        metodoPago: order.metodoPago,
        monto: Number(order.total ?? 0),
        estado: 'APROBADO',
        estadoSunat: 'ACEPTADO_SANDBOX',
        codigoOperacion: generateOperationCode(order.metodoPago),
        fechaEmision: order.fechaRegistro,
        fechaPago: order.fechaRegistro,
      };
      await db.runAsync(
        `INSERT OR REPLACE INTO comprobantes_pago (
          id, order_id, tipo_comprobante, serie_numero, metodo_pago, monto, estado, estado_sunat, codigo_operacion, fecha_emision
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          pay.id,
          order.id,
          pay.tipoComprobante || 'BOLETA ELECTRONICA',
          pay.comprobante || pay.serieNumero || order.comprobante || buildSerieNumero(order.id),
          pay.metodoPago,
          Number(pay.monto ?? 0),
          pay.estado || 'APROBADO',
          pay.estadoSunat || 'ACEPTADO_SANDBOX',
          pay.codigoOperacion,
          pay.fechaEmision || pay.fechaPago || order.fechaRegistro,
        ]
      );

      const initialHist =
        order.statusHistory && order.statusHistory.length > 0
          ? order.statusHistory
          : [
              {
                estado: order.estado,
                nota: defaultStatusNote(
                  order.estado,
                  order.tipoServicio === SERVICE_TYPES.PICKUP
                ),
                createdAt: order.fechaRegistro,
              },
            ];

      await db.runAsync('DELETE FROM order_status_history WHERE order_id = ?', [order.id]);
      for (const entry of initialHist) {
        await db.runAsync(
          'INSERT INTO order_status_history (order_id, estado, nota, created_at) VALUES (?, ?, ?, ?)',
          [order.id, entry.estado, entry.nota || '', entry.createdAt || order.fechaRegistro]
        );
      }

      await db.runAsync('DELETE FROM cart_items');
    });
  });

export const dbUpdateOrder = (id, fields = {}) =>
  enqueueWrite(async () => {
    if (!id) return;
    const setClauses = [];
    const params = [];

    if (fields.estado !== undefined) {
      setClauses.push('estado = ?');
      params.push(fields.estado);
    }
    if (fields.telefono !== undefined) {
      setClauses.push('telefono = ?');
      params.push(fields.telefono);
    }
    if (fields.descripcion !== undefined) {
      setClauses.push('descripcion = ?');
      params.push(fields.descripcion);
    }
    if (fields.prioridad !== undefined) {
      setClauses.push('prioridad = ?');
      params.push(fields.prioridad);
    }
    if (fields.driverId !== undefined) {
      setClauses.push('driver_id = ?');
      params.push(fields.driverId);
    }
    if (Array.isArray(fields.checkedItems)) {
      setClauses.push('checked_items_json = ?');
      params.push(JSON.stringify(fields.checkedItems));
    }
    if (
      fields.homeCoords &&
      fields.homeCoords.lat !== undefined &&
      fields.homeCoords.lng !== undefined
    ) {
      setClauses.push('home_lat = ?', 'home_lng = ?');
      params.push(Number(fields.homeCoords.lat), Number(fields.homeCoords.lng));
    }

    const db = await getDb();
    await db.withTransactionAsync(async () => {
      if (setClauses.length > 0) {
        const updateParams = [...params, id];
        await db.runAsync(`UPDATE orders SET ${setClauses.join(', ')} WHERE id = ?`, updateParams);
      }

      if (fields.estado !== undefined) {
        const timestamp = fields.statusTimestamp || obtenerFechaActualFormateada();
        const note = fields.statusNote || defaultStatusNote(fields.estado, false);
        await db.runAsync(
          'INSERT INTO order_status_history (order_id, estado, nota, created_at) VALUES (?, ?, ?, ?)',
          [id, fields.estado, note, timestamp]
        );
      }
    });
  });

export const dbSetStorePause = (storeId, pausada, motivoPausa = '') =>
  enqueueWrite(async () => {
    if (!storeId) return;
    const db = await getDb();
    await db.runAsync(
      'UPDATE stores SET pausada = ?, motivo_pausa = ? WHERE id = ?',
      [pausada ? 1 : 0, pausada ? motivoPausa : '', storeId]
    );
  });

export const dbUpdateProductStock = (productId, newStock) =>
  enqueueWrite(async () => {
    if (!productId) return;
    const cleanStock = Math.max(0, Math.round(Number(newStock ?? 0)));
    const db = await getDb();
    await db.runAsync('UPDATE products SET stock = ? WHERE id = ?', [cleanStock, productId]);
  });

export const dbUpdateUserAssignedStore = (uid, sedeId) =>
  enqueueWrite(async () => {
    if (!uid || !sedeId) return;
    const db = await getDb();
    await db.runAsync('UPDATE users SET sede_asignada_id = ? WHERE uid = ?', [sedeId, uid]);
  });

export const dbSyncSnapshotFromServer = ({ stores, products, orders } = {}) =>
  enqueueWrite(async () => {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      if (Array.isArray(stores)) {
        for (const st of stores) {
          await db.runAsync(
            'UPDATE stores SET pausada = ?, motivo_pausa = ? WHERE id = ?',
            [st.pausada ? 1 : 0, st.pausada ? st.motivoPausa || '' : '', st.id]
          );
        }
      }

      if (Array.isArray(products)) {
        for (const prod of products) {
          if (prod.id && prod.stock !== undefined) {
            await db.runAsync('UPDATE products SET stock = ? WHERE id = ?', [
              Math.max(0, Math.round(Number(prod.stock))),
              prod.id,
            ]);
          }
        }
      }

      if (Array.isArray(orders)) {
        const total = orders.length;
        for (let i = 0; i < total; i += 1) {
          const ord = orders[i];
          if (!ord?.id) continue;
          const existing = await db.getFirstAsync(
            'SELECT id, sort_order FROM orders WHERE id = ?',
            [ord.id]
          );
          const sortOrder = existing?.sort_order || total - i + 1000;

          await db.runAsync(
            `INSERT OR REPLACE INTO orders (
              id, uid, driver_id, pickup_pin, checked_items_json, cliente_nombre, telefono,
              tipo_servicio, prioridad, descripcion, estado, fecha_registro, sede_id, sede_nombre,
              metodo_pago, subtotal, costo_envio, total, home_lat, home_lng, sort_order
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              ord.id,
              ord.uid || null,
              ord.driverId || null,
              normalizePin4(ord.pickupPin, ord.id),
              JSON.stringify(Array.isArray(ord.checkedItems) ? ord.checkedItems : []),
              ord.clienteNombre || 'Cliente MassExpress',
              ord.telefono || '900000000',
              ord.tipoServicio || SERVICE_TYPES.PICKUP,
              ord.prioridad || 'ALTA',
              ord.descripcion || '',
              ord.estado || ORDER_STATUS.PENDIENTE,
              ord.fechaRegistro || obtenerFechaActualFormateada(),
              ord.sedeId || 'store-caj-1',
              ord.sedeNombre || 'Mass Jr. Del Comercio',
              ord.metodoPago || 'Yape',
              Number(ord.subtotal ?? 0),
              Number(ord.costoEnvio ?? 0),
              Number(ord.total ?? 0),
              Number(ord.homeCoords?.lat ?? -7.1558),
              Number(ord.homeCoords?.lng ?? -78.5108),
              sortOrder,
            ]
          );

          if (Array.isArray(ord.items) && ord.items.length > 0) {
            await db.runAsync('DELETE FROM order_items WHERE order_id = ?', [ord.id]);
            for (const item of ord.items) {
              await db.runAsync(
                `INSERT INTO order_items (
                  order_id, product_id, sku, nombre, marca, unidad, precio, precio_regular, qty
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                  ord.id,
                  item.id,
                  item.sku || '',
                  item.nombre || 'Producto Mass',
                  item.marca || '',
                  item.unidad || '',
                  Number(item.precio ?? 0),
                  Number(item.precioRegular ?? item.precio ?? 0),
                  Number(item.qty ?? 1),
                ]
              );
            }
          }

          if (ord.payment) {
            await db.runAsync(
              `INSERT OR REPLACE INTO comprobantes_pago (
                id, order_id, tipo_comprobante, serie_numero, metodo_pago, monto, estado, estado_sunat, codigo_operacion, fecha_emision
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                ord.payment.id || `pay-${ord.id}`,
                ord.id,
                ord.payment.tipoComprobante || 'BOLETA ELECTRONICA',
                ord.payment.comprobante ||
                  ord.payment.serieNumero ||
                  ord.comprobante ||
                  buildSerieNumero(ord.id),
                ord.payment.metodoPago || ord.metodoPago || 'Yape',
                Number(ord.payment.monto ?? ord.total ?? 0),
                ord.payment.estado || (ord.estado === ORDER_STATUS.CANCELADO ? 'REEMBOLSADO' : 'APROBADO'),
                ord.payment.estadoSunat ||
                  (ord.estado === ORDER_STATUS.CANCELADO ? 'ANULADO_SANDBOX' : 'ACEPTADO_SANDBOX'),
                ord.payment.codigoOperacion || generateOperationCode(ord.metodoPago),
                ord.payment.fechaEmision ||
                  ord.payment.fechaPago ||
                  ord.fechaRegistro ||
                  obtenerFechaActualFormateada(),
              ]
            );
          }

          if (Array.isArray(ord.statusHistory) && ord.statusHistory.length > 0) {
            await db.runAsync('DELETE FROM order_status_history WHERE order_id = ?', [ord.id]);
            for (const h of ord.statusHistory) {
              await db.runAsync(
                'INSERT INTO order_status_history (order_id, estado, nota, created_at) VALUES (?, ?, ?, ?)',
                [
                  ord.id,
                  h.estado || ord.estado,
                  h.nota || '',
                  h.createdAt || ord.fechaRegistro || obtenerFechaActualFormateada(),
                ]
              );
            }
          }
        }
      }
    });
  });

export const dbCancelOrder = (orderId, timestamp) =>
  enqueueWrite(async () => {
    if (!orderId) return;
    const db = await getDb();
    const cancelTime = timestamp || obtenerFechaActualFormateada();
    await db.withTransactionAsync(async () => {
      await db.runAsync('UPDATE orders SET estado = ? WHERE id = ?', [
        ORDER_STATUS.CANCELADO,
        orderId,
      ]);
      await db.runAsync(
        "UPDATE comprobantes_pago SET estado = 'REEMBOLSADO', estado_sunat = 'ANULADO_SANDBOX' WHERE order_id = ?",
        [orderId]
      );
      await db.runAsync(
        'INSERT INTO order_status_history (order_id, estado, nota, created_at) VALUES (?, ?, ?, ?)',
        [
          orderId,
          ORDER_STATUS.CANCELADO,
          defaultStatusNote(ORDER_STATUS.CANCELADO, false),
          cancelTime,
        ]
      );
    });
  });
