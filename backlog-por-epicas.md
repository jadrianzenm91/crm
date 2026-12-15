# Backlog por épicas — CRM IA Conversacional

Basado en: "Alcance Funcional del Producto" y "arquitectura-seguridad-concurrencia".
Prioridad: P0 = bloquea el MVP, P1 = necesario para el piloto, P2 = posterior.
Estimaciones gruesas, a validar con el equipo de desarrollo.

---

## Épica 0 — Decisiones por cerrar (Fase 0)

Ninguna historia de desarrollo de las épicas 1 en adelante debería empezar sin cerrar las decisiones marcadas como bloqueantes.

| # | Decisión | Opciones | Recomendación | Bloquea | Responsable | Estado |
|---|---|---|---|---|---|---|
| D1 | Aislamiento en MySQL | Una BD por tenant / esquema compartido con `tenant_id` | Esquema compartido con `tenant_id` y capa central de acceso a datos; reevaluar si un cliente exige aislamiento físico | E1, E2, E3 (esquema) | Usted + Claude | Abierta (bloqueante) |
| D2 | Proveedor de cola de mensajes | RabbitMQ / SQS / otro | SQS si se despliega en AWS; RabbitMQ si es autoalojado | E1 (webhook), E4 | Usted + Claude | Abierta (bloqueante) |
| D3 | Herramienta de observabilidad | Stack de logs, métricas, trazas y alertas | Elegir antes de E1; logs centralizados desde el día 1 | E1, E8 | Usted + Claude | Abierta (bloqueante) |
| D4 | Umbral de derivación por defecto | Solo "Alta" / "Alta" + "Media" | "Alta" por defecto, configurable por tenant | E4, E6 | Usted | Abierta |
| D5 | Quién ve el Monitor de uso y costos | Solo tenant / solo operador / ambos | Operador ve todo; tenant ve solo su consumo | E7, E8 | Usted | Abierta |
| D6 | Máquina de estados del lead | Recuperar el diagrama (en el alcance solo hay un marcador embebido, línea 63) | Redefinir y validar estados, transiciones y límite de reintentos | E5 | Usted | Abierta (bloqueante) |
| D7 | Plantillas de WhatsApp del MVP | Primer contacto, reintento, confirmación | Redactarlas y enviarlas a Meta cuanto antes (plazo externo) | E5, E9 | Usted + Lentes Look | Abierta |
| D8 | Verificación de negocio y número en Meta | Trámite del número propio del tenant | Iniciar ya; es el camino con más espera | E1, E9 | Usted + Lentes Look | Abierta (bloqueante) |
| D9 | Plataforma de desarrollo / nube | Proveedor y entorno | Definir con D2 y D3 | E1 | Usted + Claude | Abierta |
| D10 | Modelo de IA compartido vs. instancias independientes | Compartido con aislamiento de contexto / instancias por tenant | Compartido; revisar con más de 2-3 tenants. No bloquea el MVP | Ninguna (MVP) | Usted + Claude | Diferida |
| D11 | Modelo de pricing | Documento aparte | Retomar tras validar el producto | Ninguna | Usted | Pausada |
| D12 | Política de retención y cifrado de datos sensibles (DNI, recetas) | Qué campos cifrar y por cuánto tiempo conservarlos | Cifrar DNI, teléfono y recetas en reposo; definir retención con Lentes Look | E1, E10 | Usted + asesor legal externo | Abierta |

**Criterio de salida de la épica:** D1, D2, D3, D6, D8 y D12 cerradas y documentadas; D4, D5, D7 y D9 con dueño y fecha.

---

## Épica 1 — Fundaciones seguras (P0)

**Objetivo:** base de datos, autenticación, secretos y recepción segura de webhooks, con el aislamiento entre tenants probado desde el inicio.

