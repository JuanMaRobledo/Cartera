# Cartera

> Repositorio principal de **JMR · Centro financiero**. Su portada reúne
> Cartera, Modelo JMR y Presupuesto personal. Consulta el
> [mapa de repositorios](ECOSISTEMA.md).

Aplicación web para el seguimiento de una cartera de inversiones personal con
posiciones en **múltiples monedas**, que calcula la **rentabilidad real**
separando cuánto de la ganancia viene del desempeño del activo y cuánto del
movimiento del tipo de cambio.

## Funcionalidad

- **Multi-moneda**: cada activo cotiza en su propia moneda; todo se convierte
  a una moneda base configurable usando el tipo de cambio vigente en la fecha
  de cada operación.
- **Promediación de costos**: costo promedio ponderado por activo (no FIFO),
  recalculado en cada compra.
- **Costo del cambio de moneda**: las transacciones de tipo "Cambio de
  moneda" registran el monto exacto que entra y sale en cada moneda, para
  capturar el spread/comisión bancaria real de ese día (no solo el tipo de
  cambio de mercado).
- **Comisiones**: se suman al costo en compras y se descuentan del producido
  en ventas y dividendos.
- **Ganancias y pérdidas realizadas y no realizadas**, con la descomposición
  clave: para cada venta y para cada posición abierta se separa
  - cuánto es **desempeño del activo** en su propia moneda, y
  - cuánto es **efecto del tipo de cambio** sobre el capital invertido.
  Esto funciona tanto para posiciones largas como para **ventas en corto**
  (cantidad negativa): el motor detecta automáticamente cuándo una venta
  cierra una posición larga existente, cuándo abre una posición corta nueva,
  y cuándo una compra cierra un corto o cruza a largo, sin necesidad de
  marcar las filas como "short"/"cover" (alcanza con Buy/Sell normales, como
  las exportan los brokers).
- **Dividendos e intereses**, netos de comisión/retención.
- **Efectivo multi-moneda**: ledger simple de depósitos, retiros, compras,
  ventas, dividendos, intereses, comisiones y cambios de moneda.
- **Actualización de precios en tiempo real**: el botón "Actualizar precios"
  del panel consulta Yahoo Finance para todos los activos cargados (acciones
  y ETFs de EE.UU., cripto, y acciones/CDIs de la Bolsa de Colombia) y guarda
  un `PriceSnapshot` del día. Los activos para los que no hay dato (ticker no
  listado en Yahoo Finance) se muestran al final del resultado para cargar el
  precio a mano en Activos.
- **TRM del día**: en Tipos de cambio, el botón "Obtener TRM del día" trae la
  Tasa Representativa del Mercado (el tipo de cambio oficial USD/COP que
  certifica la Superintendencia Financiera) desde el portal de datos abiertos
  del gobierno colombiano y carga el `FxRate` de hoy automáticamente — para
  moneda base USD actualiza COP, y para moneda base COP actualiza USD. Con
  cualquier otra moneda base no hay nada que actualizar (haría falta una tasa
  cruzada) y el botón lo indica en vez de cargar algo incorrecto.
- **Histórico de TRM**: para importar transacciones viejas en COP hace falta
  el tipo de cambio de esa época, no el de hoy — el formulario "Histórico de
  TRM" (misma página) trae, para un rango de fechas, una fila de `FxRate` por
  cada día en que la TRM cambió de valor, así cualquier fecha del rango queda
  cubierta.
