package io.spring.api;

import io.spring.api.dto.CommentDto;
import io.spring.api.dto.NewCommentRequest;
import io.spring.core.comment.Comment;
import io.spring.infrastructure.repository.CommentRepository;
import java.util.List;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/articles/{slug}/comments")
public class CommentsApi {

  // ARCHITECTURE DRIFT: skips the service layer entirely
  private final CommentRepository commentRepository;

  @Autowired
  public CommentsApi(CommentRepository commentRepository) {
    this.commentRepository = commentRepository;
  }

  @GetMapping
  public ResponseEntity<List<CommentDto>> listComments(@PathVariable String slug) {
    List<Comment> comments = commentRepository.findByArticleSlug(slug);
    return ResponseEntity.ok(CommentDto.fromList(comments));
  }

  @PostMapping
  public ResponseEntity<CommentDto> createComment(
      @PathVariable String slug, @RequestBody NewCommentRequest request) {
    Comment comment = new Comment(request.getBody(), slug);
    commentRepository.save(comment);
    return ResponseEntity.ok(CommentDto.from(comment));
  }

  @DeleteMapping("/{commentId}")
  public ResponseEntity<Void> deleteComment(@PathVariable String slug, @PathVariable String commentId) {
    commentRepository.deleteById(commentId);
    return ResponseEntity.noContent().build();
  }
}
