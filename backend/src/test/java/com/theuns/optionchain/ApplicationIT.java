package com.theuns.optionchain;

import static org.assertj.core.api.Assertions.assertThat;

import com.theuns.optionchain.common.web.RequestIdFilter;
import com.theuns.optionchain.config.AppProperties;
import com.theuns.optionchain.support.MySqlTestcontainersConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.actuate.health.CompositeHealth;
import org.springframework.boot.actuate.health.HealthComponent;
import org.springframework.boot.actuate.health.HealthEndpoint;
import org.springframework.boot.actuate.health.Status;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.ActiveProfiles;

/** Full application on a random port against MySQL 8.4 in Testcontainers. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(MySqlTestcontainersConfig.class)
@ActiveProfiles("test")
class ApplicationIT {

  @Autowired TestRestTemplate http;
  @Autowired AppProperties properties;
  @Autowired HealthEndpoint healthEndpoint;

  @Test
  void contextLoadsWithValidatedProperties() {
    assertThat(properties.cors().allowedOrigins())
        .containsExactly("chrome-extension://meifdjhfogjajeieamkoadpeigcaglpp");
  }

  @Test
  void healthIsUpAndShowsNoDetails() {
    ResponseEntity<String> response = http.getForEntity("/actuator/health", String.class);
    assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
    assertThat(response.getBody()).isEqualTo("{\"status\":\"UP\"}");
  }

  @Test
  void livenessAndReadinessAreUp() {
    for (String path : new String[] {"/actuator/health/liveness", "/actuator/health/readiness"}) {
      ResponseEntity<String> response = http.getForEntity(path, String.class);
      assertThat(response.getStatusCode()).as(path).isEqualTo(HttpStatus.OK);
      assertThat(response.getBody()).as(path).isEqualTo("{\"status\":\"UP\"}");
    }
  }

  @Test
  void readinessIncludesTheDatabaseCheck() {
    HealthComponent readiness = healthEndpoint.healthForPath("readiness");
    assertThat(readiness).isInstanceOf(CompositeHealth.class);
    CompositeHealth composite = (CompositeHealth) readiness;
    assertThat(composite.getComponents()).containsKeys("db", "readinessState");
    assertThat(composite.getComponents().get("db").getStatus()).isEqualTo(Status.UP);
  }

  @Test
  void deniedRouteAnswersProblemJsonOverRealHttp() {
    ResponseEntity<String> response = http.getForEntity("/api/v1/account", String.class);
    assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    assertThat(response.getHeaders().getContentType())
        .isEqualTo(MediaType.APPLICATION_PROBLEM_JSON);
    String requestId = response.getHeaders().getFirst(RequestIdFilter.HEADER);
    assertThat(requestId).isNotBlank();
    assertThat(response.getBody())
        .contains("/problems/unauthorized")
        .contains("\"correlationId\":\"" + requestId + "\"");
  }

  @Test
  void unknownAuthPathIsProblemNotFound() {
    ResponseEntity<String> response = http.getForEntity("/api/v1/auth/nothing-here", String.class);
    assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    assertThat(response.getBody()).contains("/problems/not-found");
  }
}
