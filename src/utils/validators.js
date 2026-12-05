// src/utils/validators.js

/**
 * Calcula la distancia en kilómetros entre dos coordenadas GPS (Fórmula de Haversine)
 */
export const calculateHaversineKm = (lat1, lon1, lat2, lon2) => {
  const toRad = value => (value * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

export const formatDistanceLabel = km => {
  if (km < 1) {
    return `${Math.round(km * 1000)} m`;
  }
  return `${km.toFixed(1)} km`;
};

export const validateLoginForm = ({ telefono, password }) => {
  const errors = {};
  if (!telefono || !/^9\d{8}$/.test(telefono.trim())) {
    errors.telefono = 'Ingresa un celular de 9 dígitos que empiece con 9.';
  }
  if (!password || password.trim().length < 4) {
    errors.password = 'Tu clave debe tener al menos 4 caracteres.';
  }
  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
};

export const validateRegisterForm = ({
  nombre,
  telefono,
  dni,
  direccion,
  password,
  confirmPassword,
}) => {
  const errors = {};

  if (!nombre || nombre.trim().length < 3) {
    errors.nombre = 'Escribe tu nombre y apellido.';
  }
  if (!telefono || !/^9\d{8}$/.test(telefono.trim())) {
    errors.telefono = 'Ingresa un celular de 9 dígitos que empiece con 9.';
  }
  if (!dni || !/^\d{8}$/.test(dni.trim())) {
    errors.dni = 'Escribe los 8 números de tu DNI.';
  }
  if (!direccion || direccion.trim().length < 6) {
    errors.direccion = 'Pon tu dirección y alguna referencia para ubicarte.';
  }
  if (!password || password.trim().length < 4) {
    errors.password = 'Tu clave debe tener al menos 4 caracteres.';
  }
  if (password !== confirmPassword) {
    errors.confirmPassword = 'Las dos claves no son iguales.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
};

export const validateOrderForm = ({ clienteNombre, telefono, descripcion, cartItemsCount }) => {
  const errors = {};

  if (!clienteNombre || clienteNombre.trim().length < 3) {
    errors.clienteNombre = 'Indica quién recibirá el pedido.';
  }
  if (!telefono || !/^9\d{8}$/.test(telefono.trim())) {
    errors.telefono = 'Ingresa un celular de 9 dígitos que empiece con 9.';
  }
  if (!descripcion || descripcion.trim().length < 8) {
    errors.descripcion = 'Escribe tu dirección exacta y una referencia (portón, piso, esquina).';
  }
  if (typeof cartItemsCount === 'number' && cartItemsCount <= 0) {
    errors.carrito = 'Tu bolsa está vacía, agrega al menos un producto.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
};
