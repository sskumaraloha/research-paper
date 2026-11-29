package com.theuns.optionchain;

import static org.assertj.core.api.Assertions.assertThat;

import com.theuns.optionchain.support.MySqlTestcontainersConfig;
import java.util.List;
import java.util.Map;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationInfo;
import org.flywaydb.core.api.MigrationState;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

/** Flyway runs every migration on an empty MySQL 8.4 at startup (DATA_DESIGN 2). */
@SpringBootTest
@Import(MySqlTestcontainersConfig.class)
@ActiveProfiles("test")
class FlywayMigrationIT {

  @Autowired Flyway flyway;
  @Autowired JdbcTemplate jdbc;

  @Test
  void baselineMigrationWasAppliedOnMySql() {
    MigrationInfo[] applied = flyway.info().applied();
    assertThat(applied).hasSize(1);
    assertThat(applied[0].getVersion().getVersion()).isEqualTo("1");
    assertThat(applied[0].getDescription()).isEqualTo("baseline");
    assertThat(applied[0].getState()).isEqualTo(MigrationState.SUCCESS);
    assertThat(flyway.info().pending()).isEmpty();

    List<Map<String, Object>> history =
        jdbc.queryForList(
            "SELECT version, script, success FROM flyway_schema_history ORDER BY installed_rank");
    assertThat(history).hasSize(1);
    assertThat(history.get(0)).containsEntry("script", "V1__baseline.sql");
    assertThat(String.valueOf(history.get(0).get("success"))).isIn("1", "true");
  }

  @Test
  void itReallyIsMySql84() {
    String version = jdbc.queryForObject("SELECT VERSION()", String.class);
    assertThat(version).startsWith("8.4.");
  }

  @Test
  void validateFindsNoDrift() {
    flyway.validate(); // throws if a migration was edited after it ran
  }
}
