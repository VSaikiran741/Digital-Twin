package io.spring.api.dto;

import java.util.List;

public class NewArticleRequest {
  private String title;
  private String description;
  private String body;
  private List<String> tagList;

  public String getTitle() { return title; }
  public String getDescription() { return description; }
  public String getBody() { return body; }
  public List<String> getTagList() { return tagList; }
}
