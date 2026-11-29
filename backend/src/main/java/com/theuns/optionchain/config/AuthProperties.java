package com.theuns.optionchain.config;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.Duration;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * Auth settings (AUTH_DESIGN 0, 12). Defaults live in application.yml; every value can be
 * overridden per environment (A5: no hard-coded policy numbers).
 */
@Validated
@ConfigurationProperties(prefix = "app.auth")
public record AuthProperties(
    @NotNull @Valid Argon2 argon2,
    @NotNull @Valid Password password,
    @NotNull @Valid EmailToken emailToken,
    @NotNull @Valid RateLimits rateLimits,
    /* Proxies whose X-Forwarded-For is trusted for the client IP; empty = socket address. */
    @NotNull List<String> trustedProxies) {

  /** Argon2id (OWASP minimum m=19 MiB, t=2, p=1 - AUTH_DESIGN 0). */
  public record Argon2(
      @Min(16) int saltLength,
      @Min(32) int hashLength,
      @Min(1) int parallelism,
      @Min(19456) int memoryKib,
      @Min(2) int iterations) {}

  public record Password(
      @Min(12) int minLength, @Min(64) @Max(1024) int maxLength, @NotBlank String denyList) {}

  public record EmailToken(@NotNull Duration verifyTtl) {}

  /** "count per period" limits, e.g. register per IP 5 / PT1H. */
  public record RateLimits(
      @NotNull @Valid Limit registerPerIp,
      @NotNull @Valid Limit perEmail,
      @NotNull @Valid Limit resendPerIp,
      @NotNull @Valid Limit verifyPerIp) {}

  public record Limit(@Min(1) int capacity, @NotNull Duration period) {}
}
