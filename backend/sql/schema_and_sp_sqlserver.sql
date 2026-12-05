-- =============================================================================
-- PROYECTO: MassExpress (Compañía Hard Discount S.A.C. - Tiendas Mass)
-- MOTOR: Microsoft SQL Server (Esquema Relacional Multisede + Procedimientos ACID)
-- =============================================================================

IF DB_ID('MassExpressDB') IS NULL
    CREATE DATABASE MassExpressDB;
GO

USE MassExpressDB;
GO

-- 1. Tabla de Sedes Tiendas Mass
IF OBJECT_ID('dbo.Sedes_Mass', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Sedes_Mass (
        IdSede            INT IDENTITY(1,1) PRIMARY KEY,
        CodigoSede        VARCHAR(30)   NOT NULL UNIQUE,
        Nombre            NVARCHAR(120) NOT NULL,
        Direccion         NVARCHAR(200) NOT NULL,
        Ciudad            NVARCHAR(60)  NOT NULL,
        Latitud           DECIMAL(10,6) NOT NULL,
        Longitud          DECIMAL(10,6) NOT NULL,
        Horario           VARCHAR(60)   NOT NULL DEFAULT '7:00 am - 10:00 pm',
        CostoEnvio        DECIMAL(10,2) NOT NULL DEFAULT 2.50,
        RecepcionActiva   BIT           NOT NULL DEFAULT 1,
        MotivoPausa       NVARCHAR(160) NULL
    );
END;
GO

-- 2. Tabla de Usuarios (Clientes, Operarios, Administradores y Jefes de Zona)
IF OBJECT_ID('dbo.Usuarios', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Usuarios (
        IdUsuario         INT IDENTITY(1,1) PRIMARY KEY,
        Telefono          VARCHAR(15)   NOT NULL UNIQUE,
        Dni               VARCHAR(12)   NULL,
        NombreCompleto    NVARCHAR(140) NOT NULL,
        PasswordHash      NVARCHAR(255) NOT NULL,
        Rol               VARCHAR(30)   NOT NULL DEFAULT 'Cliente',
        DireccionActual   NVARCHAR(220) NULL,
        IdSedeAsignada    INT           NULL REFERENCES dbo.Sedes_Mass(IdSede),
        FechaRegistro     DATETIME2     NOT NULL DEFAULT SYSDATETIME()
    );
END;
GO

-- 3. Tabla de Categorías
IF OBJECT_ID('dbo.Categorias', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Categorias (
        IdCategoria       INT IDENTITY(1,1) PRIMARY KEY,
        Nombre            NVARCHAR(80)  NOT NULL UNIQUE,
        OrdenVisual       INT           NOT NULL DEFAULT 0
    );
END;
GO

-- 4. Tabla de Productos (Marcas propias Bell's, Mass, Boreal, Hoja Redonda)
IF OBJECT_ID('dbo.Productos', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Productos (
        IdProducto        INT IDENTITY(1,1) PRIMARY KEY,
        Sku               VARCHAR(30)   NOT NULL UNIQUE,
        Nombre            NVARCHAR(160) NOT NULL,
        Marca             NVARCHAR(60)  NOT NULL,
        IdCategoria       INT           NOT NULL REFERENCES dbo.Categorias(IdCategoria),
        PrecioVenta       DECIMAL(10,2) NOT NULL,
        PrecioRegular     DECIMAL(10,2) NOT NULL,
        UnidadMedida      NVARCHAR(50)  NOT NULL,
        UrlImagen         NVARCHAR(400) NULL
    );
END;
GO

-- 5. Tabla de Inventario Independizado por Sede
IF OBJECT_ID('dbo.Inventario_Sede', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Inventario_Sede (
        IdSede            INT      NOT NULL REFERENCES dbo.Sedes_Mass(IdSede),
        IdProducto        INT      NOT NULL REFERENCES dbo.Productos(IdProducto),
        StockActual       INT      NOT NULL CHECK (StockActual >= 0),
        UltimaReposicion  DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        CONSTRAINT PK_Inventario_Sede PRIMARY KEY (IdSede, IdProducto)
    );
END;
GO

-- 6. Tabla Cabecera de Pedidos
IF OBJECT_ID('dbo.Pedidos', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Pedidos (
        IdPedido          INT IDENTITY(105,1) PRIMARY KEY,
        IdUsuario         INT           NOT NULL REFERENCES dbo.Usuarios(IdUsuario),
        IdSede            INT           NOT NULL REFERENCES dbo.Sedes_Mass(IdSede),
        Modalidad         VARCHAR(25)   NOT NULL, -- 'Recojo en Tienda' | 'Delivery Express'
        Prioridad         VARCHAR(15)   NOT NULL DEFAULT 'ALTA',
        MetodoPago        VARCHAR(25)   NOT NULL, -- 'Yape' | 'Plin' | 'Tarjeta'
        DireccionEntrega  NVARCHAR(250) NOT NULL,
        Subtotal          DECIMAL(10,2) NOT NULL,
        CostoEnvio        DECIMAL(10,2) NOT NULL DEFAULT 0.00,
        Total             DECIMAL(10,2) NOT NULL,
        CodigoPin         CHAR(4)       NOT NULL,
        Estado            VARCHAR(25)   NOT NULL DEFAULT 'PENDIENTE',
        FechaCreacion     DATETIME2     NOT NULL DEFAULT SYSDATETIME(),
        FechaEntrega      DATETIME2     NULL
    );
END;
GO

-- 7. Tabla Detalle de Pedido
IF OBJECT_ID('dbo.Detalle_Pedido', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Detalle_Pedido (
        IdDetalle         INT IDENTITY(1,1) PRIMARY KEY,
        IdPedido          INT           NOT NULL REFERENCES dbo.Pedidos(IdPedido) ON DELETE CASCADE,
        IdProducto        INT           NOT NULL REFERENCES dbo.Productos(IdProducto),
        Cantidad          INT           NOT NULL CHECK (Cantidad > 0),
        PrecioUnitario    DECIMAL(10,2) NOT NULL,
        SubtotalLinea     DECIMAL(10,2) NOT NULL,
        Recolectado       BIT           NOT NULL DEFAULT 0
    );
END;
GO

-- 8. Tabla de Comprobantes Electrónicos (Formato SEE Sandbox)
IF OBJECT_ID('dbo.Comprobantes_Pago', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Comprobantes_Pago (
        IdComprobante     INT IDENTITY(1,1) PRIMARY KEY,
        IdPedido          INT           NOT NULL UNIQUE REFERENCES dbo.Pedidos(IdPedido),
        TipoComprobante   VARCHAR(30)   NOT NULL DEFAULT 'BOLETA ELECTRONICA',
        SerieNumero       VARCHAR(20)   NOT NULL UNIQUE,
        CodigoOperacion   VARCHAR(25)   NOT NULL,
        MontoTotal        DECIMAL(10,2) NOT NULL,
        EstadoSunat       VARCHAR(25)   NOT NULL DEFAULT 'ACEPTADO_SANDBOX',
        FechaEmision      DATETIME2     NOT NULL DEFAULT SYSDATETIME()
    );
END;
GO

-- =============================================================================
-- PROCEDIMIENTO ALMACENADO 1: Registro de Pedido con Bloqueo ACID (ROWLOCK)
-- =============================================================================
CREATE OR ALTER PROCEDURE dbo.sp_RegistrarPedidoConStock
    @IdUsuario     INT,
    @IdSede        INT,
    @Modalidad     VARCHAR(25),
    @MetodoPago    VARCHAR(25),
    @Direccion     NVARCHAR(250),
    @ItemsJson     NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @Subtotal    DECIMAL(10,2) = 0;
    DECLARE @CostoEnvio  DECIMAL(10,2) = CASE WHEN @Modalidad = 'Delivery Express' THEN 2.50 ELSE 0.00 END;
    DECLARE @Total       DECIMAL(10,2) = 0;
    DECLARE @CodigoPin   CHAR(4)       = RIGHT('0000' + CAST(ABS(CHECKSUM(NEWID())) % 10000 AS VARCHAR(4)), 4);
    DECLARE @IdPedido    INT;
    DECLARE @SerieNumero VARCHAR(20);
    DECLARE @CodOp       VARCHAR(25);

    BEGIN TRY
        BEGIN TRANSACTION;

        IF EXISTS (SELECT 1 FROM dbo.Sedes_Mass WHERE IdSede = @IdSede AND RecepcionActiva = 0)
            THROW 50000, 'La sede seleccionada tiene pausada temporalmente la recepcion de pedidos.', 1;

        IF EXISTS (
            SELECT 1
            FROM OPENJSON(@ItemsJson) WITH (IdProducto INT, Cantidad INT) j
            LEFT JOIN dbo.Inventario_Sede inv WITH (UPDLOCK, ROWLOCK)
                ON inv.IdSede = @IdSede AND inv.IdProducto = j.IdProducto
            WHERE inv.StockActual IS NULL OR inv.StockActual < j.Cantidad
        )
            THROW 50001, 'Stock insuficiente en la sede Tiendas Mass seleccionada.', 1;

        SELECT @Subtotal = SUM(p.PrecioVenta * j.Cantidad)
        FROM OPENJSON(@ItemsJson) WITH (IdProducto INT, Cantidad INT) j
        INNER JOIN dbo.Productos p ON p.IdProducto = j.IdProducto;

        SET @Total = ISNULL(@Subtotal, 0) + @CostoEnvio;

        UPDATE inv
        SET inv.StockActual = inv.StockActual - j.Cantidad
        FROM dbo.Inventario_Sede inv
        INNER JOIN OPENJSON(@ItemsJson) WITH (IdProducto INT, Cantidad INT) j
            ON inv.IdProducto = j.IdProducto
        WHERE inv.IdSede = @IdSede;

        INSERT INTO dbo.Pedidos (
            IdUsuario, IdSede, Modalidad, MetodoPago, DireccionEntrega,
            Subtotal, CostoEnvio, Total, CodigoPin, Estado, FechaCreacion
        )
        VALUES (
            @IdUsuario, @IdSede, @Modalidad, @MetodoPago, @Direccion,
            @Subtotal, @CostoEnvio, @Total, @CodigoPin, 'PENDIENTE', SYSDATETIME()
        );

        SET @IdPedido = SCOPE_IDENTITY();

        INSERT INTO dbo.Detalle_Pedido (IdPedido, IdProducto, Cantidad, PrecioUnitario, SubtotalLinea)
        SELECT @IdPedido, p.IdProducto, j.Cantidad, p.PrecioVenta, (p.PrecioVenta * j.Cantidad)
        FROM OPENJSON(@ItemsJson) WITH (IdProducto INT, Cantidad INT) j
        INNER JOIN dbo.Productos p ON p.IdProducto = j.IdProducto;

        SET @SerieNumero = 'B001-' + RIGHT('000000' + CAST(@IdPedido AS VARCHAR(6)), 6);
        SET @CodOp = LEFT(UPPER(@MetodoPago), 2) + '-' + RIGHT('000000' + CAST(ABS(CHECKSUM(NEWID())) % 1000000 AS VARCHAR(6)), 6);

        INSERT INTO dbo.Comprobantes_Pago (IdPedido, SerieNumero, CodigoOperacion, MontoTotal)
        VALUES (@IdPedido, @SerieNumero, @CodOp, @Total);

        COMMIT TRANSACTION;

        SELECT @IdPedido AS IdPedido, @CodigoPin AS CodigoPin, @SerieNumero AS Comprobante,
               @CodOp AS CodigoOperacion, @Total AS Total;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- =============================================================================
-- PROCEDIMIENTO ALMACENADO 2: Validación de Entrega con PIN de 4 Dígitos
-- =============================================================================
CREATE OR ALTER PROCEDURE dbo.sp_EntregarPedidoConPin
    @IdPedido   INT,
    @CodigoPin  CHAR(4)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Pedidos WHERE IdPedido = @IdPedido AND CodigoPin = @CodigoPin)
        THROW 50002, 'Codigo PIN de 4 digitos incorrecto para la orden indicada.', 1;

    UPDATE dbo.Pedidos
    SET Estado = 'FINALIZADO',
        FechaEntrega = SYSDATETIME()
    WHERE IdPedido = @IdPedido AND CodigoPin = @CodigoPin;

    SELECT IdPedido, Estado, FechaEntrega FROM dbo.Pedidos WHERE IdPedido = @IdPedido;
END;
GO
