package io.spring.infrastructure.repository;

import io.spring.core.article.Article;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface ArticleRepository extends JpaRepository<Article, String> {
  Optional<Article> findBySlug(String slug);
  List<Article> findRecent(String tag, String author, int limit, int offset);
}
