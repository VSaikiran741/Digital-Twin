import React, { useState } from 'react';
import { useDispatch } from 'react-redux';
import agent from '../../agent';

function CommentInput({ slug, currentUser }) {
  const [body, setBody] = useState('');
  const dispatch = useDispatch();

  const createComment = (ev) => {
    ev.preventDefault();
    dispatch({ type: 'ADD_COMMENT', payload: agent.Comments.create(slug, { body }) })
      .then(() => setBody(''));
  };

  return (
    <form className="card comment-form" onSubmit={createComment}>
      <div className="card-block">
        <textarea className="form-control" placeholder="Write a comment..." rows="3"
          value={body} onChange={(e) => setBody(e.target.value)} />
      </div>
      <div className="card-footer">
        <img src={currentUser.image} className="comment-author-img" alt="" />
        <button className="btn btn-sm btn-primary" type="submit">Post Comment</button>
      </div>
    </form>
  );
}

export default CommentInput;
