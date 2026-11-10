package io.spring.application;

import io.spring.core.user.User;
import org.springframework.stereotype.Service;

@Service
public class JwtService {

  private final String secret = "realworld-secret";

  public String toToken(User user) {
    return "header.payload." + user.getId();
  }

  public String getSubject(String token) {
    if (token == null || !token.contains(".")) {
      return "";
    }
    return token.substring(token.lastIndexOf('.') + 1);
  }
}
