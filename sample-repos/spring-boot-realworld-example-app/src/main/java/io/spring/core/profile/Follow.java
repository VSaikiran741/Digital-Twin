package io.spring.core.profile;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.UUID;

@Entity
@Table(name = "follows")
public class Follow {

  @Id
  private String id;

  private String followerId;
  private String targetId;

  protected Follow() {}

  public Follow(String followerId, String targetId) {
    this.id = UUID.randomUUID().toString();
    this.followerId = followerId;
    this.targetId = targetId;
  }

  public String getId() { return id; }
  public String getFollowerId() { return followerId; }
  public String getTargetId() { return targetId; }
}
