package com.theuns.optionchain.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;

/** Static checks of the local dev seed (Step 2.5). Runs from the backend/ directory (Maven). */
class LocalSeedTest {

  static final Path SEED = Path.of("src/local-seed/db/afterMigrate__seed_local_dev_user.sql");
  static final String DEV_PASSWORD = "local-dev-only-Passw0rd";

  @Test
  void seedHashIsArgon2idWithTheAuthDesignParametersAndMatchesTheDocumentedPassword()
      throws IOException {
    String sql = Files.readString(SEED);
    Matcher m = Pattern.compile("'(\\$argon2id\\$[^']+)'").matcher(sql);
    assertThat(m.find()).isTrue();
    String hash = m.group(1);
    assertThat(hash).startsWith("$argon2id$v=19$m=19456,t=2,p=1$");
    Argon2PasswordEncoder encoder = new Argon2PasswordEncoder(16, 32, 1, 19456, 2);
    assertThat(encoder.matches(DEV_PASSWORD, hash)).isTrue();
    assertThat(encoder.matches("wrong-password", hash)).isFalse();
  }

  @Test
  void seedIsClearlyMarkedAndUsesAReservedTestDomain() throws IOException {
    String sql = Files.readString(SEED);
    assertThat(sql).contains("LOCAL DEVELOPMENT SEED - NEVER FOR PRODUCTION");
    assertThat(sql).contains("'dev-user@optionchain.test'").contains("'ACTIVE'");
    assertThat(sql).contains("ON DUPLICATE KEY UPDATE"); // idempotent
    assertThat(sql).doesNotContain("VALUES(email"); // deprecated VALUES() form not used
  }

  @Test
  void theMarkerCheckRunsBeforeAnyInsert() throws IOException {
    String sql = Files.readString(SEED);
    int marker = sql.indexOf("SELECT id FROM local_dev.marker");
    assertThat(marker).isPositive().isLessThan(sql.indexOf("INSERT INTO users"));
    assertThat(Files.readString(Path.of("docker-compose.yml")))
        .contains("./src/local-seed/compose-init:/docker-entrypoint-initdb.d:ro");
    assertThat(Files.readString(Path.of("src/local-seed/compose-init/01-local-dev-marker.sh")))
        .contains("CREATE TABLE IF NOT EXISTS local_dev.marker")
        .contains("GRANT SELECT ON local_dev.*");
  }

  @Test
  void seedIsOutsideTheJarResourcesAndOnlyTheLocalProfileUsesIt() throws IOException {
    try (Stream<Path> resources = Files.walk(Path.of("src/main/resources"))) {
      assertThat(resources.map(Path::toString).filter(p -> p.contains("seed"))).isEmpty();
    }
    assertThat(Files.readString(Path.of("src/main/resources/application-local.yml")))
        .contains("filesystem:src/local-seed/db");
    for (String other :
        new String[] {"application.yml", "application-test.yml", "application-prod.yml"}) {
      assertThat(Files.readString(Path.of("src/main/resources", other)))
          .as(other)
          .doesNotContain("local-seed");
    }
  }
}
