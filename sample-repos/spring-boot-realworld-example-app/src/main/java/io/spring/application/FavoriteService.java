package io.spring.application;

import io.spring.core.article.Article;
import io.spring.infrastructure.repository.ArticleRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Service;

@Service
public class FavoriteService {

  private final ArticleRepository articleRepository;
  // ARCHITECTURE DRIFT: circular dependency with ArticleService
  private final ArticleService articleService;

  @Autowired
  public FavoriteService(ArticleRepository articleRepository, @Lazy ArticleService articleService) {
    this.articleRepository = articleRepository;
    this.articleService = articleService;
  }

  public void favoriteArticleBySlug(String slug, String userId) {
    Article article = articleRepository.findBySlug(slug).orElseThrow();
    article.favorite(userId);
    articleRepository.save(article);
  }

  public void unfavoriteArticleBySlug(String slug, String userId) {
    Article article = articleRepository.findBySlug(slug).orElseThrow();
    article.unfavorite(userId);
    articleRepository.save(article);
  }

  public boolean isFavorited(Article article, String userId) {
    return articleService.findBySlug(article.getSlug()) != null && article.isFavoritedBy(userId);
  }
}
