package com.theuns.optionchain.web.controller.account;

import com.theuns.optionchain.common.web.ClientIpResolver;
import com.theuns.optionchain.service.account.AccountService;
import com.theuns.optionchain.web.controller.auth.AuthDtos.ChangeEmailRequest;
import com.theuns.optionchain.web.controller.auth.AuthDtos.ChangePasswordRequest;
import com.theuns.optionchain.web.controller.auth.AuthDtos.ConfirmEmailChangeRequest;
import com.theuns.optionchain.web.controller.auth.AuthDtos.StatusResponse;
import com.theuns.optionchain.web.problem.ApiException;
import com.theuns.optionchain.web.problem.ProblemType;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Account changes (AUTH_DESIGN 7): password and email. */
@RestController
@RequestMapping(path = "/api/v1/account", produces = MediaType.APPLICATION_JSON_VALUE)
public class AccountController {

  private final AccountService account;
  private final ClientIpResolver clientIp;

  public AccountController(AccountService account, ClientIpResolver clientIp) {
    this.account = account;
    this.clientIp = clientIp;
  }

  /** 204; other sessions revoked, this one kept - refresh to get an access token (new ver). */
  @PatchMapping(path = "/password", consumes = MediaType.APPLICATION_JSON_VALUE)
  @PreAuthorize("isAuthenticated()")
  public ResponseEntity<Void> changePassword(
      @Valid @RequestBody ChangePasswordRequest body,
      @AuthenticationPrincipal Jwt jwt,
      HttpServletRequest request) {
    account.changePassword(caller(jwt, request), body.currentPassword(), body.newPassword());
    return ResponseEntity.noContent().build();
  }

  /** 202 CHECK_EMAIL whether or not the new address is free (no enumeration). */
  @PatchMapping(path = "/email", consumes = MediaType.APPLICATION_JSON_VALUE)
  @PreAuthorize("isAuthenticated()")
  public ResponseEntity<StatusResponse> changeEmail(
      @Valid @RequestBody ChangeEmailRequest body,
      @AuthenticationPrincipal Jwt jwt,
      HttpServletRequest request) {
    account.requestEmailChange(caller(jwt, request), body.newEmail(), body.currentPassword());
    return ResponseEntity.status(HttpStatus.ACCEPTED).body(StatusResponse.CHECK_EMAIL);
  }

  /** Public: posted by the /app/confirm-email landing page with the token from the new inbox. */
  @PostMapping(path = "/email/confirm", consumes = MediaType.APPLICATION_JSON_VALUE)
  public StatusResponse confirmEmail(
      @Valid @RequestBody ConfirmEmailChangeRequest body, HttpServletRequest request) {
    try {
      account.confirmEmailChange(
          body.token(), clientIp.resolve(request), request.getHeader(HttpHeaders.USER_AGENT));
    } catch (DataIntegrityViolationException concurrentWinner) {
      throw new ApiException(
          ProblemType.EMAIL_UNAVAILABLE, "This email address is no longer available.");
    }
    return StatusResponse.EMAIL_CHANGED;
  }

  private AccountService.Caller caller(Jwt jwt, HttpServletRequest request) {
    String sid = jwt.getClaimAsString("sid");
    return new AccountService.Caller(
        UUID.fromString(jwt.getSubject()),
        sid == null ? null : UUID.fromString(sid),
        clientIp.resolve(request),
        request.getHeader(HttpHeaders.USER_AGENT));
  }
}
