package io.spring.api.dto;

import io.spring.core.user.User;

public class UserDto {
  public String id;
  public String email;
  public String username;
  public String bio;
  public String image;
  public String token;

  public static UserDto from(User user) {
    UserDto dto = new UserDto();
    dto.id = user.getId();
    dto.email = user.getEmail();
    dto.username = user.getUsername();
    dto.bio = user.getBio();
    dto.image = user.getImage();
    return dto;
  }
}