- H1.1 Modelo MySQL de las 11 entidades con `tenant_id` obligatorio y migraciones.
- H1.2 Capa central de acceso a datos que inyecta el filtro por tenant en toda consulta (consultas parametrizadas).
- H1.3 Pruebas automáticas de aislamiento entre tenants, ejecutadas en CI y en cada despliegue.
- H1.4 Autenticación con email y contraseña (hash argon2/bcrypt) y bloqueo tras intentos fallidos.
- H1.5 JWT de 15-30 min con `tenant_id`, más refresh token revocable.
- H1.6 RBAC con roles Asesor y Supervisor/Admin, verificado en el backend.
- H1.7 Gestión de secretos (vault o variables de entorno); un token de WhatsApp por tenant; nada en el repositorio.
- H1.8 Endpoint de webhook de WhatsApp con validación HMAC `X-Hub-Signature-256`, respuesta inmediata y encolado.
- H1.9 Cola de mensajes configurada (según D2) con reintentos y cola de errores.
- H1.10 Configuración segura de infraestructura: bases de datos sin acceso público, CORS restringido, headers de seguridad, TLS en todas las conexiones.
- H1.11 CI con escaneo de dependencias y versiones fijadas.
- H1.12 Observabilidad base: logs centralizados y métricas (según D3).
- H1.13 Cifrado en reposo de campos sensibles (según D12).

**Criterio de aceptación:** un usuario de un tenant no puede leer datos de otro en ninguna prueba; un webhook sin firma válida es rechazado.

---

## Épica 2 — Alta de tenant y onboarding de datos (P0)

- H2.1 Registro de empresa (datos básicos, plan, contacto comercial).
- H2.2 Estados del tenant: "incompleto" y "activo", con la regla de activación (catálogo cargado y al menos una plantilla aprobada por Meta).
- H2.3 Conexión de WhatsApp Business API con credenciales propias del tenant.
- H2.4 Carga de catálogo por CSV/Excel con validación de formato e integridad antes de activar.
- H2.5 Carga de documentos de conocimiento: fragmentación, embeddings e indexación en Qdrant.
- H2.6 Aislamiento en Qdrant: colección propia por tenant o filtro obligatorio por tenant.
- H2.7 Registro y estado de plantillas de WhatsApp (pendiente, aprobada, rechazada).
- H2.8 Configuración inicial de reglas de derivación y plantillas a usar.
- H2.9 (P2) Conexión a ecommerce por API, con destinos de salida restringidos (SSRF).
- H2.10 (P2) Conexión opcional de redes sociales.

---

## Épica 3 — Motor conversacional de IA (P0)

- H3.1 Capa de abstracción del LLM, con DeepSeek como primer proveedor.
- H3.2 Orquestador de turno sin estado; el estado vive en MySQL y Qdrant.
- H3.3 Herramienta de consulta a catálogo (precio, stock, variantes) por SQL; los precios nunca salen del modelo.
- H3.4 Herramienta de búsqueda en conocimiento (RAG).
- H3.5 Regla de enrutamiento de fuentes y respuesta explícita de "no tengo esa información", con oferta de derivar.
- H3.6 Defensa contra inyección de prompt: todo mensaje entrante tratado como dato no confiable; pruebas adversariales.
- H3.7 Minimización de datos enviados al LLM en cada turno.
- H3.8 Manejo de fallos de LLM, Qdrant y Meta: reintentos, estado real registrado, sin exponer errores internos al cliente.
- H3.9 Workers consumidores de la cola, escalables en varias instancias.
- H3.10 (P1) Herramienta de agendamiento, si el tenant la habilita.
- H3.11 (P1) Capability configurable de convenios con empleadores.
- H3.12 (P1) Conjunto de preguntas de prueba con casos reales de Lentes Look para medir alucinaciones.

---

## Épica 4 — Intención y derivación a humano (P0)