- **Importación de archivos de broker** (`/importar`): subís el "Transaction
  History" o el "Activity Statement" de Interactive Brokers exportados como
  CSV, un portafolio con columnas de efectivo/operaciones, un historial de
  órdenes de un bróker colombiano, o un CSV con la plantilla propia de
  Cartera, y la app arma una vista previa de las transacciones antes de
  cargarlas. Antes de importar compara cada fila contra las transacciones ya
  cargadas en la cuenta elegida y marca como **posible duplicado** las que
  coinciden exactamente en tipo, activo, fecha, cantidad, precio y monto —
  útil cuando volvés a exportar un rango de fechas que ya habías subido. Esta
  detección es por coincidencia exacta: un mismo archivo re-agregado o
  redondeado distinto por otro tracker (por ejemplo, dos lotes de una compra
  fusionados en una sola fila, o un precio redondeado a otro decimal) **no**
  se detecta como duplicado aunque lo sea — si sospechás que un archivo
  representa las mismas operaciones que ya cargaste desde el reporte oficial
  del broker, no lo importes, o revisá fila por fila antes de confirmar.
- **Buscador de acciones/ETFs** (en Activos): lista de referencia con los
  tickers más comunes de EE.UU. y de la Bolsa de Colombia (BVC) para
  autocompletar nombre, mercado y moneda al dar de alta un activo — no es
  exhaustiva, así que lo que no aparezca se carga a mano como siempre. El
  campo "mercado" (`exchange`) de un activo es lo que decide si el precio en
  tiempo real se busca como acción de EE.UU./cripto o como acción/CDI de la
  BVC (sufijo `.CL` en Yahoo Finance) — si un activo colombiano quedó sin
  mercado asignado, la actualización de precios no va a encontrarlo.
- **Gráficos**: el panel muestra la descomposición retorno total/desempeño
  del activo/efecto cambiario como gráfico de barras, y la composición de la
  cartera por tipo de activo como dona; Tipos de cambio grafica el histórico
  de TRM. Usan `recharts`, componentes reutilizables en `src/components/charts/`.
- **Peso y retorno % por posición**: la tabla de posiciones muestra qué
  porcentaje de la cartera representa cada activo (`% Cartera`, sobre el
  valor de mercado total) y su retorno % (`Retorno %`), calculado sobre todo
  el capital que se puso alguna vez en ese activo — así una posición ya
  cerrada también tiene un retorno % con sentido, no solo el saldo en $.
- **Retorno % por moneda**: además del retorno % de toda la cartera, se
  separa el retorno propio de cada moneda (p. ej. "en USD" y "en COP")
  usando el desempeño en moneda local de cada grupo de activos, sin el
  efecto cambiario — para responder "¿cómo les fue a mis dólares en dólares,
  y a mis pesos en pesos?" por separado.
- **Efecto USD/COP por lote**: para las posiciones compradas en dólares, la
  app toma la TRM vigente en la fecha de cada compra, calcula una TRM promedio
  ponderada para el costo que sigue abierto y la compara con la TRM actual.
  Muestra en COP la ganancia o pérdida atribuible exclusivamente al dólar,
  separada del desempeño de la acción. Si falta parte del histórico, no estima
  silenciosamente: marca la posición como incompleta y remite a cargar la TRM.
- **Selección interactiva**: permite combinar uno o varios brókers y activos,
  filtrar por moneda o tipo, y recalcular en tiempo real los totales y gráficos.
- **Vista flexible USD/COP**: cualquier grupo seleccionado puede verse
  consolidado en dólares, en pesos o con cada activo en su moneda original.
- **Rentabilidad anualizada (XIRR)**: usa las fechas reales de compras, ventas,
  dividendos, comisiones y la valoración actual; también muestra el retorno
  total del grupo y de cada activo seleccionado.
- **Columnas personalizables**: el botón "Columnas" de la tabla de
  posiciones deja tildar o destildar qué columnas mostrar (cantidad, costo
  promedio, comisiones, dividendos, retorno %, etc.); la elección se guarda
  en el navegador (`localStorage`) para la próxima visita.
- **Editar transacciones**: además de crear y borrar, cada fila de
  "Transacciones" tiene un link "Editar" que abre el mismo formulario de alta
  precargado con los valores existentes (comisión incluida) y guarda los
  cambios con `PATCH /api/transactions/:id`.
