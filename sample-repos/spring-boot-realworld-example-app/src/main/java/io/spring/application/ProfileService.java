package io.spring.application;

import io.spring.api.dto.ProfileDto;
import io.spring.core.profile.Follow;
import io.spring.core.user.User;
import io.spring.infrastructure.repository.FollowRepository;
import io.spring.infrastructure.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

@Service
public class ProfileService {

  private final UserRepository userRepository;
  private final FollowRepository followRepository;

  @Autowired
  public ProfileService(UserRepository userRepository, FollowRepository followRepository) {
    this.userRepository = userRepository;
    this.followRepository = followRepository;
  }

  public ProfileDto findByUsername(String username) {
    User user = userRepository.findByUsername(username).orElseThrow();
    ProfileDto dto = new ProfileDto();
    dto.username = user.getUsername();
    dto.bio = user.getBio();
    dto.image = user.getImage();
    return dto;
  }

  public ProfileDto follow(String username) {
    User target = userRepository.findByUsername(username).orElseThrow();
    followRepository.save(new Follow("current-user", target.getId()));
    return findByUsername(username);
  }

  public ProfileDto unfollow(String username) {
    User target = userRepository.findByUsername(username).orElseThrow();
    followRepository.deleteByTargetId(target.getId());
    return findByUsername(username);
  }
}
