# CRM IA Conversacional — Alcance Funcional del Producto

Nov 30, 2026 · @jonathan

## Resumen ejecutivo

Plataforma SaaS multi-tenant de atención conversacional con IA: cualquier empresa suscrita ofrece a sus clientes y prospectos atención 24x7 por WhatsApp y redes sociales. Cada empresa (tenant) carga su propio catálogo de productos, políticas de soporte y conocimiento de marca; la IA responde consultas, da seguimiento a leads y deriva a un asesor humano cuando corresponde. La empresa administra todo desde su propia bandeja de mensajería.

## Alcance y fuera de alcance

**En alcance de esta fase:**

- Plataforma genérica multi-tenant (no específica de un vertical).
- Onboarding de catálogo y conocimiento por tenant.
- Motor conversacional de IA con RAG.
- Motor de seguimiento de leads y derivación a humano.
- Bandeja de administración para cada tenant.

**Fuera de alcance (por ahora):**

- Modelo de pricing — pausado, se retoma como documento aparte.
- Desarrollo de código de producción — este documento es la base funcional para pasar a una plataforma de desarrollo, no el código en sí.
- Digitalización retroactiva de los datos históricos en papel de Lentes Look — se trata como parte del caso de uso piloto, no como requisito de la plataforma genérica.

## Arquitectura funcional: onboarding por tenant

| Componente | Función | Ruta de ingesta |
| --- | --- | --- |
| Catálogo de productos | Precios, stock, variantes | Carga manual (CSV/Excel) o conexión a ecommerce (API) |
| Conocimiento de empresa | Políticas, FAQs, tono de marca, garantías | Documentos cargados → base de datos vectorial (RAG) |
| Canales | WhatsApp Business API, redes sociales | Conexión y credenciales propias por tenant |

El catálogo/precio/stock vive en base relacional, porque necesita exactitud; el conocimiento vive en base vectorial, porque admite búsqueda por contexto aproximado.

### Flujo de alta de un tenant nuevo

1. Registro de la empresa (datos básicos, plan, contacto comercial).
2. Conexión de WhatsApp Business API (número propio del tenant) y, opcionalmente, redes sociales.
3. Carga de catálogo — subida de archivo o conexión a ecommerce; se valida el formato antes de activarse.
4. Carga de conocimiento — documentos de políticas/FAQs, que se procesan hacia la base vectorial.
5. Configuración de reglas de derivación (umbral de intención, triggers propios) y plantillas de WhatsApp a usar.
6. Activación — el tenant queda operativo; permanece en estado "incompleto" hasta tener catálogo cargado y al menos una plantilla aprobada por Meta.

Si el tenant no tiene ecommerce ni catálogo digital, debe cargarlo manualmente antes de activarse — no hay un fallback automático que lo resuelva.

## Motor conversacional de IA (atención 24x7)

Combina dos fuentes al responder: la base vectorial (RAG) para preguntas de política/FAQ, y consulta directa a la base relacional para precio/stock exacto. Opera por canal (WhatsApp, redes), con el mismo motor subyacente. Nunca inventa información fuera de lo cargado por el tenant — si la pregunta cae fuera de su conocimiento, deriva a un asesor humano (ver sección de detección de intención).

### Herramientas que usa en cada turno

- Consulta a catálogo (precio, stock, variantes) — base relacional, respuesta exacta.
- Búsqueda en conocimiento (RAG) — base vectorial, para políticas/FAQs.
- Agendamiento — si el tenant lo habilita, propone horarios y confirma citas.
- Evaluación de intención de compra (ver sección siguiente) — corre en cada turno, no solo al final de la conversación.

### Cómo decide qué fuente consultar

Regla simple: si la pregunta menciona un producto, precio o stock, consulta primero el catálogo; si es sobre política, garantía o proceso, usa RAG; si combina ambas, consulta las dos y compone la respuesta. Si ninguna fuente tiene la información, lo dice explícitamente en vez de inventarla, y ofrece derivar a un humano.

## Motor de seguimiento

&#91;embedded content: motor de seguimiento · máquina de estados del lead\]

Cada lead avanza por estos estados; los reintentos están limitados para no arriesgar el número de WhatsApp del tenant, y toda derivación llega al humano con el motivo adjunto.

## Detección de intención de compra y derivación a humano

| Nivel | Qué lo caracteriza | Ejemplo |
| --- | --- | --- |
| Baja | Consulta informativa general, sin foco en un producto concreto | "¿Qué tipos de lentes tienen?" |
| Media | Pregunta específica sobre un producto/precio, sin señal de cierre inminente | "¿Cuánto cuesta el modelo X?" |
| Alta | Señales de cierre: forma de pago, entrega, o pedido explícito de hablar con alguien | "¿Cómo pago en cuotas?" |

