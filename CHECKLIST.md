# Checklist: lo que pide el documento, punto por punto

✅ hecho · 🟡 parcial · ❌ falta

## 1. Definición de "terminado"

| # | Lo que piden | Estado | Dónde está |
|---|---|---|---|
| 1.1 | Inventario **live y mapeado**: productos, costo, precio, cantidad | ✅ | Paso 3 de ambos flujos + Dana aprueba y pasa a Live |
| 1.2 | **Cómo recibe órdenes**, confirmado | ✅ | Paso 4 |
| 1.3 | **Cómo regresa el tracking**, confirmado | ✅ | Paso 4 |
| 1.4 | Medir **minutos del supplier** en el flujo | ✅ | Reloj en la barra izquierda y tiempo total al final |
| 1.5 | **Cero idas y vueltas** después | ✅ | Todo se resuelve en el flujo; el review dice "no hay preguntas abiertas" |

## 2. Personas

| # | Persona: lo que necesita | Estado | Dónde está |
|---|---|---|---|
| 2.1 | **Reseller**: invitar, poner requisitos, ver estado, aprobar | ✅ | Lista de Dana, "Invite a supplier", "Review and approve" |
| 2.2 | **Marca chica** (Shopify, no técnica): lenguaje simple, sin IT | ✅ | Flujo Saltmarsh |
| 2.3 | **Distribuidor mediano** (IT + vendedor): mandar tareas al colega correcto, specs exactas | ✅ | Ridgeline: Marcus → Priya; tabla de campos y columnas exactas |
| 2.4 | **Distribuidor grande** (EDI): IDs exactos, tipos de documento, pasos de prueba | ✅ | Flujo EDI completo: IDs + vista del ISA, carpeta /in /out, 846 de prueba validado de verdad (con archivo corregido), intercambio 850 → 997/855/856/810, go-live T→P |

## 3. Métodos de conexión

| # | Método | Estado | Nota |
|---|---|---|---|
| 3.1 | **SFTP/CSV** completo: su servidor o uno de Flxpoint | ✅ | Ambas opciones |
| 3.2 | **Shopify** completo: instala la app | ✅ | |
| 3.3 | API | ✅ | Flujo completo: token (se muestra una vez, handoff a dev), push con errores reales, poll + acknowledge, tracking con error de SKU, go live |
| 3.4 | EDI | ✅ | Completo (bonus) |
| 3.5 | Mixed | ✅ | Un método por job con reglas (EDI no puede ser catálogo, tracking sigue a orders, etc.), opciones bloqueadas explican por qué, luego corre cada conexión en orden (p. ej. File → API) sin pedir pasos que no aplican. Incluye el ejemplo exacto del brief (inventario por API, tracking por CSV enviado por email, solo de contactos registrados). Dashboard muestra "Mixed (File + API)"; supplier live de ejemplo: Marlow Candle Co. |
| 3.6 | *Bonus:* construir API/EDI/Mixed completos | ✅ | API, EDI y Mixed completos |

## 4. Lo que el flujo debe manejar

| # | Lo que piden | Estado | Nota |
|---|---|---|---|
| 4.1 | Reseller invita y pone requisitos: **campos, frecuencia, envío** | ✅ | Y el flujo del supplier sí los usa (campos requeridos, chequeo de frecuencia, días de envío) |
| 4.2 | Supplier da **contactos** | ✅ | Bienvenida |
| 4.3 | Supplier da **datos de conexión** | ✅ | Shopify / servidor |
| 4.4 | Supplier da **feed de ejemplo** | ✅ | Archivo o lista de precios |
| 4.5 | Supplier da **envío** | ✅ | Paqueterías y días |
| 4.6 | Supplier da **política MAP** | ✅ | Shopify: leída de la nota; archivos: pregunta en la lista de arreglos |
| 4.7 | **Jobs**: importar catálogo, actualizar precio/cantidad, órdenes salen, tracking regresa | ✅ | Paso 5: tarjeta "The 4 jobs Coastline will run" con cómo/cuándo de cada uno y prueba de los 4; el drawer de Dana los muestra igual |
| 4.8 | **Mapeo auto-sugerido con preview** | ✅ | |
| 4.9 | Validación en lenguaje simple: **archivo malo, columnas faltantes, credenciales malas** | ✅ | Los tres |
| 4.10 | **Hand-offs** del supplier | ✅ | Ambos flujos |
| 4.11 | **Recordatorios** cuando el supplier se atora | ✅ | Botón "Send reminder" + recordatorios automáticos a los 2 días, visibles en la actividad de Summit ("Automatic reminder sent…") |
| 4.12 | **Vista de estado** del reseller | ✅ | Dashboard: KPIs, pipeline por etapa, atención, actividad, tabla con filtros |
| 4.13 | *Opcional:* paso de negocio (términos de pago, W-9, devoluciones) | ✅ | Tarjeta "Business details" en el paso 5: términos de pago (Net 30 estándar; pedir Net 45/60 llega marcado a Dana), W-9 (PDF o foto, rechaza otros archivos, nota de seguridad: nunca por email) y política de devoluciones. Dana lo ve en su review con "Asked for Net 45" y qué implica aprobar |

## 5. Fuera de alcance (solo cumplir la nota)

| # | Lo que piden | Estado |
|---|---|---|
| 5.1 | Todo simulado, sin APIs reales | ✅ |
| 5.2 | Señalar dónde importaría la seguridad (ej. credenciales por email) | ✅ Notas con candado |

## 6. Guías

| # | Lo que piden | Estado | Nota |
|---|---|---|---|
| 6.1 | **IA dentro del producto** (recomendado) | ✅ | Panel del supplier → Issues → "Explain with AI": Claude (Opus 5.5) explica y redacta el mensaje con todos los arreglos. Sin API key cae a un resumen integrado |
| 6.2 | Desktop primero; responsive es bonus | ✅ | |
| 6.3 | Marca del reseller, "Powered by Flxpoint" | ✅ | |
| 6.4 | 6–8 horas | — | |

## 6b. Extras

| Qué | Estado |
|---|---|
| Login de prueba (Coastline y supplier), todas las cuentas `allan-test` / `test1234`; el supplier solo ve su setup y su propia "Setup guide" (su método primero, sin nombres de jobs de Flxpoint, charts ni notas de IA); Coastline ve los Resources internos | ✅ |
| Rutas con # que sobreviven refresh y títulos de pestaña | ✅ |
| Demo inbox: cada email que la app "manda" (invitación, recordatorios, hand-off a IT/EDI, fix list de la IA, "listo para review" a Dana, "lo recibimos" / "ya estás live", términos de pago). El botón del email entra como ese supplier (simula el link de un solo uso) | ✅ |
| Pruebas con agentes sin contexto, en Chrome, una por persona: dueña Shopify (1:33), vendedor + IT con su SFTP (3:19), equipo EDI (2:54), developer por API + tracking por email desde una invitación nueva (2:06), Dana (5 metas en ~5 min). Cada ronda de hallazgos se arregló y se subió antes de la siguiente | ✅ |
| AI-SCOPE.md: alcance propuesto del MVP de IA (código revisa, IA juzga, el supplier aprueba) para discutir | ✅ |

## 7. Entregables

| # | Lo que piden | Estado |
|---|---|---|
| 7.1 | **Link en vivo** | ❌ Cuando tú digas |
| 7.2 | **Video de 5–10 min** explicando los flujos | ❌ Falta el guion |
