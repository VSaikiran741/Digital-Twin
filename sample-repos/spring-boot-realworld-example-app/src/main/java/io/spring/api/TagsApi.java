package io.spring.api;

import io.spring.application.TagService;
import java.util.List;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/tags")
public class TagsApi {

  private final TagService tagService;

  @Autowired
  public TagsApi(TagService tagService) {
    this.tagService = tagService;
  }

  @GetMapping
  public ResponseEntity<List<String>> listTags() {
    return ResponseEntity.ok(tagService.findAll());
  }
}
