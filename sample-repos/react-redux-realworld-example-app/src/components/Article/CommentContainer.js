import React from 'react';
import { Link } from 'react-router-dom';
import CommentInput from './CommentInput';
import CommentList from './CommentList';

function CommentContainer({ slug, currentUser }) {
  if (!currentUser) {
    return (
      <div className="col-xs-12 col-md-8 offset-md-2">
        <p>
          <Link to="/login">Sign in</Link> or <Link to="/register">sign up</Link> to add comments on this article.
        </p>
        <CommentList slug={slug} currentUser={currentUser} />
      </div>
    );
  }
  return (
    <div className="col-xs-12 col-md-8 offset-md-2">
      <CommentInput slug={slug} currentUser={currentUser} />
      <CommentList slug={slug} currentUser={currentUser} />
    </div>
  );
}

export default CommentContainer;
