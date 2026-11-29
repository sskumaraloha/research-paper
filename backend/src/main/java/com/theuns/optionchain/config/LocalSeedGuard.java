package com.theuns.optionchain.config;

import java.util.Arrays;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.springframework.boot.autoconfigure.flyway.FlywayConfigurationCustomizer;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Component;

/**
 * Safety net for the local dev seed (Step 2.5): if a Flyway location points at {@code local-seed}
 * while the {@code local} profile is not active (or {@code prod} is), startup stops before Flyway
 * touches the database. Runs while Flyway is being configured, i.e. before migrate.
 */
@Component
public class LocalSeedGuard implements FlywayConfigurationCustomizer {

  static final String SEED_MARKER = "local-seed";

  private final Environment environment;

  public LocalSeedGuard(Environment environment) {
    this.environment = environment;
  }

  @Override
  public void customize(FluentConfiguration configuration) {
    boolean seedConfigured =
        Arrays.stream(configuration.getLocations())
            .anyMatch(location -> String.valueOf(location).contains(SEED_MARKER));
    boolean localOnly =
        environment.acceptsProfiles(Profiles.of("local"))
            && !environment.acceptsProfiles(Profiles.of("prod"));
    if (seedConfigured && !localOnly) {
      throw new IllegalStateException(
          "The local dev seed (Flyway location '"
              + SEED_MARKER
              + "') may only be used with the 'local' profile and never with 'prod'.");
    }
  }
}
