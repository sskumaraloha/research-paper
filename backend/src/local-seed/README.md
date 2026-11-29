# LOCAL DEVELOPMENT SEED - NEVER FOR PRODUCTION

Used only by the `local` Spring profile (`application-local.yml`) and `make migrate`, through
the Flyway location `filesystem:src/local-seed/db`. It lives outside `src/main/resources`, so it
is **not packaged in the application jar**. `LocalSeedGuard` stops startup if this location is
configured together with the `prod` profile. Second, independent stop (Step 2.7): the seed's first
statement reads `local_dev.marker`, which only the docker-compose database has
(`compose-init/01-local-dev-marker.sh`); on any other database the callback fails before inserting.
An existing local volume created before Step 2.7 lacks the marker: `make down V=1 && make up`.

`db/afterMigrate__seed_local_dev_user.sql` is a Flyway *callback* (not a migration): it runs
after every migrate, is idempotent, is not checksummed and may be edited when the schema changes.

Seed user (fake, local only - see docs/LOCAL_SETUP.md):

| Field | Value |
|---|---|
| Email | `dev-user@optionchain.test` (`.test` is a reserved TLD - mail can never be delivered) |
| Password | `local-dev-only-Passw0rd` (Argon2id hash in the SQL; `LocalSeedTest` proves it matches) |
| Status | `ACTIVE`, email verified |
