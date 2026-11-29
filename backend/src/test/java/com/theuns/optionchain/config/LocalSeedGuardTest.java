package com.theuns.optionchain.config;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

class LocalSeedGuardTest {

  private static FluentConfiguration withSeed() {
    return Flyway.configure().locations("classpath:db/migration", "filesystem:src/local-seed/db");
  }

  private static LocalSeedGuard guard(String... profiles) {
    MockEnvironment env = new MockEnvironment();
    env.setActiveProfiles(profiles);
    return new LocalSeedGuard(env);
  }

  @Test
  void seedIsAllowedWithTheLocalProfile() {
    assertThatCode(() -> guard("local").customize(withSeed())).doesNotThrowAnyException();
  }

  @Test
  void seedIsRefusedWithoutTheLocalProfile() {
    for (String[] profiles : new String[][] {{}, {"test"}, {"prod"}, {"local", "prod"}}) {
      assertThatThrownBy(() -> guard(profiles).customize(withSeed()))
          .isInstanceOf(IllegalStateException.class)
          .hasMessageContaining("only be used with the 'local' profile");
    }
  }

  @Test
  void normalMigrationsAreAlwaysAllowed() {
    FluentConfiguration plain = Flyway.configure().locations("classpath:db/migration");
    assertThatCode(() -> guard("prod").customize(plain)).doesNotThrowAnyException();
  }
}
