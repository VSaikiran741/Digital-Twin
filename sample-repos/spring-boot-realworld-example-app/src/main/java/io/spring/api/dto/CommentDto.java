package io.spring.api.dto;

import io.spring.core.comment.Comment;
import java.util.List;
import java.util.stream.Collectors;

public class CommentDto {
  public String id;
  public String body;
  public String createdAt;

  public static CommentDto from(Comment comment) {
    CommentDto dto = new CommentDto();
    dto.id = comment.getId();
    dto.body = comment.getBody();
    return dto;
  }

  public static List<CommentDto> fromList(List<Comment> comments) {
    return comments.stream().map(CommentDto::from).collect(Collectors.toList());
  }
}
