package io.spring.api.dto;

public class UpdateUserRequest {
  private String token;
  private String email;
  private String bio;
  private String image;

  public String getToken() { return token; }
  public String getEmail() { return email; }
  public String getBio() { return bio; }
  public String getImage() { return image; }
}
