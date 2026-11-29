package com.theuns.optionchain.email;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Map;
import org.junit.jupiter.api.Test;

class MailTemplatesTest {

  @Test
  void rendersBothPartsAndEscapesHtml() {
    EmailMessage m =
        new MailTemplates()
            .render(
                "verify-email",
                "a@example.test",
                "Confirm",
                Map.of("link", "https://x.test/app/verify-email#token=abc&<b>"));
    assertThat(m.text()).contains("https://x.test/app/verify-email#token=abc&<b>");
    assertThat(m.html()).contains("token=abc&amp;&lt;b&gt;").doesNotContain("<b>\"");
    assertThat(m.html()).doesNotContain("{{");
  }

  @Test
  void unfilledPlaceholderFailsInsteadOfSendingABrokenMail() {
    assertThatThrownBy(() -> MailTemplates.fill("Hi {{name}}", Map.of(), false))
        .isInstanceOf(IllegalStateException.class);
  }

  @Test
  void verificationMailTextNeverContainsTheEventTokenInToString() {
    assertThat(new MailEvents.VerificationMail("a@b.test", "SECRET-TOKEN").toString())
        .doesNotContain("SECRET-TOKEN");
  }
}
