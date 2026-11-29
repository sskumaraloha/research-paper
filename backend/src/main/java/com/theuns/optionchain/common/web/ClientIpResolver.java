package com.theuns.optionchain.common.web;

import com.theuns.optionchain.config.AuthProperties;
import jakarta.servlet.http.HttpServletRequest;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.List;
import java.util.Set;
import org.springframework.stereotype.Component;

/**
 * Client IP for rate limits and consent/security records (AUTH_DESIGN 12): the socket address,
 * unless it is a configured trusted proxy - then the right-most X-Forwarded-For entry that is not
 * itself a trusted proxy. Never trusts the header from an arbitrary client (spoofing).
 */
@Component
public class ClientIpResolver {

  private final Set<String> trustedProxies;

  public ClientIpResolver(AuthProperties properties) {
    this.trustedProxies =
        Set.copyOf(
            properties.trustedProxies().stream()
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList());
  }

  public String resolve(HttpServletRequest request) {
    String remote = request.getRemoteAddr();
    if (!trustedProxies.contains(remote)) {
      return remote;
    }
    String forwarded = request.getHeader("X-Forwarded-For");
    if (forwarded == null || forwarded.isBlank()) {
      return remote;
    }
    List<String> hops = List.of(forwarded.split(","));
    for (int i = hops.size() - 1; i >= 0; i--) {
      String hop = hops.get(i).trim();
      if (!hop.isEmpty() && !trustedProxies.contains(hop) && isIpLiteral(hop)) {
        return hop;
      }
    }
    return remote;
  }

  /** IP bytes for VARBINARY(16) columns (4 bytes IPv4, 16 bytes IPv6), or null. */
  public static byte[] toBytes(String ip) {
    if (ip == null || !isIpLiteral(ip)) {
      return null;
    }
    try {
      return InetAddress.getByName(ip).getAddress();
    } catch (UnknownHostException e) {
      return null;
    }
  }

  /** Literal check without DNS lookups. */
  static boolean isIpLiteral(String value) {
    return value.matches("^[0-9]{1,3}(\\.[0-9]{1,3}){3}$")
        || value.matches("^[0-9a-fA-F:.]{2,45}$") && value.contains(":");
  }
}