- H4.1 Evaluación de intención (baja, media, alta) en cada turno.
- H4.2 Derivación automática según el umbral del tenant (default según D4).
- H4.3 Triggers duros: pedido de persona, reclamo, pago/tarjeta/datos sensibles, reglas propias del tenant.
- H4.4 Derivación con resumen del motivo adjunto.
- H4.5 Garantía de diseño: la IA nunca cierra una venta ni maneja pagos.

---

## Épica 5 — Motor de seguimiento (P0)

Depende de D6, D7 y D8.

- H5.1 Máquina de estados del lead con transiciones y reintentos limitados.
- H5.2 Control de opt-in por lead.
- H5.3 Control de la ventana de 24 horas; fuera de ella solo se envía plantilla aprobada.
- H5.4 Envío con idempotencia: un reintento no duplica el mensaje.
- H5.5 Registro del estado real de cada envío; nunca "contactado" sin mensaje enviado.
- H5.6 Secuencias configurables por tenant (reintentos, tono, plantillas).
- H5.7 Rate limiting de envíos hacia WhatsApp, por tenant.
- H5.8 (P2) Capa de adaptación por canal para Instagram y Messenger.

---

## Épica 6 — Bandeja de administración (P0)

- H6.1 Inbox unificado con filtros: sin asignar, en atención, cerradas.
- H6.2 Lectura de conversaciones y envío manual de mensajes por el asesor.
- H6.3 Asignación y reasignación, con visibilidad de carga de trabajo.
- H6.4 Cierre como ganado o perdido, o devolución a la IA.
- H6.5 Historial del cliente con conversaciones cerradas.
- H6.6 Pantallas de configuración: reglas de derivación, plantillas, catálogo y conocimiento.
- H6.7 Parámetros del motor de seguimiento, en autoservicio.
- H6.8 Vista de auditoría: mensajes de la IA (plantilla, resultado) y derivaciones (motivo).
- H6.9 Registro de auditoría de accesos y cambios de configuración.

---

## Épica 7 — Monitor de uso y costos (P1)

Visibilidad según D5.

- H7.1 Registro de conversaciones (nuevas, derivadas, cerradas) por período.
- H7.2 Registro de tokens por conversación y acumulado.
- H7.3 Estimación del costo de plantillas por categoría de Meta.
- H7.4 Costo total estimado por tenant.
- H7.5 Vista para el tenant y vista agregada para el operador.

---

## Épica 8 — Concurrencia, límites y alertas de seguridad (P1)

- H8.1 Rate limiting por tenant hacia MySQL, DeepSeek y WhatsApp.
- H8.2 Caché (p. ej. Redis) para FAQ y catálogo frecuentes.
- H8.3 Alertas: accesos cruzados entre tenants, intentos masivos de login fallido, picos anómalos de consumo.
- H8.4 Balanceador y despliegue de varias instancias del motor y de los workers.

---

## Épica 9 — Pruebas de carga y revisión de seguridad (P0 antes del piloto)

- H9.1 Prueba de carga con un pico de cientos de mensajes simultáneos.
- H9.2 Prueba de reinicio de una instancia en plena conversación, sin pérdida de estado.
- H9.3 Revisión contra el checklist OWASP Top 10:2025.
- H9.4 Prueba de penetración básica, con foco en aislamiento entre tenants e inyección de prompt.

---

## Épica 10 — Piloto con Lentes Look (P1)

- H10.1 Carga del catálogo y la base de conocimiento de Lentes Look.
- H10.2 Configuración de convenios con empleadores (p. ej. ATENTO).
- H10.3 Captura de recetas desde foto (OCR), con validación humana antes de guardar y con las mismas reglas de cifrado y minimización.
- H10.4 Operación asistida: supervisión humana de las respuestas al inicio.
- H10.5 Ajuste de umbrales con los datos de auditoría.
- H10.6 Cierre del piloto: informe de resultados y decisión sobre D10 y D11.

---

## Orden sugerido

E0 → E1 → E2 y E3 en paralelo parcial → E4 → E5 → E9 → E10.
E6, E7 y E8 corren en paralelo desde E3.
