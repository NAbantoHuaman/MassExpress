# MassExpress — Tiendas Mass

![React Native](https://img.shields.io/badge/React%20Native-0.88.0-0033A0?logo=react&logoColor=white)
![Expo](https://img.shields.io/badge/Expo%20SDK-58.0-0A1F5C?logo=expo&logoColor=white)
![Node.js](https://img.shields.io/badge/Backend-Node.js%20REST%20API-059669?logo=nodedotjs&logoColor=white)
![SQLite](https://img.shields.io/badge/Local%20DB-expo--sqlite-003B57?logo=sqlite&logoColor=white)
![Render](https://img.shields.io/badge/Deploy-Render%20Cloud-46E3B7?logo=render&logoColor=0F172A)

Plataforma móvil multisede de comercio rápido (*quick-commerce*) para **Tiendas Mass** (Compañía Hard Discount S.A.C.), con aplicación Android nativa (roles **Cliente**, **Operario** y **Administrador**) conectada en tiempo real a un servidor **Backend API REST** desplegado en Render.

---

## Descargar la Aplicación Compilada (APK Android)

[![Descargar APK desde Google Drive](https://img.shields.io/badge/Descargar%20APK-Google%20Drive-0033A0?style=for-the-badge&logo=googledrive&logoColor=FFD100)](https://drive.google.com/file/d/1YdXxus8u_1N1VnMONnywvvQgM9BNM43n/view?usp=sharing)

- **Enlace directo de descarga (Google Drive):** [MassExpress APK (`app-release.apk`, 25.11 MB)](https://drive.google.com/file/d/1YdXxus8u_1N1VnMONnywvvQgM9BNM43n/view?usp=sharing)
- **Compatibilidad:** Android 7.0+ (API 24+, arquitectura `arm64-v8a`), paquete `com.nestor1304.massexpress`.
- **Conexión en vivo:** La APK compilada ya apunta al servidor permanente en Render (`https://massexpress-api.onrender.com/api`).

> **Instalación en Android:** Descarga el archivo `.apk` desde Google Drive, ábrelo en tu teléfono y permite la instalación desde *"Orígenes desconocidos"* si Android lo solicita.

---

## Tecnologías Usadas

### Aplicación Móvil Android (`src/` + `android/`)
- **Core UI & Runtime:** React `19.3.0`, React Native `0.88.0` (New Architecture: Fabric + TurboModules y motor JS **Hermes**), Expo SDK `58.0.21`.
- **Persistencia Local:** `expo-sqlite` `~58.0.18` (compilado desde fuente con soporte FTS, modo `WAL` y claves foráneas activas).
- **Mapas y Geolocalización:** `expo-location` `~58.0.20` (GPS del dispositivo) + `react-native-webview` `^14.0.1` ejecutando **Leaflet 1.9.4**, mapas de **OpenStreetMap**, rutas por calles con **OSRM** y cálculo geográfico Haversine.
- **Gráficos e Interfaz:** `react-native-svg` `^15.16.0` (íconos vectoriales e interfaces con gradientes) y `react-native-safe-area-context` `^5.5.2`.
- **Compilación Nativa Android:** Gradle `9.4.1`, Kotlin `2.2.10`, Android SDK (`minSdk 24`, `targetSdk 36`, `compileSdk 37`), NDK `27.1.12297006`, CMake `4.1.2` y optimización/minificación **R8 / ProGuard**.

### Backend API REST y Nube (`backend/`)
- **Servidor HTTP:** Node.js (`>= 18.0.0` / `>= 22.11.0`) puro utilizando únicamente módulos integrados (`http`, `fs`, `path`, `crypto`, `os`, `url`, `vm`), sin dependencias externas en `npm`.
- **Seguridad y Autenticación:** Tokens **JWT (HS256)** con expiración de 24 horas y cifrado de contraseñas con `crypto.scryptSync` + verificación resistente a ataques de tiempo (`crypto.timingSafeEqual`).
- **Despliegue Cloud:** Render Web Service gestionado mediante Blueprint declarativo (`render.yaml`) con HTTPS automático y *health check* en `/api/health`. Incluye `backend/start-public.js` como utilidad opcional de túnel rápido con Cloudflared para desarrollo local.

### Calidad y Tooling
- Babel (`babel-preset-expo`), Metro Bundler (`@react-native/metro-config`), ESLint `^8.19.0`, Prettier `2.8.8`, Jest `^29.6.3` y TypeScript `^6.0.3`.

---

## Base de Datos

El sistema utiliza una estrategia de persistencia en tres niveles sincronizados bajo el mismo modelo de negocio multisede (**15 sedes Mass** en Cajamarca y Lima, **59 productos**, **8 repartidores** y **0 órdenes iniciales de prueba**):

1. **Base de Datos Local en el Dispositivo — SQLite (`src/database/massDb.js`):**
   - Motor embebido en `massexpress.db` (`PRAGMA journal_mode = WAL`, `PRAGMA foreign_keys = ON`) con cola serializada `enqueueWrite` para evitar bloqueos concurrentes y migraciones automáticas idempotentes (v1–v4).
   - **12 tablas relacionales:** `stores`, `categories`, `products`, `drivers`, `users`, `user_addresses`, `orders`, `order_items`, `order_status_history`, `comprobantes_pago`, `cart_items` y `app_session`.

2. **Persistencia Transaccional del Servidor — JSON ACID (`backend/server.js`):**
   - Gestionada mediante `runAcidTransaction()` (cola serializada en memoria con *snapshot* previo y *rollback* automático ante excepciones), persistida en `backend/data/mass_server_db.json` y sembrada dinámicamente desde `backend/seedData.js`.
   - Mantiene un contador incremental de revisión (`dbRev`) para emitir instantáneas diferenciales y descontar stock por sede en tiempo real.

3. **Esquema Relacional Empresarial — Microsoft SQL Server (`backend/sql/schema_and_sp_sqlserver.sql`):**
   - Script T-SQL completo para `MassExpressDB` con **8 tablas** (`dbo.Sedes_Mass`, `dbo.Usuarios`, `dbo.Categorias`, `dbo.Productos`, `dbo.Inventario_Sede`, `dbo.Pedidos`, `dbo.Detalle_Pedido`, `dbo.Comprobantes_Pago`).
   - Incluye **2 procedimientos almacenados ACID:** `dbo.sp_RegistrarPedidoConStock` (bloqueo por fila con `UPDLOCK, ROWLOCK`, validación/descuento de inventario y emisión de boleta) y `dbo.sp_EntregarPedidoConPin` (validación de clave PIN de 4 dígitos).

---

## Arquitectura Utilizada

MassExpress implementa una **Arquitectura Híbrida Offline-First + Cliente-Servidor REST con Sincronización Incremental en Tiempo Real**:

- **Estado Global y Desacoplamiento (`src/context/`):** `MassContext.js` y `massReducer.js` centralizan el estado reactivo de la app. Al iniciar, hidratan inmediatamente la UI desde **SQLite** y establecen conexión HTTPS contra **Render** a través de `src/services/massApi.js` (con *timeouts* de `15s` y cabeceras `no-store`).
- **Sincronización en Vivo (`dbRev` / `sinceRev`):** Cada `2.5` segundos, la app consulta `GET /api/sync?sedeId=...&sinceRev=...`. Si no hubo cambios en el servidor, responde ligero (`unchanged: true`); si hubo cambios (nuevo pedido, avance de alistamiento o ajuste de stock), fusiona la instantánea en memoria y actualiza las pantallas de **Cliente**, **Operario** y **Administrador** al instante.
- **Resiliencia Sin Conexión:** Las órdenes o confirmaciones de entrega creadas sin red se almacenan en SQLite y se reenvían automáticamente al servidor en el siguiente ciclo de sincronización.
- **Separación Estricta por Roles (`App.js`):**
  - **Cliente:** Catálogo por cercanía GPS, carrito, checkout con mapa arrastrable, boleta electrónica, seguimiento en vivo en mapa OSRM y código PIN de 4 dígitos.
  - **Operario:** Bandeja de pedidos en tiempo real, *checklist* de alistamiento en góndola, inventario por sede y cierre validado por PIN (Recojo en Tienda) o entrega con motorizado (Delivery Express).
  - **Administrador:** Tablero ejecutivo de ventas/KPIs, control operativo para pausar o reanudar recepción en cualquiera de las 15 sedes y alertas de reposición de stock.

```mermaid
flowchart LR
    subgraph Mobile["App Android (React Native 0.88 + Expo 58)"]
        UI["Pantallas por Rol (src/screens)"]
        CTX["MassContext + massReducer"]
        SQL["SQLite Local (12 tablas WAL)"]
        API["massApi.js + RealLeafletMap"]
        UI --> CTX
        CTX <--> SQL
        CTX <--> API
    end

    subgraph Cloud["Render Cloud (HTTPS + JWT HS256)"]
        SRV["backend/server.js (Node.js API REST)"]
        ACID["runAcidTransaction + dbRev"]
        DATA["mass_server_db.json / Seed"]
        TSQL["sql/schema_and_sp_sqlserver.sql"]
        SRV --> ACID
        ACID <--> DATA
        ACID -. Esquema equivalente .-> TSQL
    end

    API <-->|"GET /api/sync cada 2.5s / POST & PUT JSON"| SRV
```

### Estructura de Carpetas

```text
MassExpress/
├── App.js & index.js              # Navegación por roles y punto de entrada Expo
├── render.yaml                    # Blueprint de despliegue continuo en Render
├── src/
│   ├── screens/                   # 10 pantallas (Cliente, Operario y Administrador)
│   ├── components/                # 9 componentes UI reutilizables y mapa Leaflet
│   ├── context/                   # Estado global, sincronización y cola offline
│   ├── database/                  # SQLite local (12 tablas y migraciones v1-v4)
│   ├── services/                  # Cliente HTTP REST y URL fija de Render
│   ├── models/                    # Entidades, estados y generadores de PIN/boleta
│   └── utils/                     # Catálogo multisede, tema visual y validadores
├── android/                       # Proyecto nativo Gradle / Kotlin / R8 / ProGuard
└── backend/
    ├── server.js                  # Servidor API REST (14 endpoints + JWT + ACID)
    ├── seedData.js                # Semilla multisede sincronizada con src/utils
    └── sql/                       # DDL y Stored Procedures para SQL Server
```

---

## Cuentas Demo y Ejecución Local

| Rol | Celular | Contraseña | Acceso |
| :--- | :--- | :--- | :--- |
| **Cliente** | `987654321` | `123456` | Catálogo, checkout, tracking y pedidos |
| **Operario** | `999111222` | `123456` | Bandeja en vivo, alistamiento e inventario |
| **Administrador** | `999333444` | `123456` | Dashboard KPIs, control de sedes y stock |

```bash
# 1. Instalar dependencias del proyecto móvil
npm install

# 2. (Opcional) Ejecutar el servidor backend localmente en el puerto 3000
npm run backend

# 3. Iniciar Metro Bundler / Expo en desarrollo
npm start
```
