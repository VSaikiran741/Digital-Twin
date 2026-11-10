package io.spring.api.dto;

import io.spring.core.article.Article;
import java.util.List;

public class ArticleDto {
  public String id;
  public String slug;
  public String title;
  public String description;
  public String body;
  public List<String> tagList;
  public int favoritesCount;

  public static ArticleDto from(Article article) {
    ArticleDto dto = new ArticleDto();
    dto.id = article.getId();
    dto.slug = article.getSlug();
    dto.title = article.getTitle();
    dto.description = article.getDescription();
    dto.body = article.getBody();
    return dto;
  }
}
