package io.spring.core.comment;

import io.spring.core.article.Article;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.util.UUID;

@Entity
@Table(name = "comments")
public class Comment {

  @Id
  private String id;

  private String body;
  private String articleSlug;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "article_id")
  private Article article;

  protected Comment() {}

  public Comment(String body, String articleSlug) {
    this.id = UUID.randomUUID().toString();
    this.body = body;
    this.articleSlug = articleSlug;
  }

  public String getId() { return id; }
  public String getBody() { return body; }
}
