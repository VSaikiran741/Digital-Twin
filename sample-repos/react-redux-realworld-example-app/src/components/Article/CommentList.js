import React from 'react';
import { useSelector } from 'react-redux';
import Comment from './Comment';

function CommentList({ currentUser }) {
  const comments = useSelector((state) => state.article.comments);

  return (
    <div>
      {(comments || []).map((comment) => (
        <Comment comment={comment} currentUser={currentUser} key={comment.id} />
      ))}
    </div>
  );
}

export default CommentList;