- **Usuario y contraseña de acceso**: toda la app (páginas y API, salvo
  `/api/cron/*` que usa su propio `CRON_SECRET` y `/api/export`, que además
  de la sesión acepta `EXPORT_TOKEN`) queda detrás de las
  credenciales definidas en `APP_USERNAME` y `APP_PASSWORD`. Si no se define
  `APP_USERNAME`, se usa `juan0804`. Sin `APP_PASSWORD`
  configurada la app queda abierta solo en desarrollo local; en producción
  responde 503. El gatekeeper vive en
  `src/proxy.ts` (Proxy/Middleware de Next.js) y la sesión es una cookie
  `HttpOnly` con el hash de la contraseña, nunca la contraseña en texto
  plano.
- **Entrar con Google (opcional)**: con `GOOGLE_CLIENT_ID` y
  `GOOGLE_ALLOWED_EMAILS` configuradas, el ingreso muestra el botón de Google y
  solo deja pasar esos correos, separados por comas (`src/lib/googleLogin.ts` verifica
  la firma del token). El usuario y la contraseña siguen funcionando.
- **Exportar toda la cartera**: el botón "Exportar cartera" del panel
  descarga un JSON completo (cuentas, activos, posiciones abiertas y
  cerradas, posiciones por cuenta con costo promedio y fecha de la primera
  compra de la posición vigente, efectivo, resumen, tipos de cambio y todas
  las transacciones) y CSV de posiciones y de transacciones. La ruta es
  `GET /api/export` (`?format=csv&table=positions|transactions`,
  `&download=1` para descargar). Es de solo lectura y acepta la sesión
  normal o `Authorization: Bearer $EXPORT_TOKEN`, para que un script (por
  ejemplo la valoración de JMR) lea las posiciones sin usuario ni
  contraseña. Sin `EXPORT_TOKEN` (o con menos de 32 caracteres) el acceso
  por token queda deshabilitado.
- **Acceso único a las tres aplicaciones**: desde esta portada se emite un
  código de 45 segundos, de un solo uso, para Modelo JMR o Presupuesto. La
  aplicación de destino lo verifica en `/api/sso/verify` y crea su propia
  sesión privada. Un enlace directo al destino regresa a este mismo login y
  vuelve a la página solicitada. `APP_USERNAME` y `APP_PASSWORD` de Cartera
  definen las credenciales de ingreso; Modelo y Presupuesto solo necesitan
  su `APP_PASSWORD` local para firmar sesiones (puede ser distinto).
  Presupuesto sigue solicitando autorización de Google para leer Sheets.
- **Freno a fuerza bruta en el login**: `/api/login` cuenta los intentos
  fallidos por IP en la tabla `LoginAttempt` (Postgres, porque serverless no
  tiene memoria compartida entre invocaciones). Los primeros 5 intentos son
  libres; de ahí en más cada fallo duplica el bloqueo (30s, 60s, 120s… hasta
  un tope de 1 hora), y se resetea al loguearse bien. `src/lib/loginRateLimit.ts`.
- **Aplicación instalable (PWA)**: desde la portada se puede instalar JMR en
  Android, iPhone, iPad y computadores compatibles. Al abrirla desde la
  pantalla de inicio funciona en modo independiente, conserva el acceso con
  usuario y contraseña y muestra una pantalla neutra cuando no hay conexión.
  Por seguridad, el service worker no guarda las páginas autenticadas ni las
  respuestas de la API con información financiera.
- **Historial de patrimonio neto**: cada actualización de precios (manual o
  por el cron diario) guarda una foto de mercado + efectivo − deuda del día
  en `NetWorthSnapshot`, y `/cartera` la grafica como serie de tiempo — para
  ver la evolución real, no solo el número de hoy.
