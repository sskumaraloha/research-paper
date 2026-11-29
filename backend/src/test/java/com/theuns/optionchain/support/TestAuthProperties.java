package com.theuns.optionchain.support;

import com.theuns.optionchain.config.AuthProperties;
import java.time.Duration;
import java.util.List;

/** AuthProperties with the application.yml defaults, for unit tests without a Spring context. */
public final class TestAuthProperties {

  private TestAuthProperties() {}

  public static AuthProperties defaults() {
    return withLimits(5, 3);
  }

  public static AuthProperties withLimits(int registerPerIp, int perEmail) {
    return new AuthProperties(
        new AuthProperties.Argon2(16, 32, 1, 19456, 2),
        new AuthProperties.Password(12, 128, "classpath:security/common-passwords.txt"),
        new AuthProperties.EmailToken(Duration.ofHours(24)),
        new AuthProperties.RateLimits(
            new AuthProperties.Limit(registerPerIp, Duration.ofHours(1)),
            new AuthProperties.Limit(perEmail, Duration.ofHours(1)),
            new AuthProperties.Limit(10, Duration.ofHours(1)),
            new AuthProperties.Limit(20, Duration.ofHours(1))),
        List.of());
  }
}
