package io.spring.api;

import io.spring.api.dto.ArticleDto;
import io.spring.api.dto.NewArticleRequest;
import io.spring.api.dto.UpdateArticleRequest;
import io.spring.application.ArticleService;
import java.util.List;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/articles")
public class ArticlesApi {

  private final ArticleService articleService;

  @Autowired
  public ArticlesApi(ArticleService articleService) {
    this.articleService = articleService;
  }

  @GetMapping
  public ResponseEntity<List<ArticleDto>> listArticles(
      @RequestParam(value = "tag", required = false) String tag,
      @RequestParam(value = "author", required = false) String author,
      @RequestParam(value = "limit", defaultValue = "10") int limit,
      @RequestParam(value = "offset", defaultValue = "0") int offset) {
    return ResponseEntity.ok(articleService.findRecent(tag, author, limit, offset));
  }

  @GetMapping("/{slug}")
  public ResponseEntity<ArticleDto> getArticle(@PathVariable String slug) {
    return ResponseEntity.ok(articleService.findBySlug(slug));
  }

  @PostMapping
  public ResponseEntity<ArticleDto> createArticle(@RequestBody NewArticleRequest request) {
    return ResponseEntity.ok(articleService.create(request));
  }

  @PutMapping("/{slug}")
  public ResponseEntity<ArticleDto> updateArticle(
      @PathVariable String slug, @RequestBody UpdateArticleRequest request) {
    return ResponseEntity.ok(articleService.update(slug, request));
  }

  @DeleteMapping("/{slug}")
  public ResponseEntity<Void> deleteArticle(@PathVariable String slug) {
    articleService.delete(slug);
    return ResponseEntity.noContent().build();
  }

  @PostMapping("/{slug}/favorite")
  public ResponseEntity<ArticleDto> favoriteArticle(@PathVariable String slug) {
    return ResponseEntity.ok(articleService.favorite(slug));
  }

  @DeleteMapping("/{slug}/favorite")
  public ResponseEntity<ArticleDto> unfavoriteArticle(@PathVariable String slug) {
    return ResponseEntity.ok(articleService.unfavorite(slug));
  }
}
