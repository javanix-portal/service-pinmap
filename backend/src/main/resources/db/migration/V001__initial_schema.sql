-- ============================================================================
-- Pin-map initial schema. Edited in place until the first deploy (see CLAUDE.md); append-only afterwards.
-- ============================================================================

-- ============================================================================
-- users: minimal local owner/lock row keyed by the IdP UUID subject. No profile or credentials are stored here.
-- ============================================================================
CREATE TABLE users (
  id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  disabled_at timestamptz
);

-- ============================================================================
-- user_settings: one row per user, created with the user (locale from sign-up, timezone UTC)
-- ============================================================================
CREATE TABLE user_settings (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  timezone text NOT NULL DEFAULT 'UTC',
  locale text NOT NULL DEFAULT 'en' CHECK (locale IN ('en', 'ru', 'uk')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- cities: GeoNames cities reference data (public, owned by the geo module). Loaded by the ops Job of the chart, never by the application.
-- search_names is ',name,ascii name,alternate names,' in lower case, built by the Job, for the trigram search.
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE cities (
  geonames_id bigint PRIMARY KEY,
  name text NOT NULL,
  ascii_name text NOT NULL,
  country_code char(2) NOT NULL,
  region text,
  lat double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lon double precision NOT NULL CHECK (lon BETWEEN -180 AND 180),
  population bigint,
  search_names text NOT NULL
);

CREATE INDEX idx_cities_search_names_trgm ON cities USING gin (search_names gin_trgm_ops);
CREATE INDEX idx_cities_lat_lon ON cities(lat, lon);

-- Version of each loaded dataset; the Job writes it in the same transaction as the data. The ETag of the city index is the version of 'cities'.
CREATE TABLE datasets (
  name text PRIMARY KEY,
  version text NOT NULL,
  loaded_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- projects: a user's trips. color is the colour of the project's thread on the map (a fixed palette, the ProjectColor of the contract). cloned_from_id records the origin of a clone and survives the deletion of the origin as null.
-- ============================================================================
CREATE TABLE projects (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  color text NOT NULL CHECK (color IN ('red', 'orange', 'amber', 'green', 'teal', 'blue', 'violet', 'pink')),
  description text CHECK (length(description) <= 2000),
  cloned_from_id uuid REFERENCES projects(id) ON DELETE SET NULL,
  -- shared: true exactly while the project has an active share link (share_links, below). It belongs to the project, so that the
  -- list and the read of a project carry it without a query per project and without the project module knowing about links; the
  -- sharing module sets it through ProjectService.markShared in the transaction that creates or revokes the link.
  shared boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_projects_user_updated ON projects(user_id, updated_at DESC);
-- the foreign key on a clone's origin: deleting a project (or an account) looks for its clones
CREATE INDEX idx_projects_cloned_from ON projects(cloned_from_id) WHERE cloned_from_id IS NOT NULL;

-- ============================================================================
-- pins and connections: a project is a graph, like a thread pulled between pins on a wall map.
-- A pin carries its own place, a snapshot sent by the client; no external place id. country_code is null for a spot without a
-- city (the name is then a label typed by the user; nothing is guessed). Pins are listed in creation order (created_at, id).
-- ============================================================================
CREATE TABLE pins (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  place_name text NOT NULL CHECK (length(btrim(place_name)) BETWEEN 1 AND 120),
  country_code char(2) CHECK (country_code ~ '^[A-Z]{2}$'),
  lat double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lon double precision NOT NULL CHECK (lon BETWEEN -180 AND 180),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_pins_project_id UNIQUE (project_id, id)
);

CREATE INDEX idx_pins_project_created ON pins(project_id, created_at, id);

-- A connection joins two different pins of one project and carries a transport mode. It has no direction: the pair is stored
-- in a canonical order (pin_a_id < pin_b_id, the order of the uuid text, which is the order of the uuid bytes), and two pins have at
-- most one connection. A pin may have any number of connections and cycles are allowed. Deleting a pin deletes its connections;
-- the rule that a pin with two or more connections cannot be deleted is the service's, not the database's.
CREATE TABLE connections (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  pin_a_id uuid NOT NULL,
  pin_b_id uuid NOT NULL,
  transport text NOT NULL CHECK (transport IN ('PLANE', 'TRAIN', 'CAR', 'BUS')),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (project_id, pin_a_id) REFERENCES pins(project_id, id) ON DELETE CASCADE,
  FOREIGN KEY (project_id, pin_b_id) REFERENCES pins(project_id, id) ON DELETE CASCADE,
  CONSTRAINT ordered_pins CHECK (pin_a_id < pin_b_id),
  CONSTRAINT uq_connections_pair UNIQUE (project_id, pin_a_id, pin_b_id)
);

CREATE INDEX idx_connections_project_created ON connections(project_id, created_at, id);
CREATE INDEX idx_connections_pin_b ON connections(project_id, pin_b_id);

-- ============================================================================
-- share_links: anonymous read-only access. token is random, at least 128 bits; one active link per project.
-- ============================================================================
CREATE TABLE share_links (
  token text PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);

CREATE UNIQUE INDEX uq_share_links_one_active ON share_links(project_id) WHERE revoked_at IS NULL;
-- all links of a project, revoked ones included: deleting a project (or an account) removes them through the foreign key
CREATE INDEX idx_share_links_project ON share_links(project_id);


-- ============================================================================
-- Spring Session JDBC (schema-postgresql.sql of the spring-session-jdbc jar, verbatim; a test fails when it drifts).
-- Not user-owned data: sessions reference users only by PRINCIPAL_NAME.
-- Used with spring.session.jdbc.initialize-schema=never; Hibernate does not map these.
-- On a Spring Boot upgrade that bumps spring-session, diff against the new jar's DDL.
-- ============================================================================
CREATE TABLE SPRING_SESSION (
	PRIMARY_ID CHAR(36) NOT NULL,
	SESSION_ID CHAR(36) NOT NULL,
	CREATION_TIME BIGINT NOT NULL,
	LAST_ACCESS_TIME BIGINT NOT NULL,
	MAX_INACTIVE_INTERVAL INT NOT NULL,
	EXPIRY_TIME BIGINT NOT NULL,
	PRINCIPAL_NAME VARCHAR(100),
	CONSTRAINT SPRING_SESSION_PK PRIMARY KEY (PRIMARY_ID)
);

CREATE UNIQUE INDEX SPRING_SESSION_IX1 ON SPRING_SESSION (SESSION_ID);
CREATE INDEX SPRING_SESSION_IX2 ON SPRING_SESSION (EXPIRY_TIME);
CREATE INDEX SPRING_SESSION_IX3 ON SPRING_SESSION (PRINCIPAL_NAME);

CREATE TABLE SPRING_SESSION_ATTRIBUTES (
	SESSION_PRIMARY_ID CHAR(36) NOT NULL,
	ATTRIBUTE_NAME VARCHAR(200) NOT NULL,
	ATTRIBUTE_BYTES BYTEA NOT NULL,
	CONSTRAINT SPRING_SESSION_ATTRIBUTES_PK PRIMARY KEY (SESSION_PRIMARY_ID, ATTRIBUTE_NAME),
	CONSTRAINT SPRING_SESSION_ATTRIBUTES_FK FOREIGN KEY (SESSION_PRIMARY_ID) REFERENCES SPRING_SESSION(PRIMARY_ID) ON DELETE CASCADE
);
