package io.spring.api;

import io.spring.api.dto.LoginRequest;
import io.spring.api.dto.RegisterRequest;
import io.spring.api.dto.UserDto;
import io.spring.application.UserService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/users")
public class UsersApi {

  private final UserService userService;

  @Autowired
  public UsersApi(UserService userService) {
    this.userService = userService;
  }

  @PostMapping("/login")
  public ResponseEntity<UserDto> login(@RequestBody LoginRequest request) {
    UserDto user = userService.login(request.getEmail(), request.getPassword());
    return ResponseEntity.ok(user);
  }

  @PostMapping
  public ResponseEntity<UserDto> register(@RequestBody RegisterRequest request) {
    UserDto user = userService.register(request.getUsername(), request.getEmail(), request.getPassword());
    return ResponseEntity.ok(user);
  }
}
