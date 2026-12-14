# Pulse Market — Tablero Financiero

Primera versión (MVP) de un tablero de mercado financiero pensado para ofrecer **cotizaciones en vivo y noticias financieras relevantes en un solo vistazo**, con diseño minimalista y experiencia dedicada tanto en escritorio como en dispositivos móviles.

---

## Propuesta de valor para el cliente

Ante un brief abierto (*"un lugar donde ver cotizaciones de mercado y noticias financieras relevantes en un solo vistazo"*), **Pulse Market** propone ir más allá de mostrar dos listas separadas:

- **Cotizaciones y noticias conectadas en tiempo real:** seleccionar un activo en la tabla o hacer clic en un ticker dentro de una noticia sincroniza el gráfico histórico y el filtro contextual de noticias.
- **Análisis de sentimiento integrado:** clasifica noticias en *Positivo*, *Negativo* o *Neutral* usando el `sentiment_score` provisto por Marketaux.
- **Doble modo de lectura y estética minimalista:** selector entre vista **Terminal** (paneles compactos agrupados por clase de activo: Índices/ETFs, Acciones, Cripto y Divisas) y vista **Ejecutiva** (tarjetas macro + lista unificada), con tema **Oscuro / Claro**.
- **Transparencia de frescura de datos:** distingue claramente la **hora de recepción de la API** (con toggle `Auto` que pausa automáticamente el polling cuando la pestaña pasa a segundo plano) de la **hora real de cotización del mercado** convertida a la zona horaria local del usuario y su estado (*En rueda* / *Mercado cerrado*).
- **Estados explícitos y aviso legal:** *Skeleton loaders* en carga inicial, estados explícitos de error con botón **Reintentar**, avisos limpios en español sin exponer errores técnicos, estados vacíos claros y disclaimer informativo en el pie de página.

---

## Stack y decisiones de arquitectura

- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript.
- **Backend-for-Frontend (Route Handlers):** todas las consultas a **Twelve Data** (`/api/market/quotes`, `/api/market/series`, `/api/market/search`) y **Marketaux** (`/api/news`) pasan por el servidor de Next.js para:
  - Mantener las API keys fuera del navegador.
  - Evitar bloqueos de CORS.
  - Implementar **caché en memoria con TTL** (`src/lib/cache.ts`) y fallback seguro ante límites de cuota gratuitos (*Twelve Data:* 8 créditos/min y 800/día; *Marketaux:* 100 requests/día).
- **Gráficos SVG nativos sin dependencias pesadas:** tanto `PriceChart` (área interactiva con gradiente y scrubbing) como `Sparkline` se renderizan con SVG vectorial + CSS custom properties.
- **Estilos modulares:** paleta y tokens globales centralizados en `src/app/globals.css`, con estilos encapsulados por componente mediante **CSS Modules** (`*.module.css`).
- **Experiencia Mobile dedicada:** en pantallas menores a `1024px`, la interfaz cambia a una navegación inferior tipo app (*Mercado*, *Gráfico*, *Noticias*) con gráfico táctil interactivo y drawers compactos.
- **Persistencia preparada para usuarios:** las preferencias (`symbols`, `favorites`, tema, vista, auto-actualización) se abstraen en `src/lib/preferences.ts` (hoy en `localStorage`, lista para sincronizarse con Supabase por usuario).
- **Tests automatizados (`Vitest`):** suite en `src/lib/__tests__/` cubriendo formateo de precios/fechas/zonas horarias, caché TTL y degradación ante límites `429`/`402` de Twelve Data y Marketaux.

---

## Estructura del proyecto

```text
src/
├── app/
│   ├── api/
│   │   ├── market/
│   │   │   ├── quotes/route.ts   # Cotizaciones batch (Twelve Data)
│   │   │   ├── series/route.ts   # Series históricas por temporalidad
│   │   │   └── search/route.ts   # Búsqueda de instrumentos
│   │   └── news/route.ts         # Noticias y sentimiento (Marketaux)
│   ├── globals.css               # Variables globales de paleta y base
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── MarketDashboard.tsx       # Orquestador desktop + mobile
│   ├── PriceChart.tsx            # Gráfico SVG interactivo + métricas
│   ├── QuotePanels.tsx           # Paneles Terminal / Ejecutiva + tick flash
│   ├── NewsPanel.tsx             # Feed editorial contextual + destacados
│   ├── Sparkline.tsx             # Mini tendencia SVG
│   ├── Skeleton.tsx              # Placeholder animado reutilizable
│   └── *.module.css              # Estilos divididos por componente
├── lib/
│   ├── __tests__/                # Suite automatizada en Vitest
│   ├── twelvedata.ts             # Adaptador Twelve Data + caché
│   ├── marketaux.ts              # Adaptador Marketaux + caché
│   ├── cache.ts                  # Caché TTL en servidor
│   ├── preferences.ts            # Persistencia desacoplada de preferencias
│   ├── symbols.ts                # Universo inicial y catálogo de activos
│   ├── format.ts                 # Formateo numérico y zonas horarias
│   └── demo-data.ts              # Fallback automático en modo demo
└── types/
    └── market.ts                 # Tipos compartidos
```

---

## Cómo ejecutarlo localmente

1. Instalar dependencias:
   ```bash
   npm install
   ```

2. Configurar las variables de entorno copiando `.env.example` a `.env.local`:
   ```env
   TWELVEDATA_API_KEY=tu_api_key_de_twelvedata
   MARKETAUX_API_KEY=tu_api_token_de_marketaux
   ```
   *(Si las variables quedan vacías, el tablero inicia automáticamente en Modo Demo interactivo).*

3. Levantar el servidor de desarrollo:
   ```bash
   npm run dev
   ```
   Abrir [http://localhost:3000](http://localhost:3000).

4. Ejecutar tests automatizados:
   ```bash
   npm test
   ```

5. Build de producción:
   ```bash
   npm run build
   npm start
   ```

---

## Próximos pasos propuestos (Roadmap v2)

- **Autenticación y perfiles con Supabase:** login de usuarios y sincronización de watchlist, favoritos y preferencias de visualización en base de datos.
- **Alertas y resúmenes por email con Resend:** alertas de variación de precio por activo y resumen diario de apertura/cierre.
- **Streaming vía WebSockets:** migración del polling HTTP a WebSockets en planes pagos de datos de mercado para actualización sub-segundo.
- **Seguimiento de cartera:** registro opcional de tenencias para calcular valuación y rendimiento diario del usuario.
