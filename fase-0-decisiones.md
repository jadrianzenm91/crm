# Fase 0 — Cierre de decisiones (versión para una persona + Claude)

Equipo real: **usted** (producto, cuentas, pruebas, contacto con Lentes Look, aprobaciones) y **Claude** (diseño, código, pruebas, documentación, revisión). Esto cambia el plan: el cuello de botella es su tiempo y los trámites externos, no la capacidad de escribir código.

## 1. Cómo se reparte el trabajo

| Usted | Claude |
|---|---|
| Decidir, aprobar y firmar | Preparar cada decisión con opciones y recomendación |
| Abrir cuentas (Meta, nube, proveedores) y manejar los trámites | Escribir los checklists y los textos de cada trámite |
| Hablar con Lentes Look y con el asesor legal | Redactar las preguntas y resumir las respuestas |
| Probar en el teléfono y en el entorno real | Escribir código, pruebas automáticas y migraciones |
| Revisar lo crítico (seguridad, aislamiento) | Hacer una pasada de revisión de seguridad por cada entrega |

**Memoria entre sesiones:** Claude no recuerda conversaciones anteriores. Todo lo decidido debe quedar en archivos del proyecto (registro de decisiones, y un `CLAUDE.md` con el stack, las reglas y el estado actual). Es obligatorio, no opcional.

## 2. Qué se recorta o se simplifica por ser una sola persona

Se mantienen sin excepción (son baratos ahora y carísimos después):
- `tenant_id` en todas las tablas y en toda consulta.
- Validación HMAC del webhook de WhatsApp.
- Secretos fuera del código.
- Idempotencia de envíos y opt-in.
- Cifrado de campos sensibles y TLS.

Se simplifica o se pospone:
- **Desarrollo 100 % en localhost:** MySQL, Qdrant y la cola corren en su máquina (lo más práctico es Docker; hay que confirmar que Docker Desktop funciona en su Windows). No se contrata nube durante el desarrollo. La nube se decide al preparar el despliegue (piloto), con servicios gestionados si es posible.
- **WhatsApp en pruebas:** ya tiene la configuración de pruebas con Meta. Meta debe llegar al webhook, así que localhost necesita un túnel público (ngrok, Cloudflare Tunnel o similar) que apunte a su máquina.
- **Un solo canal (WhatsApp) y un solo tenant (Lentes Look).** Instagram, Messenger y ecommerce por API quedan fuera.
- **Sin Redis, sin balanceador y sin varias instancias al inicio.** El motor se escribe sin estado (para poder escalar luego), pero se despliega en una sola instancia.
- **OCR de recetas fuera del MVP.** Al inicio las recetas se registran a mano; el OCR se evalúa después del piloto.
- **Prueba de penetración externa pospuesta:** se sustituye por revisión de seguridad asistida por Claude y escáneres automáticos de dependencias. Es una reducción de cobertura y debe asumirse como riesgo.
- **Observabilidad:** un servicio gestionado con nivel gratuito, no un stack propio.

## 3. Decisiones: qué recomiendo para esta situación

| ID | Decisión | Recomendación para un equipo de uno | Quién cierra |
|---|---|---|---|
| D8 | Meta: configuración de pruebas | **Resuelto para desarrollo** (ya configurado). Queda pendiente, y es lo único que no se acelera, la verificación del negocio y el número propio de Lentes Look para el piloto. Iniciarla pronto, en paralelo | Usted + Lentes Look |
| D1 | Aislamiento MySQL | Esquema compartido con `tenant_id` y capa central de acceso. Claude hace un spike con dos tenants de prueba en el MySQL local | Usted aprueba |
| D9 | Nube / plataforma | **Diferida** hasta preparar el piloto. En desarrollo: todo local con Docker. Decidir antes de la Fase 7 | Usted |
| D2 | Cola de mensajes | Una cola local en Docker (RabbitMQ) detrás de una interfaz propia, para poder cambiar a una cola gestionada (p. ej. SQS) al desplegar sin reescribir el motor | Usted aprueba |
| D3 | Observabilidad | En desarrollo: logs estructurados a archivo o consola, con `tenant_id` y `conversation_id` en cada línea. En producción: se elige con D9 | Usted aprueba |
| D6 | Máquina de estados del lead | Claude propone el diagrama; usted y Lentes Look lo validan | Usted |
| D12 | Datos sensibles y retención | Matriz preparada por Claude; **revisión puntual con un asesor legal externo** | Usted + asesor |
| D4 | Umbral por defecto | "Alta", configurable; se valida con conversaciones reales | Usted |
| D5 | Quién ve costos | Operador ve todo, tenant solo lo suyo. Con un solo tenant, se puede posponer la vista del tenant | Usted |
| D7 | Plantillas WhatsApp | Claude redacta con variantes; usted las envía a Meta | Usted |
| D10 / D11 | Modelo de IA / pricing | Diferidas | — |

