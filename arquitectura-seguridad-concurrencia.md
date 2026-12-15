# Arquitectura: Seguridad, Autenticación y Alta Concurrencia

Complementa el documento de alcance funcional ("CRM IA Conversacional — Alcance Funcional del Producto"). Mientras aquel describe *qué* hace cada módulo, este documento define *cómo* debe construirse para ser seguro y soportar múltiples tenants operando 24x7 sin degradarse entre sí.

## 1. Autenticación y autorización

### Autenticación de usuarios (asesores/admins del tenant)
- Login con email + contraseña, o SSO si el tenant lo requiere más adelante (no es parte del MVP).
- Tokens de sesión tipo JWT de corta duración (ej. 15-30 min) + refresh token de mayor duración, revocable.
- Nunca almacenar contraseñas en texto plano — hash con algoritmo robusto (ej. bcrypt/argon2).

### Autorización multi-tenant (crítico, no opcional)
- Todo token de sesión lleva el `tenant_id` del usuario autenticado.
- **Toda consulta a la base de datos debe filtrar por `tenant_id` a nivel de backend**, nunca confiar en que el frontend solo pida lo que le corresponde. Un error aquí es el riesgo de seguridad más grave de toda la plataforma: que el equipo de un tenant vea datos de otro.
- Roles dentro de un tenant (ya definidos en el alcance funcional): Asesor (ve y atiende conversaciones asignadas/sin asignar) vs. Admin/Supervisor (ve todo, configura reglas y plantillas). Autorización por rol (RBAC simple), no por usuario individual.

### Autenticación de servicio a servicio
- **Webhooks de WhatsApp (Meta):** deben validarse con la firma HMAC que Meta envía (`X-Hub-Signature-256`) antes de procesar cualquier mensaje entrante — sin esto, cualquiera podría enviar mensajes falsificados al sistema.
- **Credenciales y API keys** (token de WhatsApp Business API por tenant, API key de DeepSeek, credenciales de MySQL/Qdrant): se gestionan en variables de entorno o un vault de secretos, nunca en el código ni en el repositorio.

### Datos sensibles
- Datos como DNI, teléfono, y — en el caso de Lentes Look — información de recetas médicas, requieren cifrado en tránsito (TLS en todas las conexiones) y cifrado en reposo para los campos más sensibles.
- Minimizar qué datos ve el LLM en cada llamada: enviar solo lo necesario para responder ese turno, no el historial completo del cliente sin filtrar.

## 2. Diseño para alta concurrencia

### Por qué importa
La plataforma debe sostener múltiples tenants con conversaciones simultáneas 24x7, más picos puntuales (ej. una campaña de seguimiento masivo que dispara cientos de mensajes a la vez). El diseño no puede asumir tráfico bajo y parejo.

### Patrón recomendado: cola de mensajes
- Entre la recepción del webhook de WhatsApp y el procesamiento por el motor conversacional debe haber una **cola de mensajes** (ej. RabbitMQ, SQS). El webhook responde de inmediato (confirmando recepción a Meta) y encola el mensaje para procesarlo aparte.
- Esto evita que un pico de mensajes bloquee la respuesta a Meta (que tiene sus propios tiempos de espera) y permite escalar el procesamiento de forma independiente a la recepción.

### Motor conversacional sin estado (stateless)
- Cualquier instancia del motor debe poder atender cualquier conversación — el estado real vive en MySQL (estado del lead, historial) y Qdrant (conocimiento), nunca en la memoria de un proceso específico.
- Esto es lo que permite correr varias instancias del motor en paralelo detrás de un balanceador, y reiniciar una sin perder conversaciones en curso.

### Aislamiento entre tenants bajo carga ("noisy neighbor")
- Límites de conexión y de tasa (rate limiting) **por tenant**, tanto hacia MySQL como hacia el LLM (DeepSeek) y hacia WhatsApp API — así un tenant con mucho tráfico no degrada el servicio de los demás ni dispara costos fuera de control.
- Esto también protege contra el límite de uso que imponga el proveedor del LLM o Meta.

### Caché para reducir carga en picos
- Catálogo y conocimiento consultados con frecuencia (ej. preguntas repetidas de FAQ) pueden cachearse (ej. Redis) para no golpear MySQL/Qdrant en cada turno de cada conversación.

### Escalamiento horizontal
- Tanto el motor conversacional como el worker que procesa la cola de seguimiento deben diseñarse para correr en múltiples instancias desde el día uno — no como una optimización posterior.

