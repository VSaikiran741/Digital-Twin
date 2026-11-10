package io.spring.api;

import io.spring.api.dto.ProfileDto;
import io.spring.application.ProfileService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/profiles")
public class ProfileApi {

  private final ProfileService profileService;

  @Autowired
  public ProfileApi(ProfileService profileService) {
    this.profileService = profileService;
  }

  @GetMapping("/{username}")
  public ResponseEntity<ProfileDto> getProfile(@PathVariable String username) {
    return ResponseEntity.ok(profileService.findByUsername(username));
  }

  @PostMapping("/{username}/follow")
  public ResponseEntity<ProfileDto> followUser(@PathVariable String username) {
    return ResponseEntity.ok(profileService.follow(username));
  }

  @DeleteMapping("/{username}/follow")
  public ResponseEntity<ProfileDto> unfollowUser(@PathVariable String username) {
    return ResponseEntity.ok(profileService.unfollow(username));
  }
}
