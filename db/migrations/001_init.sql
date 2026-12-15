-- Esquema compartido con tenant_id (decisión D1, a confirmar con el spike).
-- Las referencias entre tablas usan clave compuesta (tenant_id, id): la base de datos
-- impide por sí misma que una fila de un tenant apunte a datos de otro.
-- Los vectores (DocumentoConocimiento) viven en Qdrant, una colección por tenant.

CREATE TABLE tenants (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(160) NOT NULL,
  status        ENUM('incomplete','active','suspended') NOT NULL DEFAULT 'incomplete',
  plan          VARCHAR(40) NULL,
  contact_email VARCHAR(190) NULL,
  referral_threshold ENUM('medium','high') NOT NULL DEFAULT 'high',
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE users (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id     BIGINT UNSIGNED NOT NULL,
  email         VARCHAR(190) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('agent','supervisor') NOT NULL,
  failed_logins INT NOT NULL DEFAULT 0,
  locked_until  TIMESTAMP NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_tenant_id (tenant_id, id),
  UNIQUE KEY uq_users_email (tenant_id, email),
  CONSTRAINT fk_users_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
) ENGINE=InnoDB;

CREATE TABLE channels (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  type            ENUM('whatsapp','instagram','messenger') NOT NULL DEFAULT 'whatsapp',
  external_id     VARCHAR(64) NOT NULL,          -- phone_number_id de Meta
  access_token    VARBINARY(1024) NULL,          -- PENDIENTE: cifrar en reposo (D12)
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_channels_tenant_id (tenant_id, id),
  -- Un phone_number_id pertenece a un solo tenant: así se resuelve el tenant de un webhook.
  UNIQUE KEY uq_channels_external (type, external_id),
  CONSTRAINT fk_channels_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
) ENGINE=InnoDB;

CREATE TABLE products (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id   BIGINT UNSIGNED NOT NULL,
  sku         VARCHAR(80) NOT NULL,
  name        VARCHAR(200) NOT NULL,
  price       DECIMAL(12,2) NOT NULL,
  stock       INT NOT NULL DEFAULT 0,
  variants    JSON NULL,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_products_tenant_id (tenant_id, id),
  UNIQUE KEY uq_products_sku (tenant_id, sku),
  CONSTRAINT fk_products_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
) ENGINE=InnoDB;

CREATE TABLE leads (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id   BIGINT UNSIGNED NOT NULL,
  phone       VARCHAR(32) NOT NULL,              -- dato sensible
  name        VARCHAR(160) NULL,
  opt_in      TINYINT(1) NOT NULL DEFAULT 0,
  opt_in_at   TIMESTAMP NULL,
  stage       VARCHAR(40) NOT NULL DEFAULT 'new', -- estados definitivos: decisión D6
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_leads_tenant_id (tenant_id, id),
  UNIQUE KEY uq_leads_phone (tenant_id, phone),
  CONSTRAINT fk_leads_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
) ENGINE=InnoDB;

CREATE TABLE conversations (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id         BIGINT UNSIGNED NOT NULL,
  lead_id           BIGINT UNSIGNED NOT NULL,
  channel_id        BIGINT UNSIGNED NOT NULL,
  assigned_user_id  BIGINT UNSIGNED NULL,
  status            ENUM('ai','unassigned','in_progress','won','lost') NOT NULL DEFAULT 'ai',
  referral_reason   VARCHAR(255) NULL,
  window_expires_at TIMESTAMP NULL,              -- fin de la ventana de 24 h
  created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_conv_tenant_id (tenant_id, id),
  KEY ix_conv_status (tenant_id, status),
  CONSTRAINT fk_conv_lead    FOREIGN KEY (tenant_id, lead_id)          REFERENCES leads(tenant_id, id),
  CONSTRAINT fk_conv_channel FOREIGN KEY (tenant_id, channel_id)       REFERENCES channels(tenant_id, id),
  CONSTRAINT fk_conv_user    FOREIGN KEY (tenant_id, assigned_user_id) REFERENCES users(tenant_id, id)
) ENGINE=InnoDB;

CREATE TABLE messages (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id         BIGINT UNSIGNED NOT NULL,
  conversation_id   BIGINT UNSIGNED NOT NULL,
  direction         ENUM('in','out') NOT NULL,
  sender            ENUM('lead','ai','agent') NOT NULL,
  body              TEXT NULL,
  wa_message_id     VARCHAR(128) NULL,           -- id de Meta: base de la idempotencia
  template_name     VARCHAR(120) NULL,
  delivery_status   ENUM('received','pending','sent','failed') NOT NULL DEFAULT 'received',
  error             VARCHAR(255) NULL,
  created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  -- Idempotencia: Meta reintenta webhooks; el mismo mensaje nunca se guarda dos veces.
  UNIQUE KEY uq_messages_wa (tenant_id, wa_message_id),
  KEY ix_messages_conv (tenant_id, conversation_id, created_at),
  CONSTRAINT fk_messages_conv FOREIGN KEY (tenant_id, conversation_id) REFERENCES conversations(tenant_id, id)
) ENGINE=InnoDB;

CREATE TABLE templates (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id     BIGINT UNSIGNED NOT NULL,
  name          VARCHAR(120) NOT NULL,
  category      ENUM('marketing','utility','authentication') NOT NULL,
  language      VARCHAR(10) NOT NULL DEFAULT 'es',
  body          TEXT NOT NULL,
  meta_status   ENUM('draft','pending','approved','rejected') NOT NULL DEFAULT 'draft',
  PRIMARY KEY (id),
  UNIQUE KEY uq_templates_name (tenant_id, name, language),
  CONSTRAINT fk_templates_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
) ENGINE=InnoDB;

CREATE TABLE referral_rules (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id   BIGINT UNSIGNED NOT NULL,
  name        VARCHAR(160) NOT NULL,
  pattern     VARCHAR(255) NOT NULL,             -- regla propia del tenant (p. ej. convenios)
  active      TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  CONSTRAINT fk_rules_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
) ENGINE=InnoDB;

CREATE TABLE usage_costs (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id        BIGINT UNSIGNED NOT NULL,
  conversation_id  BIGINT UNSIGNED NULL,
  kind             ENUM('llm_tokens','wa_template') NOT NULL,
  tokens_in        INT NULL,
  tokens_out       INT NULL,
  template_category ENUM('marketing','utility','authentication') NULL,
  estimated_cost   DECIMAL(12,6) NOT NULL DEFAULT 0,
  created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_usage_tenant (tenant_id, created_at),
  CONSTRAINT fk_usage_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
) ENGINE=InnoDB;
