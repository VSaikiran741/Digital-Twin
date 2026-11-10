package io.spring.core.article;

import io.spring.core.user.User;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Entity
@Table(name = "articles")
public class Article {

  @Id
  private String id;

  private String slug;
  private String title;
  private String description;
  private String body;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "author_id")
  private User author;

  @ElementCollection
  @CollectionTable(name = "article_tags", joinColumns = @JoinColumn(name = "article_id"))
  private List<String> tagList = new ArrayList<>();

  @ElementCollection
  @CollectionTable(name = "article_favorites")
  private Set<String> favoritedByIds = new HashSet<>();

  protected Article() {}

  public Article(String title, String description, String body, List<String> tagList) {
    this.id = UUID.randomUUID().toString();
    this.title = title;
    this.slug = title.toLowerCase().replace(' ', '-');
    this.description = description;
    this.body = body;
    this.tagList = tagList;
  }

  public String getId() { return id; }
  public String getSlug() { return slug; }
  public String getTitle() { return title; }
  public String getDescription() { return description; }
  public String getBody() { return body; }

  public void update(String title, String description, String body) {
    if (title != null) this.title = title;
    if (description != null) this.description = description;
    if (body != null) this.body = body;
  }

  public void favorite(String userId) { favoritedByIds.add(userId); }
  public void unfavorite(String userId) { favoritedByIds.remove(userId); }
  public boolean isFavoritedBy(String userId) { return favoritedByIds.contains(userId); }
}
