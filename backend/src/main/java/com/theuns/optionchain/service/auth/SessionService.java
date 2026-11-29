package com.theuns.optionchain.service.auth;

import com.theuns.optionchain.common.id.UuidV7;
import com.theuns.optionchain.common.web.ClientIpResolver;
import com.theuns.optionchain.config.AuthProperties;
import com.theuns.optionchain.domain.RefreshToken;
import com.theuns.optionchain.domain.RevokeReason;
import com.theuns.optionchain.domain.SecurityEvent;
import com.theuns.optionchain.domain.SecurityEventType;
import com.theuns.optionchain.domain.User;
import com.theuns.optionchain.email.MailEvents;
import com.theuns.optionchain.repo.RefreshTokenRepository;
import com.theuns.optionchain.repo.SecurityEventRepository;
import com.theuns.optionchain.repo.UserRepository;
import com.theuns.optionchain.security.jwt.JwtService;
import com.theuns.optionchain.security.ratelimit.RateLimiter;
import com.theuns.optionchain.service.auth.AuthResults.RefreshInvalid;
import com.theuns.optionchain.service.auth.AuthResults.RefreshResult;
import com.theuns.optionchain.service.auth.AuthResults.RefreshReused;
import com.theuns.optionchain.service.auth.AuthResults.Refreshed;
import com.theuns.optionchain.service.auth.AuthResults.Tokens;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sessions = refresh-token families (AUTH_DESIGN 5.3, 14.1): start on login, rotate on every
 * refresh, reuse detection, logout (one family) and logout-all.
 */
@Service
public class SessionService {

  private final RefreshTokenRepository refreshTokens;
  private final UserRepository users;
  private final SecurityEventRepository events;
  private final RefreshTokens tokens;
  private final JwtService jwt;
  private final RateLimiter rateLimiter;
  private final ApplicationEventPublisher publisher;
  private final AuthProperties auth;
  private final Clock clock;

  public SessionService(
      RefreshTokenRepository refreshTokens,
      UserRepository users,
      SecurityEventRepository events,
      RefreshTokens tokens,
      JwtService jwt,
      RateLimiter rateLimiter,
      ApplicationEventPublisher publisher,
      AuthProperties auth,
      Clock clock) {
    this.refreshTokens = refreshTokens;
    this.users = users;
    this.events = events;
    this.tokens = tokens;
    this.jwt = jwt;
    this.rateLimiter = rateLimiter;
    this.publisher = publisher;
    this.auth = auth;
    this.clock = clock;
  }

  /** New family + first refresh token + access token (called by login inside its transaction). */
  public Tokens startSession(
      User user, String deviceLabel, byte[] ip, String userAgent, Instant now) {
    enforceFamilyLimit(user, now);
    UUID familyId = UuidV7.next(clock);
    Instant familyEnd = now.plus(auth.refreshToken().absoluteLifetime());
    String raw = tokens.newToken();
    RefreshToken token =
        refreshTokens.save(
            RefreshToken.startFamily(
                user,
                familyId,
                tokens.hash(raw),
                now,
                min(now.plus(auth.refreshToken().idleTimeout()), familyEnd),
                familyEnd,
                deviceLabel,
                ip,
                userAgent));
    return tokensFor(user, familyId, raw, token.getExpiresAt(), now);
  }

