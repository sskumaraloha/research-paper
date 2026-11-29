package com.theuns.optionchain.security;

import com.theuns.optionchain.config.AppProperties;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;
import org.springframework.security.web.header.writers.StaticHeadersWriter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

/**
 * Security baseline (Step 2.4, CLAUDE.md B4, AUTH_DESIGN 11).
 *
 * <ul>
 *   <li>Stateless: no HTTP session, no cookies, CSRF off (bearer tokens only - AUTH_DESIGN 11).
 *   <li>Deny by default. Open: health/liveness/readiness, the future {@code /api/v1/auth/**}
 *       endpoints (no controllers yet, so they answer 404), and {@code /error}.
 *   <li>Security headers on; CORS only for the configured extension origins.
 * </ul>
 *
 * JWT validation (resource server) is added with login (ADR-015).
 */
@Configuration(proxyBeanMethods = false)
@EnableWebSecurity
public class SecurityConfig {

  /** Strict CSP for a JSON API: nothing may load, nothing may frame it. */
  public static final String CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'";

  @Bean
  SecurityFilterChain apiSecurity(HttpSecurity http, ProblemSecurityHandlers handlers)
      throws Exception {
    http.csrf(AbstractHttpConfigurer::disable)
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .httpBasic(AbstractHttpConfigurer::disable)
        .formLogin(AbstractHttpConfigurer::disable)
        .logout(AbstractHttpConfigurer::disable)
        .requestCache(AbstractHttpConfigurer::disable)
        .cors(Customizer.withDefaults())
        .authorizeHttpRequests(
            auth ->
                auth.requestMatchers(
                        HttpMethod.GET,
                        "/actuator/health",
                        "/actuator/health/liveness",
                        "/actuator/health/readiness")
                    .permitAll()
                    .requestMatchers("/api/v1/auth/**")
                    .permitAll()
                    .requestMatchers("/error")
                    .permitAll()
                    .anyRequest()
                    .denyAll())
        .exceptionHandling(
            e ->
                e.authenticationEntryPoint(handlers.entryPoint())
                    .accessDeniedHandler(handlers.accessDeniedHandler()))
        .headers(
            h ->
                h.contentSecurityPolicy(csp -> csp.policyDirectives(CSP))
                    .frameOptions(f -> f.deny())
                    .referrerPolicy(
                        r -> r.policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.NO_REFERRER))
                    .httpStrictTransportSecurity(
                        hsts -> hsts.includeSubDomains(true).maxAgeInSeconds(31_536_000))
                    .addHeaderWriter(
                        new StaticHeadersWriter(
                            "Permissions-Policy", "camera=(), microphone=(), geolocation=()"))
                    .addHeaderWriter(
                        new StaticHeadersWriter("Cross-Origin-Resource-Policy", "same-origin")));
    return http.build();
  }

  /** CORS for /api/** only, exactly the configured extension origins (AUTH_DESIGN 11). */
  @Bean
  CorsConfigurationSource corsConfigurationSource(AppProperties properties) {
    CorsConfiguration api = new CorsConfiguration();
    api.setAllowedOrigins(List.copyOf(properties.cors().allowedOrigins()));
    api.setAllowedMethods(List.of("GET", "POST", "PATCH", "DELETE"));
    api.setAllowedHeaders(List.of("Authorization", "Content-Type"));
    api.setExposedHeaders(List.of("Retry-After", "X-Request-Id"));
    api.setAllowCredentials(false);
    api.setMaxAge(properties.cors().maxAge());
    UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
    source.registerCorsConfiguration("/api/**", api);
    return source;
  }
}
