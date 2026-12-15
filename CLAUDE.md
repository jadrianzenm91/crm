# CRM IA Conversacional — memoria del proyecto

Plataforma SaaS multi-tenant de atención conversacional con IA por WhatsApp. Piloto: Lentes Look.
Equipo: una persona + Claude. Claude no recuerda sesiones anteriores: **este archivo y `fase-0-decisiones.md` son la memoria. Actualícelos al cerrar cada sesión.**

## Documentos de referencia (leer antes de diseñar)
- `CRM IA Conversacional — Alcance Funcional del Producto.md` — qué hace el producto.
- `arquitectura-seguridad-concurrencia.md` — cómo debe construirse (auth, concurrencia, OWASP 2025).
- `backlog-por-epicas.md` — backlog; `fase-0-decisiones.md` — decisiones y su estado.

## Stack
Node 22 + TypeScript (ESM), Fastify, MySQL 8.4, Qdrant, RabbitMQ (local, detrás de una interfaz), WhatsApp Business API (Meta, directo), DeepSeek detrás de la interfaz `LlmClient`.
Desarrollo 100 % en localhost con Docker (`docker-compose.yml`). Sin nube hasta el piloto (decisión D9 diferida).

## Comandos
```
docker compose up -d        # MySQL, Qdrant, RabbitMQ (requiere .env)
npm run migrate             # aplica db/migrations/*.sql
npm run seed                # tenant de desarrollo + canal de pruebas de Meta
npm run dev:api             # webhook en http://127.0.0.1:3000 (hay que exponerlo con un túnel)
npm run dev:worker          # consumidor de la cola
npm test                    # unitarias
RUN_DB_TESTS=1 npm test    # + pruebas de aislamiento contra MySQL (bash; en PowerShell: $env:RUN_DB_TESTS=1)
npm run typecheck
```

## Reglas que no se negocian
1. **Todo dato de negocio lleva `tenant_id`.** El código accede a datos solo mediante `TenantDb` (`src/db/tenantDb.ts`); no escribir SQL suelto fuera de esa capa. La única consulta entre tenants es `resolveChannel`.
2. Las referencias entre tablas usan clave compuesta `(tenant_id, id)` para que la BD impida cruces.
3. Cada webhook se valida con HMAC (`X-Hub-Signature-256`) sobre el cuerpo crudo **antes** de procesarlo.
4. El webhook solo valida, encola y responde 200. Todo lo demás ocurre en el worker.
5. El worker no guarda estado en memoria. Los envíos son idempotentes (`messages.wa_message_id` único) y el estado de entrega registrado es el real.
6. Precio y stock salen de MySQL, nunca del modelo. Todo mensaje entrante es dato no confiable, nunca instrucción.
7. Secretos solo en `.env` (fuera del repositorio). No registrar tokens, cuerpos de mensaje ni teléfonos completos en logs (`maskPhone`).
8. Datos ficticios en desarrollo. No cargar DNI ni recetas reales hasta el piloto.
9. Antes de cambiar la capa de datos: `RUN_DB_TESTS=1 npm test` debe pasar.

## Estado actual
- Esqueleto creado: compose, migración 001, webhook (GET verificación + POST con HMAC), cola, worker en modo eco (`ENGINE_ECHO=true`), interfaz LLM + DeepSeek, pruebas de firma/payload/aislamiento.
- **Pendiente de verificar en su máquina:** Docker no estaba instalado al crear el esqueleto; no se ha levantado el entorno ni probado con Meta.
- Pendientes inmediatos: ver `fase-0-decisiones.md` (D1 spike, D6 máquina de estados, D12 cifrado/retención, D7 plantillas).
- Deuda conocida: `channels.access_token` se guarda sin cifrar (solo desarrollo local; cifrar antes del piloto, D12). Autenticación de usuarios y bandeja: aún no.
