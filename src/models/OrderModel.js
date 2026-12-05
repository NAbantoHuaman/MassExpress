// src/models/OrderModel.js

export const ORDER_STATUS = {
  PENDIENTE: 'PENDIENTE',       // Recibido en Tienda Mass (Operario alistando pedido)
  EN_ATENCION: 'EN_ATENCION',   // En ruta con motorizado / Listo en ventanilla
  FINALIZADO: 'FINALIZADO',     // Entregado al cliente con código de validación
  CANCELADO: 'CANCELADO',       // Cancelado por el usuario o tienda
};

export const SERVICE_TYPES = {
  DELIVERY: 'Delivery Express',
  PICKUP: 'Recojo en Tienda',
};

export const PRIORITY_LEVELS = {
  ALTA: 'ALTA',     // Despacho Turbo 15 min
  NORMAL: 'NORMAL', // Despacho Estándar
};

export const USER_ROLES = {
  CLIENTE: 'Cliente',
  OPERARIO: 'Operario',
  ADMIN: 'Administrador',
};

export const PAYMENT_METHODS = {
  YAPE: 'Yape',
  PLIN: 'Plin',
  CARD: 'Tarjeta Visa / Mastercard',
};

/**
 * Genera o normaliza un código PIN numérico estricto de 4 dígitos
 * para validar entregas de Recojo en Tienda y Delivery Express.
 */
export const generatePickupPin = seedOrderId => {
  if (seedOrderId && /^\d{4}$/.test(String(seedOrderId))) {
    return String(seedOrderId);
  }
  return String(Math.floor(1000 + Math.random() * 9000));
};

export const normalizePin4 = (pin, fallbackId = '105') => {
  const digits = String(pin || '').replace(/\D/g, '');
  if (digits.length === 4) {
    return digits;
  }
  if (digits.length > 4) {
    return digits.slice(0, 4);
  }
  const baseDigits = String(fallbackId || '').replace(/\D/g, '') || '105';
  return `${baseDigits}8942`.slice(0, 4);
};

export const generateOperationCode = metodoPago => {
  const prefix =
    metodoPago === PAYMENT_METHODS.PLIN
      ? 'PL'
      : metodoPago === PAYMENT_METHODS.CARD
      ? 'TJ'
      : 'YP';
  const digits = String(Math.floor(100000 + Math.random() * 900000));
  return `${prefix}-${digits}`;
};

/**
 * Crea una instancia estandarizada de Solicitud/Pedido con relaciones reales de BD
 */
export const createOrderEntity = ({
  id,
  uid,
  driverId = null,
  pickupPin = null,
  clienteNombre,
  telefono,
  tipoServicio,
  prioridad,
  descripcion,
  estado = ORDER_STATUS.PENDIENTE,
  fechaRegistro,
  sedeId,
  sedeNombre,
  metodoPago,
  items = [],
  checkedItems = [],
  subtotal = 0,
  costoEnvio = 0,
  total = 0,
  homeCoords = { lat: -7.1558, lng: -78.5108 },
  payment = null,
  statusHistory = [],
}) => ({
  id,
  uid: uid || null,
  driverId: driverId || null,
  pickupPin: pickupPin ? normalizePin4(pickupPin, id) : generatePickupPin(),
  checkedItems: Array.isArray(checkedItems) ? checkedItems : [],
  clienteNombre: clienteNombre.trim(),
  telefono: telefono.trim(),
  // Compatibilidad explícita con esquema de rúbrica y negocio MassExpress
  cliente: clienteNombre.trim(),
  tipoServicio,
  prioridad,
  descripcion: descripcion.trim(),
  estado,
  fechaRegistro: fechaRegistro || obtenerFechaActualFormateada(),
  sedeId,
  sedeNombre,
  metodoPago,
  items,
  subtotal,
  costoEnvio,
  total,
  homeCoords,
  payment,
  statusHistory,
});

export const obtenerFechaActualFormateada = () => {
  const ahora = new Date();
  const horas = String(ahora.getHours()).padStart(2, '0');
  const minutos = String(ahora.getMinutes()).padStart(2, '0');
  const dia = String(ahora.getDate()).padStart(2, '0');
  const mes = String(ahora.getMonth() + 1).padStart(2, '0');
  return `${dia}/${mes}/${ahora.getFullYear()} ${horas}:${minutos}`;
};
