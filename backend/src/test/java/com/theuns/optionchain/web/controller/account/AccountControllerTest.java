package com.theuns.optionchain.web.controller.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.theuns.optionchain.common.web.ClientIpResolver;
import com.theuns.optionchain.common.web.RequestIdFilter;
import com.theuns.optionchain.config.PropertiesConfig;
import com.theuns.optionchain.security.ProblemSecurityHandlers;
import com.theuns.optionchain.security.SecurityConfig;
import com.theuns.optionchain.service.account.AccountService;
import com.theuns.optionchain.web.advice.GlobalExceptionHandler;
import com.theuns.optionchain.web.problem.ApiException;
import com.theuns.optionchain.web.problem.ProblemFactory;
import com.theuns.optionchain.web.problem.ProblemType;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** HTTP contract of PATCH /account/password, PATCH /account/email, POST /account/email/confirm. */
@WebMvcTest(AccountController.class)
@Import({
  PropertiesConfig.class,
  SecurityConfig.class,
  ProblemSecurityHandlers.class,
  ProblemFactory.class,
  GlobalExceptionHandler.class,
  RequestIdFilter.class,
  ClientIpResolver.class
})
@ActiveProfiles("test")
class AccountControllerTest {

  static final String TYPE = "http://localhost:8080/problems/";
  static final UUID USER = UUID.randomUUID();
  static final UUID SID = UUID.randomUUID();
  static final String CHANGE_PW =
      "{\"currentPassword\":\"old password value\",\"newPassword\":\"new password value!\"}";
  static final String CHANGE_EMAIL =
      "{\"newEmail\":\"new@example.test\",\"currentPassword\":\"old password value\"}";

  @Autowired MockMvc mvc;
  @MockitoBean AccountService account;
  @MockitoBean JwtDecoder jwtDecoder;

  MockHttpServletRequestBuilder signedIn(MockHttpServletRequestBuilder b) {
    return b.with(jwt().jwt(j -> j.subject(USER.toString()).claim("sid", SID.toString())))
        .contentType(MediaType.APPLICATION_JSON);
  }

  @Test
  void changePasswordPassesUserAndCurrentSessionAndAnswers204() throws Exception {
    mvc.perform(signedIn(patch("/api/v1/account/password")).content(CHANGE_PW))
        .andExpect(status().isNoContent());
    ArgumentCaptor<AccountService.Caller> caller =
        ArgumentCaptor.forClass(AccountService.Caller.class);
    verify(account)
        .changePassword(caller.capture(), eq("old password value"), eq("new password value!"));
    assertThat(caller.getValue().userPublicId()).isEqualTo(USER);
    assertThat(caller.getValue().sessionId()).isEqualTo(SID);
  }

  @Test
  void accountChangesNeedAJwt() throws Exception {
    mvc.perform(
            patch("/api/v1/account/password")
                .contentType(MediaType.APPLICATION_JSON)
                .content(CHANGE_PW))
        .andExpect(status().isUnauthorized())
        .andExpect(jsonPath("$.type").value(TYPE + "unauthorized"));
    mvc.perform(
            patch("/api/v1/account/email")
                .contentType(MediaType.APPLICATION_JSON)
                .content(CHANGE_EMAIL))
        .andExpect(status().isUnauthorized());
    verifyNoInteractions(account);
  }

  @Test
  void wrongCurrentPasswordIs401InvalidCredentials() throws Exception {
    doThrow(new ApiException(ProblemType.INVALID_CREDENTIALS, "Current password is incorrect."))
        .when(account)
        .changePassword(any(), anyString(), anyString());
    mvc.perform(signedIn(patch("/api/v1/account/password")).content(CHANGE_PW))
        .andExpect(status().isUnauthorized())
        .andExpect(jsonPath("$.type").value(TYPE + "invalid-credentials"));
  }

  @Test
  void changeEmailAnswers202CheckEmailAndValidatesTheAddress() throws Exception {
    mvc.perform(signedIn(patch("/api/v1/account/email")).content(CHANGE_EMAIL))
        .andExpect(status().isAccepted())
        .andExpect(content().json("{\"status\":\"CHECK_EMAIL\"}", true));
    verify(account).requestEmailChange(any(), eq("new@example.test"), eq("old password value"));
    mvc.perform(
            signedIn(patch("/api/v1/account/email"))
                .content("{\"newEmail\":\"nope\",\"currentPassword\":\"x\"}"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.type").value(TYPE + "validation-failed"));
  }

  @Test
  void confirmIsPublicAndMapsTokenAndUniquenessErrors() throws Exception {
    String body = "{\"token\":\"" + "a".repeat(43) + "\"}";
    mvc.perform(
            post("/api/v1/account/email/confirm")
                .contentType(MediaType.APPLICATION_JSON)
                .content(body))
        .andExpect(status().isOk())
        .andExpect(content().json("{\"status\":\"EMAIL_CHANGED\"}", true));
    doThrow(new ApiException(ProblemType.TOKEN_INVALID, "Link invalid or expired."))
        .doThrow(new DataIntegrityViolationException("uq_users_email_normalized"))
        .when(account)
        .confirmEmailChange(anyString(), anyString(), any());
    mvc.perform(
            post("/api/v1/account/email/confirm")
                .contentType(MediaType.APPLICATION_JSON)
                .content(body))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.type").value(TYPE + "token-invalid"));
    mvc.perform(
            post("/api/v1/account/email/confirm")
                .contentType(MediaType.APPLICATION_JSON)
                .content(body))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.type").value(TYPE + "email-unavailable"));
  }
}