  /**
   * AUTH_DESIGN 14.1: lock the row (FOR UPDATE) -> checks -> new token in the same family -> old
   * one rotated. A rotated token presented again = reuse: the whole family is revoked, an event is
   * written and a notice mailed (all committed - the result is returned, not thrown).
   */
  @Transactional
  public RefreshResult refresh(String raw, String clientIp) {
    rateLimiter.consume("refresh-ip:" + clientIp, auth.rateLimits().refreshPerIp());
    if (!tokens.looksValid(raw)) {
      return new RefreshInvalid();
    }
    Instant now = clock.instant();
    Optional<RefreshToken> found = refreshTokens.findByTokenHashForUpdate(tokens.hash(raw));
    if (found.isEmpty()) {
      return new RefreshInvalid();
    }
    RefreshToken current = found.get();
    User user = current.getUser();
    if (current.getRotatedAt() != null) {
      // Read what we need BEFORE the bulk update clears the persistence context.
      Long userId = user.getId();
      String email = user.getEmail();
      UUID familyId = current.getFamilyId();
      int revoked = refreshTokens.revokeFamily(familyId, RevokeReason.REUSE, now);
      if (revoked > 0) {
        events.save(
            SecurityEvent.of(
                users.getReferenceById(userId),
                SecurityEventType.REFRESH_TOKEN_REUSE,
                now,
                ClientIpResolver.toBytes(clientIp),
                null,
                Map.of("familyId", familyId.toString())));
        publisher.publishEvent(new MailEvents.SessionRevokedNotice(email));
      }
      return new RefreshReused();
    }
    if (current.getRevokedAt() != null || !current.getExpiresAt().isAfter(now)) {
      // Revoked by logout / expired: plainly invalid (no "unusual activity" alarm for stale
      // clients).
      return new RefreshInvalid();
    }
    rateLimiter.consume(
        "refresh-family:" + current.getFamilyId(), auth.rateLimits().refreshPerFamily());
    String nextRaw = tokens.newToken();
    RefreshToken next =
        refreshTokens.save(
            current.rotate(tokens.hash(nextRaw), now, now.plus(auth.refreshToken().idleTimeout())));
    return new Refreshed(tokensFor(user, current.getFamilyId(), nextRaw, next.getExpiresAt(), now));
  }

  /** Revokes the presented family if it belongs to the caller; unknown tokens are ignored (204). */
  @Transactional
  public void logout(UUID userPublicId, String raw) {
    if (!tokens.looksValid(raw)) {
      return;
    }
    Instant now = clock.instant();
    refreshTokens
        .findByTokenHashForUpdate(tokens.hash(raw))
        .filter(t -> t.getUser().getPublicId().equals(userPublicId))
        .ifPresent(
            t -> {
              Long userId = t.getUser().getId();
              UUID familyId = t.getFamilyId();
              if (refreshTokens.revokeFamily(familyId, RevokeReason.LOGOUT, now) > 0) {
                events.save(
                    SecurityEvent.of(
                        users.getReferenceById(userId),
                        SecurityEventType.LOGOUT,
                        now,
                        null,
                        null,
                        Map.of("familyId", familyId.toString())));
              }
            });
  }

  /** Every family revoked + token_version++ (all access tokens stop validating). */
  @Transactional
  public void logoutAll(UUID userPublicId) {
    Instant now = clock.instant();
    users
        .findByPublicId(userPublicId)
        .ifPresent(
            user -> {
              Long userId = user.getId();
              refreshTokens.revokeAllForUser(userId, RevokeReason.LOGOUT_ALL, now);
              User managed = users.findById(userId).orElseThrow(); // reload after the bulk update
              managed.incrementTokenVersion(now);
              events.save(
                  SecurityEvent.of(managed, SecurityEventType.LOGOUT_ALL, now, null, null, null));
            });
  }

  /** At most familyLimit active sessions per user: the oldest are revoked (FAMILY_LIMIT). */
  private void enforceFamilyLimit(User user, Instant now) {
    if (user.getId() == null) {
      return;
    }
    List<RefreshToken> active = refreshTokens.findActiveForUser(user.getId(), now);
    int limit = auth.refreshToken().familyLimit();
    for (int i = limit - 1;
        i < active.size();
        i++) { // newest first; keep limit-1, the new one is +1
      refreshTokens.revokeFamily(active.get(i).getFamilyId(), RevokeReason.FAMILY_LIMIT, now);
    }
  }

  private Tokens tokensFor(
      User user, UUID familyId, String refreshRaw, Instant refreshExpiresAt, Instant authTime) {
    JwtService.AccessToken access = jwt.issue(user, authTime, familyId);
    return new Tokens(
        access.value(),
        access.expiresAt(),
        refreshRaw,
        refreshExpiresAt,
        user.getPublicId(),
        user.getDisplayName(),
        user.getEmailVerifiedAt() != null,
        user.isMfaEnabled());
  }

  private static Instant min(Instant a, Instant b) {
    return a.isBefore(b) ? a : b;
  }
}
