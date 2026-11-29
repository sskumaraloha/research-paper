package com.theuns.optionchain.web.controller.auth;

import com.theuns.optionchain.common.web.ClientIpResolver;
import com.theuns.optionchain.service.auth.EmailVerificationService;
import com.theuns.optionchain.service.auth.RegisterCommand;
import com.theuns.optionchain.service.auth.RegistrationService;
import com.theuns.optionchain.web.controller.auth.AuthDtos.RegisterRequest;
import com.theuns.optionchain.web.controller.auth.AuthDtos.ResendVerificationRequest;
import com.theuns.optionchain.web.controller.auth.AuthDtos.StatusResponse;
import com.theuns.optionchain.web.controller.auth.AuthDtos.VerifyEmailRequest;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Public auth endpoints of Step 3.2 (AUTH_DESIGN 2-3). */
@RestController
@RequestMapping(
    path = "/api/v1/auth",
    consumes = MediaType.APPLICATION_JSON_VALUE,
    produces = MediaType.APPLICATION_JSON_VALUE)
public class AuthController {

  private final RegistrationService registration;
  private final EmailVerificationService verification;
  private final ClientIpResolver clientIp;

  public AuthController(
      RegistrationService registration,
      EmailVerificationService verification,
      ClientIpResolver clientIp) {
    this.registration = registration;
    this.verification = verification;
    this.clientIp = clientIp;
  }

  @PostMapping("/register")
  public ResponseEntity<StatusResponse> register(
      @Valid @RequestBody RegisterRequest body, HttpServletRequest request) {
    try {
      registration.register(
          new RegisterCommand(
              body.email(),
              body.password(),
              body.displayName(),
              body.acceptedTermsVersion(),
              body.acceptedPrivacyVersion(),
              clientIp.resolve(request),
              request.getHeader(HttpHeaders.USER_AGENT)));
    } catch (DataIntegrityViolationException concurrentDuplicate) {
      // Two simultaneous registrations of the same new email: the loser gets the same answer.
    }
    return accepted();
  }

  @PostMapping("/verify-email")
  public StatusResponse verifyEmail(
      @Valid @RequestBody VerifyEmailRequest body, HttpServletRequest request) {
    verification.verify(
        body.token(), clientIp.resolve(request), request.getHeader(HttpHeaders.USER_AGENT));
    return StatusResponse.VERIFIED;
  }

  @PostMapping("/resend-verification")
  public ResponseEntity<StatusResponse> resendVerification(
      @Valid @RequestBody ResendVerificationRequest body, HttpServletRequest request) {
    verification.resend(body.email(), clientIp.resolve(request));
    return accepted();
  }

  private static ResponseEntity<StatusResponse> accepted() {
    return ResponseEntity.status(HttpStatus.ACCEPTED).body(StatusResponse.CHECK_EMAIL);
  }
}