## 3. Mapeo a OWASP Top 10:2025

OWASP actualizó su lista de referencia en 2025 (la anterior era de 2021); esta es la versión vigente y la que debe usarse como checklist durante el desarrollo. A continuación, cada categoría con su mitigación concreta para esta plataforma:

| Categoría OWASP 2025 | Riesgo en esta plataforma | Mitigación concreta |
| --- | --- | --- |
| A01 — Broken Access Control (incluye SSRF) | Un tenant accede a datos de otro; o una llamada saliente del motor (ej. a una URL de catálogo externo) es manipulada para apuntar a un destino interno | Filtrado por `tenant_id` en cada consulta (sección 1); validar y restringir destinos de cualquier llamada saliente construida con input externo |
| A02 — Security Misconfiguration | Paneles de administración o puertos de MySQL/Qdrant expuestos sin autenticación; CORS demasiado permisivo en la bandeja de administración | Configuración por defecto cerrada: sin acceso público a bases de datos, CORS restringido al dominio de la bandeja, headers de seguridad estándar |
| A03 — Software Supply Chain Failures | Una dependencia de terceros (SDK de WhatsApp, cliente de Qdrant, librerías del backend) con una vulnerabilidad conocida | Escaneo de dependencias (ej. Dependabot/Snyk), versiones fijadas, revisión antes de cada despliegue |
| A04 — Cryptographic Failures | Datos sensibles (DNI, teléfono, recetas) expuestos en tránsito o en reposo | TLS en todas las conexiones, cifrado en reposo de campos sensibles, gestión de llaves separada del código (sección 1) |
| A05 — Injection | Inyección SQL en consultas a MySQL; **inyección de prompt** — un mensaje de WhatsApp diseñado para manipular las instrucciones del agente conversacional | Consultas parametrizadas (nunca concatenar SQL); tratar todo mensaje entrante como dato no confiable al construir el prompt del LLM, nunca como instrucción del sistema |
| A06 — Insecure Design | El agente podría, por diseño, llegar a cerrar una venta o manejar un pago sin supervisión humana | Los gates ya definidos en el alcance funcional (el agente nunca cierra venta ni maneja pagos/tarjetas, siempre deriva en triggers duros) son la mitigación — están en el diseño, no son un parche posterior |
| A07 — Authentication Failures | Fuerza bruta contra el login de asesores/admins; sesiones que no expiran | Bloqueo tras intentos fallidos, tokens de corta duración con refresh revocable (sección 1) |
| A08 — Software or Data Integrity Failures | Un webhook de WhatsApp falsificado; una actualización de catálogo corrupta desde la API de ecommerce del tenant | Validación de firma HMAC en cada webhook (sección 1); validar la integridad de los datos recibidos antes de aplicarlos al catálogo |
| A09 — Security Logging & Alerting Failures | Un acceso cruzado entre tenants o un intento de login fallido masivo pasa desapercibido | Registrar accesos, derivaciones y cambios de configuración; extender el Monitor de uso y costos (ya definido en el alcance funcional) para incluir alertas de seguridad, no solo de costo |
| A10 — Mishandling of Exceptional Conditions | El LLM, Qdrant o la API de WhatsApp fallan a mitad de una conversación y el lead queda en un estado inconsistente (ej. marcado "contactado" sin que el mensaje se haya enviado) | Manejo explícito de fallos por integración externa: reintentar, marcar el estado real, y nunca exponer el error interno al cliente final |

## 4. Decisiones abiertas para el equipo de desarrollo

- Proveedor de cola de mensajes (RabbitMQ, SQS, u otro) — no definido aún.
- Estrategia de aislamiento en MySQL: ¿una base de datos por tenant, o un esquema compartido con `tenant_id` en cada tabla? Cada una tiene tradeoffs de costo operativo vs. simplicidad de mantenimiento — se recomienda decidir esto antes de escribir el esquema definitivo.
- Herramienta de observabilidad (logs centralizados, métricas, trazas, alertas) para diagnosticar problemas de concurrencia y seguridad en producción — mencionada en A09 pero no especificada aún.

---

*Este documento asume el stack ya confirmado en el alcance funcional: MySQL, Qdrant, WhatsApp Business API (Meta), LLM DeepSeek. El mapeo OWASP corresponde a la versión Top 10:2025 (vigente; reemplazó a la de 2021).*
