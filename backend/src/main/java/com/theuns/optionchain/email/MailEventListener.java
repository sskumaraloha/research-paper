package com.theuns.optionchain.email;

import com.theuns.optionchain.config.AppProperties;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Sends queued mail after commit, on the mail executor. Failures are logged, never shown to users.
 */
@Component
public class MailEventListener {

  private static final Logger log = LoggerFactory.getLogger(MailEventListener.class);

  private final EmailService email;
  private final MailTemplates templates;
  private final String baseUrl;

  public MailEventListener(EmailService email, MailTemplates templates, AppProperties properties) {
    this.email = email;
    this.templates = templates;
    String base = properties.apiBaseUrl().toString();
    this.baseUrl = base.endsWith("/") ? base.substring(0, base.length() - 1) : base;
  }

  @Async("mailExecutor")
  @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
  public void on(MailEvents.VerificationMail event) {
    // Link base from config, never from the Host header (T-MAIL-05); token in the fragment
    // (never sent to servers or Referer, T-MAIL-01).
    String link = baseUrl + "/app/verify-email#token=" + event.token();
    send(
        templates.render(
            "verify-email", event.to(), "Confirm your email address", Map.of("link", link)),
        "verification");
  }

  @Async("mailExecutor")
  @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
  public void on(MailEvents.RegistrationAttemptNotice event) {
    send(
        templates.render(
            "registration-attempt",
            event.to(),
            "Someone tried to create an account with your email",
            Map.of("signInHint", "Open the extension and sign in, or reset your password.")),
        "registration-attempt");
  }

  @Async("mailExecutor")
  @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
  public void on(MailEvents.AccountLockedNotice event) {
    send(
        templates.render("account-locked", event.to(), "Several failed sign-in attempts", Map.of()),
        "account-locked");
  }

  @Async("mailExecutor")
  @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
  public void on(MailEvents.SessionRevokedNotice event) {
    send(
        templates.render(
            "session-revoked", event.to(), "We signed out a device for your safety", Map.of()),
        "session-revoked");
  }

  private void send(EmailMessage message, String kind) {
    try {
      email.send(message);
      log.info("mail sent: {}", kind);
    } catch (RuntimeException e) {
      log.error("mail sending failed: {}", kind, e);
    }
  }
}
