package com.theuns.optionchain.web.controller.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Request/response DTOs for the public auth endpoints (API_CONTRACTS 2; unknown fields -> 400). */
public final class AuthDtos {

  private AuthDtos() {}

  /** AUTH_DESIGN 2. Password length/policy is checked by PasswordPolicy (code points, NFKC). */
  public record RegisterRequest(
      @NotBlank @Size(max = 254) @Email @Pattern(regexp = "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")
          String email,
      @NotNull @Size(max = 1024) String password,
      @Size(min = 1, max = 64) @Pattern(regexp = "^[^\\p{Cntrl}]*$") String displayName,
      @NotBlank @Size(max = 32) String acceptedTermsVersion,
      @NotBlank @Size(max = 32) String acceptedPrivacyVersion) {

    @Override
    public String toString() {
      return "RegisterRequest[email=" + email + ", password=<redacted>]";
    }
  }

  public record VerifyEmailRequest(@NotBlank @Size(max = 64) String token) {
    @Override
    public String toString() {
      return "VerifyEmailRequest[token=<redacted>]";
    }
  }

  public record ResendVerificationRequest(@NotBlank @Size(max = 254) @Email String email) {}

  /** Same body for every register/resend outcome (no enumeration). */
  public record StatusResponse(String status) {
    public static final StatusResponse CHECK_EMAIL = new StatusResponse("CHECK_EMAIL");
    public static final StatusResponse VERIFIED = new StatusResponse("VERIFIED");
  }
}