## 4. Cronograma de la Fase 0

Reducida a **una semana de calendario**, y más corta en horas porque Claude prepara los borradores. El plazo real lo manda Meta.

| Paso | Qué hacen | Resultado |
|---|---|---|
| Día 1 | Usted: reunirse con Lentes Look, resolver las preguntas de la sección 6 e iniciar la verificación del negocio y número definitivo en Meta. Claude: checklist de documentos de Meta y `docker-compose` local (MySQL, Qdrant, cola) | Trámite iniciado; entorno local en pie |
| Día 2 | Claude: borrador de D6 (diagrama), D12 (matriz de datos sensibles) y D7 (plantillas). Usted: revisa y corrige | Borradores aprobados |
| Día 3 | Claude: spike de aislamiento (D1) y esqueleto webhook → cola → worker contra su configuración de pruebas de Meta, usando un túnel público. Usted: configura el túnel y la URL del webhook en Meta | D1, D2 cerradas; mensaje de prueba de punta a punta |
| Día 4 | Usted: consulta con el asesor legal sobre D12. Claude: logs estructurados (D3) | D12, D3 cerradas |
| Día 5 | Registro de decisiones completo y `CLAUDE.md` inicial (incluye cómo levantar el entorno local). Usted firma | Fase 0 cerrada |

D9 (nube) queda fuera de esta semana a propósito.

## 5. Plantilla del registro de decisiones

```
ID:
Decisión:
Fecha:
Contexto:
Opciones consideradas:
Decisión tomada:
Motivo:
Qué bloquea o desbloquea:
Fecha de revisión (si aplica):
```

## 6. Preguntas para Lentes Look (día 1)

1. ¿Quién es el titular legal y quién autoriza los trámites ante Meta?
2. ¿Qué número se usará para WhatsApp y está en uso personal?
3. ¿Qué catálogo existe hoy y en qué formato?
4. ¿Qué convenios con empleadores están activos y qué preguntan los clientes?
5. ¿Qué datos de las recetas se necesita registrar y para qué?
6. ¿Quién atenderá las conversaciones derivadas y en qué horario? (¿Solo usted, o personal de Lentes Look?)

## 7. Riesgos propios de este equipo

| Riesgo | Mitigación |
|---|---|
| Su tiempo es el cuello de botella | Sesiones con Claude cortas y con entregable claro; decisiones preparadas para aprobar rápido |
| Claude olvida el contexto entre sesiones | Registro de decisiones y `CLAUDE.md` actualizados al final de cada sesión |
| Código de seguridad sin segunda revisión humana | Revisión asistida por Claude, pruebas automáticas de aislamiento en cada cambio, y revisión manual suya de los puntos críticos (autenticación, filtro por tenant, webhook) |
| Verificación del número definitivo se demora | Iniciarla pronto; el desarrollo sigue con la configuración de pruebas |
| El túnel cambia de URL o cae (localhost) | Usar un dominio de túnel estable si el servicio lo permite; reconfigurar el webhook en Meta cuando cambie |
| Diferencias entre local y producción (cola, MySQL, Qdrant) | Interfaces propias para cola y LLM, versiones de imágenes Docker fijadas, y un ensayo de despliegue antes del piloto |
| Datos reales en su máquina durante pruebas | Usar datos ficticios; cifrar el disco y no cargar recetas ni DNI reales hasta el piloto |
| Alcance demasiado grande para una persona | Recorte de la sección 2; el piloto es un solo tenant y un solo canal |
| Dependencia total de pocos servicios gestionados | Capa de abstracción del LLM y de la cola; documentar cómo migrar |
