package com.theuns.optionchain.email;

/**
 * Mail requests published inside a transaction and sent only AFTER it commits, asynchronously
 * (AUTH_DESIGN 2: SMTP latency must not reveal which register path ran; a rolled-back request sends
 * nothing). The raw token travels only in memory to the mail - it is never stored or logged.
 */
public final class MailEvents {

  private MailEvents() {}

  /** "Confirm your email" with a fresh token. */
  public record VerificationMail(String to, String token) {
    @Override
    public String toString() {
      return "VerificationMail[to=" + to + ", token=<redacted>]";
    }
  }

  /** "Someone tried to register with your email" (address is already verified). */
  public record RegistrationAttemptNotice(String to) {}

  /** "Several failed sign-in attempts" - sent when an account enters its first lockout wait. */
  public record AccountLockedNotice(String to) {}

  /**
   * "We signed out a device because of unusual activity" - refresh-token reuse (AUTH_DESIGN 5.3).
   */
  public record SessionRevokedNotice(String to) {}
}