- **Reporte en PDF**: el botón "Descargar PDF" de `/cartera` genera un PDF de
  verdad en el servidor (con `@react-pdf/renderer`, vía `GET
  /api/portfolio/pdf`, respeta el filtro de cuenta activo) con formato fijo
  — resumen, retorno % por moneda y la tabla de posiciones abiertas — en vez
  de depender del diálogo de impresión del navegador.

El motor de cálculo está en `src/lib/portfolio.ts` y tiene tests unitarios en
`src/lib/portfolio.test.ts` que documentan y verifican la lógica (costo
promedio, descomposición local vs. FX, dividendos, TIR).

## Modelo de datos

- **Currency**: monedas conocidas por la app (código ISO, nombre, símbolo).
- **Account**: cuentas/brokers donde están las inversiones.
- **Asset**: activos (acción, ETF, bono, cripto, fondo…) con su moneda de
  cotización.
- **Transaction**: el registro central — compra, venta, dividendo, interés,
  comisión, depósito, retiro o cambio de moneda. Cada una guarda el tipo de
  cambio a moneda base vigente ese día (`fxRateToBase`).
- **FxRate**: tipos de cambio históricos por moneda y fecha (se cargan a
  mano; se usan también para autocompletar `fxRateToBase` al cargar una
  transacción si no se especifica).
- **PriceSnapshot**: precios de mercado de cada activo, para valuar las
  posiciones abiertas.

## Desplegarla en internet (Vercel + Neon, gratis)

La forma recomendada de usarla sin instalar nada es publicarla con un link
fijo:

