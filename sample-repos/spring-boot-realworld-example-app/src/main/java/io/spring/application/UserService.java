package io.spring.application;

import io.spring.api.dto.UserDto;
import io.spring.core.user.User;
import io.spring.infrastructure.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

@Service
public class UserService {

  private final UserRepository userRepository;
  private final JwtService jwtService;

  @Autowired
  public UserService(UserRepository userRepository, JwtService jwtService) {
    this.userRepository = userRepository;
    this.jwtService = jwtService;
  }

  public UserDto login(String email, String password) {
    User user = userRepository.findByEmail(email).orElseThrow(() -> new IllegalArgumentException("invalid credentials"));
    if (!user.matchesPassword(password)) {
      throw new IllegalArgumentException("invalid credentials");
    }
    UserDto dto = UserDto.from(user);
    dto.token = jwtService.toToken(user);
    return dto;
  }

  public UserDto register(String username, String email, String password) {
    User user = new User(email, username, password, "", "");
    userRepository.save(user);
    return UserDto.from(user);
  }
}
