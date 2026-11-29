#!/bin/bash
# LOCAL DEVELOPMENT ONLY (Step 2.7). Run once by the MySQL image when docker-compose creates the
# database (/docker-entrypoint-initdb.d). Creates the marker that the dev seed requires: a
# separate schema `local_dev` (NOT in `optionchain`, so Flyway still sees an empty schema).
# No production database has it, so the seed fails there before inserting anything.
set -euo pipefail
mysql -uroot -p"${MYSQL_ROOT_PASSWORD}" <<SQL
CREATE DATABASE IF NOT EXISTS local_dev;
CREATE TABLE IF NOT EXISTS local_dev.marker (
  id INT NOT NULL PRIMARY KEY,
  note VARCHAR(100) NOT NULL
);
INSERT IGNORE INTO local_dev.marker (id, note) VALUES (1, 'docker-compose local development database');
GRANT SELECT ON local_dev.* TO '${MYSQL_USER}'@'%';
SQL