1. **Base de datos** — creá una cuenta gratis en [neon.tech](https://neon.tech),
   creá un proyecto y copiá el "Connection string" (Postgres).
2. **Hosting** — creá una cuenta gratis en [vercel.com](https://vercel.com)
   (podés entrar con tu cuenta de GitHub), hacé **Add New → Project** e
   importá el repositorio `JuanMaRobledo/Cartera`.
3. En el paso de configuración del proyecto, abrí **Environment Variables**
   y agregá:
   - `DATABASE_URL` con el connection string de Neon del paso 1.
   - `CRON_SECRET` con cualquier contraseña larga que inventes (protege el
     endpoint de actualización automática diaria para que no lo pueda llamar
     cualquiera desde internet).
   - `APP_USERNAME` con el usuario que vas a usar para entrar (si se omite,
     será `JuanMaRobledo`).
   - `APP_PASSWORD` con la contraseña que vas a usar para entrar a la app.
     En producción es obligatoria: si falta, el servidor responde 503.
   - `EXPORT_TOKEN` (opcional) con un token largo (`openssl rand -hex 32`)
     si querés leer la cartera desde scripts con `GET /api/export`.
4. Hacé clic en **Deploy**. Vercel instala las dependencias, crea las
   tablas en la base (`prisma db push`, corre solo como parte del build) y
   compila la app. Al terminar te da una URL fija
   (`https://cartera-tu-usuario.vercel.app`) — esa es tu app. Para
   encontrarla de nuevo más adelante: [vercel.com/dashboard](https://vercel.com/dashboard)
   → tu proyecto → botón "Visit".
5. Cada vez que se sube un cambio a la rama `main` del repositorio, Vercel
   vuelve a desplegar automáticamente.
6. **Actualización automática diaria**: `vercel.json` ya define un cron
   (gratis en el plan Hobby) que llama a `/api/cron/daily-refresh` una vez
   por día — actualiza precios y la TRM sin que tengas que apretar ningún
   botón. Se activa solo al desplegar; no hace falta configurar nada más
   que el `CRON_SECRET` del paso 3.

Los datos quedan en Neon (en la nube), así que persisten entre despliegues y
accedés desde cualquier dispositivo con esa URL.

## Instalar en el celular

- **Android (Chrome)**: inicia sesión, abre la portada y pulsa **Instalar app**.
  Si el botón del navegador no aparece todavía, usa el menú de Chrome y elige
  **Instalar aplicación** o **Añadir a pantalla principal**.
- **iPhone o iPad (Safari)**: inicia sesión, abre la portada, toca **Compartir**
  y selecciona **Añadir a pantalla de inicio**.

## Correrla en tu computadora

Requiere Node.js 20+ y una base Postgres (podés usar la misma de Neon, o
correr una local).

```bash
npm install
cp .env.example .env    # pegá tu DATABASE_URL de Postgres
npx prisma db push      # crea las tablas según el schema
npm run db:seed         # (opcional) carga datos de ejemplo
npm run dev             # http://localhost:3000
```

Otros comandos útiles:

```bash
npm run build   # build de producción
npm run lint    # ESLint
npm test        # tests del motor de cálculo (vitest)
```

## Flujo de uso sugerido

1. **Configuración**: elegí tu moneda base (la moneda en la que querés ver
   todo).
2. **Monedas**: agregá las monedas que usás (la base y cualquier otra en la
   que tengas activos o efectivo).
3. **Tipos de cambio**: cargá el tipo de cambio de cada moneda extranjera
   para las fechas relevantes (al menos uno reciente, para valuar la
   cartera hoy).
4. **Cuentas**: creá tus cuentas/brokers.
5. **Activos**: cargá los activos que operás, indicando en qué moneda
   cotizan.
6. **Transacciones**: cargá depósitos, compras, ventas, dividendos,
   comisiones y cambios de moneda a medida que ocurren.
7. **Activos → cargar precio actual**: mantené actualizado el precio de
   mercado de cada activo para ver la ganancia no realizada.
8. **Panel**: ahí ves el valor total, el retorno total y su descomposición
   entre desempeño del activo y efecto cambiario, por posición y a nivel de
   toda la cartera. El selector "Ver" arriba de la página cambia entre la
   cartera completa (posiciones agrupadas por activo en todas las cuentas,
   con un solo costo promedio ponderado) y una cuenta puntual (mismo activo
   en dos brokers distintos, cada uno con su propio costo promedio) — útil
   para comparar, por ejemplo, el mismo ticker comprado en IBKR y en Hapi.

## Importar desde un broker

En `/importar` podés subir un CSV en lugar de cargar transacciones a mano:

- **Interactive Brokers (recomendado)**: descargá el reporte **"Transaction
  History"** (Reportes → Historial de transacciones), eligiendo el rango de
  fechas que quieras importar. Es el formato más confiable: usa una única
  tabla y la columna "Transaction Type" queda en inglés (Dividend, Buy,
  Sell, Foreign Tax Withholding…) sin importar el idioma configurado en tu
  cuenta.
- **Interactive Brokers (alternativa)**: el "Activity Statement" (Reportes →
  Statements → Activity) también funciona si tu cuenta está en inglés y el
  statement incluye las secciones Trades, Dividends, Withholding Tax,
  Deposits & Withdrawals, Interest y Fees (si armaste un statement solo con
  resúmenes de NAV/posiciones, no va a tener nada para importar).
- **Portafolios con columnas de efectivo/operaciones** (Symbol, Trade Date,
  Purchase Price, Quantity, Commission, Transaction Type, con `$$CASH_TX`
  para depósitos/retiros/comisiones): se detecta automáticamente. No trae
  columna de moneda, así que se asume USD para todas las filas.
- **Historial de órdenes de un bróker colombiano** (columnas en español:
  Fecha y hora, Símbolo de la acción, Tipo de orden, Estado, Acciones
  completadas…): solo se importan las órdenes con Estado "Aprobado"; en una
  ejecución parcial se toma la cantidad efectivamente ejecutada. Se asume
  COP para todas las filas (no trae columna de moneda).
- **Otros brokers**: usá la [plantilla CSV de Cartera](public/plantilla-cartera.csv)
  (columnas `type,date,ticker,quantity,price,currency,amount,commission,notes`)
  y completala con tus movimientos.

El formato se detecta automáticamente (o lo podés forzar). Antes de importar
nada se muestra una vista previa fila por fila: activos y monedas nuevos
quedan marcados, y las filas que no se pueden resolver (por ejemplo, una
moneda sin tipo de cambio cargado todavía, o un tipo de transacción que
todavía no reconocemos) aparecen deshabilitadas con el motivo, para que las
completes en Tipos de cambio o Activos y subas el archivo de nuevo. Solo se
importan las filas que dejás tildadas.

La lógica de parseo vive en `src/lib/imports/`: `ibkr.ts` (Activity
Statement), `ibkrTransactionHistory.ts` (Transaction History),
`yahooPortfolio.ts` (portafolio con `$$CASH_TX`), `coBrokerOrders.ts`
(historial de órdenes en español) y `generic.ts` (plantilla propia), cada
uno con sus tests en `*.test.ts`.

### Bandeja de movimientos pendientes (opcional)

Si configurás `MOVIMIENTOS_REPO` y `MOVIMIENTOS_GITHUB_TOKEN` (ver `.env.example`),
arriba de **Importar** aparece una lista con los CSV que haya en la carpeta
`pendientes/` de un repositorio **privado** de GitHub. Al apretar **Revisar**,
el archivo se carga como vista previa igual que si lo subieras a mano: nada
entra a la cartera hasta que tildes las filas y apretes Importar. Después de
importar, el archivo queda marcado como importado (si el archivo cambia en el
repo, vuelve a aparecer como pendiente).

El token debe ser *fine-grained*, limitado a ese único repositorio y con
permiso de solo lectura en *Contents*: la app nunca escribe ahí. Los
movimientos viven en el repo privado y en la base, nunca en este repositorio.

## Cuentas sin archivo de broker: fiducuenta, cripto, fondos

No todas las cuentas tienen un CSV para importar. Estas se cargan como una
cuenta más, con transacciones manuales:

- **Fiducuenta (u otra cuenta de liquidez con rentabilidad)**: creála como
  una `Account` normal. Cada ingreso de dinero es un `DEPOSIT`, cada retiro
  un `WITHDRAWAL`, y el rendimiento que va pagando la fiduciaria se carga
  periódicamente como `INTEREST` (mismo tratamiento que un interés
  bancario). No hace falta ningún cambio en el motor de cálculo: el ledger
  de efectivo ya sigue el saldo correctamente combinando estos tres tipos de
  movimiento en la moneda de la cuenta (típicamente COP).
- **Cripto (por ejemplo BTC en Binance)**: se maneja como cualquier otro
  activo — `Asset` con `assetType = CRYPTO`, ticker en formato `BTC-USD`
  para que la actualización de precios en tiempo real lo resuelva contra
  Yahoo Finance, y transacciones `BUY`/`SELL` para cada operación. Los
  depósitos/retiros de la moneda de esa cuenta (USD o USDT) se cargan como
  `DEPOSIT`/`WITHDRAWAL` igual que en cualquier otra cuenta.
- **Fondo de inversión (por ejemplo un fondo local operado a través de
  Trii)**: se carga como un `Asset` más dentro de la cuenta del broker
  (`assetType = FUND`), con su propio ticker/nombre y moneda (COP). Las
  suscripciones y redenciones de unidades del fondo son `BUY`/`SELL` como
  cualquier otro activo; si el fondo no tiene ticker en Yahoo Finance (lo
  usual para fondos locales), el precio de la unidad se actualiza a mano en
  Activos con el valor de la unidad que publique la fiduciaria/administradora.

## Datos y persistencia

Los datos viven en una base **PostgreSQL** (ver `DATABASE_URL` en `.env` /
en las variables de entorno de Vercel). En producción (Neon) los datos
persisten automáticamente entre despliegues. Para respaldar tu cartera local
o de Neon, usá `pg_dump $DATABASE_URL > backup.sql`.