Por defecto solo "Alta" dispara derivación automática; cada tenant puede bajar el umbral a "Media" si prefiere más contacto humano temprano.

**Triggers duros (derivan siempre, sin pasar por el nivel de intención):**

- Pedido explícito de hablar con una persona.
- Reclamo o tono de insatisfacción.
- Cualquier mención de pago/tarjeta/datos sensibles.
- Reglas propias del tenant (ej. preguntas sobre convenios de financiamiento específicos).

## Bandeja de administración (por tenant)

- **Inbox unificado:** conversaciones manejadas por IA y derivadas, visibles para el equipo del tenant, con posibilidad de intervenir en cualquier momento.
- **Gestión de equipo de asesores:** asignación de conversaciones derivadas, carga de trabajo.
- **Configuración:** reglas de derivación, catálogo, conocimiento cargado, y los parámetros del motor de seguimiento (secuencias de reintento, tono, plantillas usadas) — autoservicio, sin requerir a un desarrollador.
- **Auditoría:** registro de cada mensaje enviado por la IA (plantilla usada, resultado) y de cada derivación (motivo), para diagnosticar quejas y ajustar umbrales.

### Flujo de una conversación derivada

1. Llega a la bandeja como "Sin asignar", con el resumen de por qué se derivó.
2. Un asesor la toma (pasa a "En atención"); queda visible para él, pero el supervisor puede reasignarla.
3. El asesor la cierra como "Ganado" o "Perdido", o la devuelve a la IA si el cliente vuelve a preguntas que la IA sí puede resolver.
4. Toda conversación cerrada queda en el historial del cliente para el seguimiento posterior (fidelización).

### Roles dentro de la bandeja

- **Asesor:** ve y atiende las conversaciones asignadas o sin asignar.
- **Supervisor/admin del tenant:** ve todas las conversaciones, reasigna, y ajusta reglas de derivación y plantillas.

## Multi-tenencia

- Aislamiento de datos por tenant: catálogo, conocimiento, conversaciones y equipo, separados entre empresas.
- Modelo de datos: base vectorial propia por tenant (el conocimiento no se comparte entre empresas) + base relacional propia (catálogo/stock).
- Decisión abierta: modelo de IA compartido con contexto/fine-tuning por tenant, vs. instancias independientes — no bloquea el MVP con un solo tenant (Lentes Look), se revisa al incorporar el segundo cliente.

### Aislamiento, en concreto

- Cada tenant tiene su propio espacio de almacenamiento vectorial y relacional — ninguna consulta cruza entre tenants, ni siquiera para mejorar respuestas.
- Las credenciales de canal (WhatsApp, redes) son propias de cada tenant, no compartidas.
- El equipo de un tenant no puede ver bandejas ni configuración de otro tenant.

### Modelo compartido vs. independiente (decisión abierta)

| Opción | Ventaja | Riesgo |
| --- | --- | --- |
| Motor de IA compartido, con contexto/documentos por tenant | Más simple de mantener y escalar | El conocimiento de un tenant nunca debe filtrarse a otro — exige aislamiento estricto a nivel de contexto, no solo de base de datos |
| Instancias independientes por tenant | Aislamiento más fácil de garantizar | Mayor costo operativo por tenant, más difícil de escalar a muchos clientes pequeños |

Recomendación tentativa: motor compartido con aislamiento estricto de contexto; revisar esta decisión cuando haya más de 2-3 tenants activos.

## Monitor de uso y costos

Métricas a registrar, por tenant y agregadas para el operador de la plataforma:

- Número de conversaciones (nuevas, derivadas, cerradas) por período.
- Tokens consumidos por el LLM (DeepSeek), por conversación y acumulado.
- Costo estimado de las plantillas de WhatsApp cobradas por Meta (varía según categoría: marketing, utilidad, autenticación).
- Costo estimado total por tenant (tokens + plantillas) — insumo directo para cuando se retome el modelo de pricing.

**Decisión abierta:** quién ve qué — ¿el tenant ve su propio costo/consumo, el operador de la plataforma ve todo agregado, o ambos? Afecta directamente el diseño de la bandeja de administración.

## Restricciones de la plataforma WhatsApp/Meta

- Un tenant no puede contactar primero a un número sin opt-in previo — riesgo de baneo del número de WhatsApp Business.
- El primer contacto con un prospecto requiere una plantilla de mensaje pre-aprobada por Meta (categorías: marketing, utilidad, autenticación).
- Tras la respuesta del contacto se abre una ventana de 24 horas de conversación libre; fuera de esa ventana se necesita de nuevo una plantilla aprobada.
- Redes sociales (Instagram/Messenger) tienen reglas de ventana similares pero no idénticas — el motor de seguimiento necesita una capa de adaptación por canal.

