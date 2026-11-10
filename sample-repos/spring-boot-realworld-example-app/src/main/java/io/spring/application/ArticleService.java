package io.spring.application;

import io.spring.api.dto.ArticleDto;
import io.spring.api.dto.NewArticleRequest;
import io.spring.api.dto.UpdateArticleRequest;
import io.spring.core.article.Article;
import io.spring.infrastructure.repository.ArticleRepository;
import java.util.List;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

@Service
public class ArticleService {

  private final ArticleRepository articleRepository;
  private final FavoriteService favoriteService;

  @Autowired
  public ArticleService(ArticleRepository articleRepository, FavoriteService favoriteService) {
    this.articleRepository = articleRepository;
    this.favoriteService = favoriteService;
  }

  public List<ArticleDto> findRecent(String tag, String author, int limit, int offset) {
    return articleRepository.findRecent(tag, author, limit, offset)
        .stream().map(ArticleDto::from).collect(Collectors.toList());
  }

  public ArticleDto findBySlug(String slug) {
    return ArticleDto.from(articleRepository.findBySlug(slug).orElseThrow());
  }

  public ArticleDto create(NewArticleRequest request) {
    Article article = new Article(request.getTitle(), request.getDescription(), request.getBody(), request.getTagList());
    articleRepository.save(article);
    return ArticleDto.from(article);
  }

  public ArticleDto update(String slug, UpdateArticleRequest request) {
    Article article = articleRepository.findBySlug(slug).orElseThrow();
    article.update(request.getTitle(), request.getDescription(), request.getBody());
    articleRepository.save(article);
    return ArticleDto.from(article);
  }

  public void delete(String slug) {
    articleRepository.findBySlug(slug).ifPresent(articleRepository::delete);
  }

  public ArticleDto favorite(String slug) {
    favoriteService.favoriteArticleBySlug(slug, "current-user");
    return findBySlug(slug);
  }

  public ArticleDto unfavorite(String slug) {
    favoriteService.unfavoriteArticleBySlug(slug, "current-user");
    return findBySlug(slug);
  }
}
