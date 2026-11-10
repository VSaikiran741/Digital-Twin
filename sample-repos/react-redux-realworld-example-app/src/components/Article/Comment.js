import React from 'react';
import { Link } from 'react-router-dom';
import DeleteButton from './DeleteButton';

function Comment({ comment, currentUser }) {
  const show = currentUser && currentUser.username === comment.author.username;

  return (
    <div className="card">
      <div className="card-block">
        <p className="card-text">{comment.body}</p>
      </div>
      <div className="card-footer">
        <Link to={`/@${comment.author.username}`} className="comment-author">
          <img src={comment.author.image} className="comment-author-img" alt="" />
        </Link>
        <Link to={`/@${comment.author.username}`} className="comment-author">
          {comment.author.username}
        </Link>
        <span className="date-posted">{new Date(comment.createdAt).toDateString()}</span>
        {show && <DeleteButton slug={comment.slug} commentId={comment.id} />}
      </div>
    </div>
  );
}

export default Comment;