## Caso de uso piloto: Lentes Look

Lentes Look (óptica) es el primer tenant piloto, no un requisito especial de la plataforma. Dos hallazgos de este caso, relevantes para el diseño general:

- **Datos en papel:** su historial de clientes/recetas está en papel, no digitalizado. El flujo de registro de la plataforma debe soportar captura desde foto (OCR) al momento de la atención/post-venta, no solo carga de archivos estructurados.
- **Canal de convenios con empleadores:** Lentes Look vende con financiamiento vía descuento por planilla, mediante convenios con empresas (ej. ATENTO). Esto sugiere que el motor conversacional debe poder reconocer y responder preguntas sobre convenios activos del tenant, como una capability configurable, no como lógica fija de un vertical.

## Requisitos técnicos para el equipo de desarrollo

### Entidades conceptuales del modelo de datos

| Entidad | Qué representa | Se relaciona con |
| --- | --- | --- |
| Tenant | La empresa suscrita a la plataforma | Todo lo demás cuelga de un Tenant |
| Usuario | Asesor o admin del equipo del tenant | Tenant; atiende Conversaciones |
| Canal | Credenciales de WhatsApp/redes de un tenant | Tenant; recibe/envía Mensajes |
| Producto | Ítem del catálogo (precio, stock, variantes) | Tenant; referenciado en Conversaciones |
| Lead/Cliente | Persona contactada o que contactó al tenant, con su estado de opt-in | Tenant; tiene Conversaciones |
| Conversación | Hilo de mensajes con un Lead, en un estado del motor de seguimiento | Lead, Canal, Usuario (si fue derivada) |
| Mensaje | Cada mensaje individual dentro de una Conversación | Conversación; alimenta UsoYCosto |
| Plantilla | Mensaje pre-aprobado por Meta para primer contacto | Tenant; usada en el mensaje de apertura |
| DocumentoConocimiento | Política/FAQ cargada, indexada en Qdrant | Tenant |
| ReglaDerivación | Umbral de intención y triggers propios del tenant | Tenant |
| UsoYCosto | Tokens consumidos y costo estimado, por conversación/plantilla | Tenant, Conversación |

### Stack confirmado

- Base relacional: **MySQL** (Tenant, Usuario, Producto, Lead, Conversación, Mensaje, Plantilla, ReglaDerivación, UsoYCosto).
- Base vectorial: **Qdrant** (DocumentoConocimiento).
- Canal: **WhatsApp Business API de Meta**, directo.
- LLM: **DeepSeek** para empezar — se recomienda poner la llamada al LLM detrás de una capa de abstracción propia del motor conversacional, para poder cambiar de proveedor más adelante sin rediseñar el motor.

### Superficie funcional del backend

Esto responde a qué necesita poder pedirle la bandeja de administración (el frontend) al backend para funcionar — son las acciones que el sistema debe exponer, no código:

- Listar y leer conversaciones, filtradas por estado (sin asignar, en atención, cerradas).
- Enviar un mensaje manual desde un asesor.
- Asignar o reasignar una conversación.
- Cerrar una conversación (ganado/perdido) o devolverla a la IA.
- Leer y editar catálogo, conocimiento, reglas de derivación y plantillas.
- Leer las métricas del Monitor de uso y costos.

## Decisiones pendientes

- **Stack confirmado:** base relacional MySQL, base vectorial Qdrant, canal WhatsApp Business API de Meta (directo), LLM DeepSeek para empezar.
- Modelo de pricing — pausado.
- Umbral de derivación por defecto (nivel "Alta" vs. incluir "Media") — configurable, pero hay que fijar un default para el MVP.
- Origen de leads confirmado como base propia del tenant (no hay plan de prospección fría fuera de las reglas de WhatsApp).
- Quién ve el Monitor de uso y costos (solo el tenant, solo el operador de la plataforma, o ambos) — ver sección correspondiente.

## Próximos pasos

1. Seleccionar la plataforma de desarrollo y traducir este alcance funcional a requisitos técnicos (modelos de datos, APIs, infraestructura).
2. Definir el set de plantillas de WhatsApp necesarias para el MVP (primer contacto, reintento, confirmación).
3. Validar el flujo completo con Lentes Look como tenant piloto, incluyendo el paso de digitalización de recetas en papel.
4. Retomar el documento de modelo de pricing una vez validado el producto.
