package io.spring.core.user;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.UUID;

@Entity
@Table(name = "users")
public class User {

  @Id
  private String id;

  @Column(unique = true)
  private String email;

  @Column(unique = true)
  private String username;

  private String password;
  private String bio;
  private String image;

  protected User() {}

  public User(String email, String username, String password, String bio, String image) {
    this.id = UUID.randomUUID().toString();
    this.email = email;
    this.username = username;
    this.password = password;
    this.bio = bio;
    this.image = image;
  }

  public String getId() { return id; }
  public String getEmail() { return email; }
  public String getUsername() { return username; }
  public String getBio() { return bio; }
  public String getImage() { return image; }

  public boolean matchesPassword(String raw) {
    return this.password.equals(raw);
  }

  public void update(String email, String bio, String image) {
    if (email != null) this.email = email;
    if (bio != null) this.bio = bio;
    if (image != null) this.image = image;
  }
}
