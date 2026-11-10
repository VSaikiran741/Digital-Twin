package io.spring.infrastructure.repository;

import io.spring.core.tag.Tag;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface TagRepository extends JpaRepository<Tag, String> {
  List<String> findAllNames();
}
