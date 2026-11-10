package io.spring.api.dto;

public class UpdateArticleRequest {
  private String title;
  private String description;
  private String body;

  public String getTitle() { return title; }
  public String getDescription() { return description; }
  public String getBody() { return body; }
}
