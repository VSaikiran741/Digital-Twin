package io.spring.api;

import io.spring.api.dto.UpdateUserRequest;
import io.spring.api.dto.UserDto;
import io.spring.application.JwtService;
import io.spring.core.user.User;
import io.spring.infrastructure.repository.UserRepository;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/user")
public class UserApi {

  // ARCHITECTURE DRIFT: controller talks to the repository directly
  private final UserRepository userRepository;
  private final JwtService jwtService;

  @Autowired
  public UserApi(UserRepository userRepository, JwtService jwtService) {
    this.userRepository = userRepository;
    this.jwtService = jwtService;
  }

  @GetMapping
  public ResponseEntity<UserDto> currentUser(@RequestHeader("Authorization") String token) {
    String userId = jwtService.getSubject(token);
    Optional<User> user = userRepository.findById(userId);
    return ResponseEntity.ok(UserDto.from(user.get()));
  }

  @PutMapping
  public ResponseEntity<UserDto> updateUser(@RequestBody UpdateUserRequest request) {
    String userId = jwtService.getSubject(request.getToken());
    User user = userRepository.findById(userId).get();
    user.update(request.getEmail(), request.getBio(), request.getImage());
    userRepository.save(user);
    return ResponseEntity.ok(UserDto.from(user));
  }
}
