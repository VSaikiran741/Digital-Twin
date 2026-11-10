package io.spring.core.tag;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "tags")
public class Tag {

  @Id
  private String id;

  @Column(unique = true)
  private String name;

  protected Tag() {}

  public Tag(String name) {
    this.name = name;
  }
}
