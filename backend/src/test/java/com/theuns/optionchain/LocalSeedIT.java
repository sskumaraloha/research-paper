package com.theuns.optionchain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.theuns.optionchain.support.MySqlTestcontainersConfig;
import java.util.Map;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

/** V2 users table + the local dev seed callback on real MySQL 8.4 (needs Docker). */
@Testcontainers
class LocalSeedIT {

  @Container
  static final MySQLContainer<?> MYSQL =
      new MySQLContainer<>(DockerImageName.parse(MySqlTestcontainersConfig.MYSQL_IMAGE));

  static JdbcTemplate jdbc;
  static Flyway flyway;

  @BeforeAll
  static void migrateTwice() throws Exception {
    // Without the marker the seed must refuse to run (Step 2.7 safety stop).
    Flyway noMarker =
        Flyway.configure()
            .dataSource(MYSQL.getJdbcUrl(), MYSQL.getUsername(), MYSQL.getPassword())
            .locations("classpath:db/migration", "filesystem:src/local-seed/db")
            .load();
    assertThatThrownBy(noMarker::migrate).hasStackTraceContaining("local_dev");
    // Same marker the docker-compose init script creates (MySQLContainer root password = password).
    var result =
        MYSQL.execInContainer(
            "mysql",
            "-uroot",
            "-p" + MYSQL.getPassword(),
            "-e",
            "CREATE DATABASE local_dev; CREATE TABLE local_dev.marker (id INT PRIMARY KEY, note"
                + " VARCHAR(100) NOT NULL); INSERT INTO local_dev.marker VALUES (1, 'it');"
                + " GRANT SELECT ON local_dev.* TO '"
                + MYSQL.getUsername()
                + "'@'%';");
    assertThat(result.getExitCode()).as(result.getStderr()).isZero();
    flyway =
        Flyway.configure()
            .dataSource(MYSQL.getJdbcUrl(), MYSQL.getUsername(), MYSQL.getPassword())
            .locations("classpath:db/migration", "filesystem:src/local-seed/db")
            .load();
    flyway.migrate();
    flyway.migrate(); // callback runs again: must stay idempotent
    jdbc =
        new JdbcTemplate(
            new DriverManagerDataSource(
                MYSQL.getJdbcUrl(), MYSQL.getUsername(), MYSQL.getPassword()));
  }

  @Test
  void theFailedMarkerlessAttemptInsertedNothingExtra() {
    assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM users", Integer.class)).isEqualTo(1);
  }

  @Test
  void exactlyOneVerifiedActiveSeedUserExists() {
    Map<String, Object> row =
        jdbc.queryForMap(
            "SELECT COUNT(*) AS n, MAX(status) AS status, MAX(email_verified_at IS NOT NULL) AS v,"
                + " MAX(HEX(public_id)) AS pid FROM users WHERE email_normalized = ?",
            "dev-user@optionchain.test");
    assertThat(((Number) row.get("n")).intValue()).isEqualTo(1);
    assertThat(row.get("status")).isEqualTo("ACTIVE");
    assertThat(((Number) row.get("v")).intValue()).isEqualTo(1);
    assertThat(row.get("pid")).isEqualTo("019AD0A0000070008000000000000001");
  }

  @Test
  void migrationsAreAppliedAndTheSeedIsNotAMigration() {
    assertThat(flyway.info().applied())
        .extracting(i -> i.getVersion().getVersion())
        .containsExactly("1", "2", "3", "4", "5", "6", "7");
  }

  @Test
  void statusCheckIsCaseSensitive() {
    assertThatThrownBy(
            () ->
                jdbc.update(
                    "INSERT INTO users (public_id, email, email_normalized, email_verified_at,"
                        + " status, token_version, mfa_enabled, created_at, updated_at) VALUES"
                        + " (UNHEX(REPLACE(UUID(),'-','')), 'y@t.test', 'y@t.test',"
                        + " UTC_TIMESTAMP(6), 'active', 0, FALSE, UTC_TIMESTAMP(6),"
                        + " UTC_TIMESTAMP(6))"))
        .isInstanceOf(DataAccessException.class)
        .hasStackTraceContaining("ck_users_status");
  }

  @Test
  void checkConstraintsHold() {
    assertThatThrownBy(
            () ->
                jdbc.update(
                    "INSERT INTO users (public_id, email, email_normalized, status, token_version,"
                        + " mfa_enabled, created_at, updated_at) VALUES"
                        + " (UNHEX(REPLACE(UUID(),'-','')), 'x@t.test', 'x@t.test', 'ACTIVE', 0,"
                        + " FALSE, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6))"))
        .as("ACTIVE without email_verified_at violates ck_users_verified")
        // MySQL reports CHECK violations as error 3819 / SQLSTATE HY000, which Spring does not map
        // to DataIntegrityViolationException (Step 2.7 review) - assert the constraint name
        // instead.
        .isInstanceOf(DataAccessException.class)
        .hasStackTraceContaining("ck_users_verified");
  }
}
