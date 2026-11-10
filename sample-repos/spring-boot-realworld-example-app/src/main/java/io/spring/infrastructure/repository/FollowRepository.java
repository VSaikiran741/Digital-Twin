package io.spring.infrastructure.repository;

import io.spring.core.profile.Follow;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface FollowRepository extends JpaRepository<Follow, String> {
  void deleteByTargetId(String targetId);
}
