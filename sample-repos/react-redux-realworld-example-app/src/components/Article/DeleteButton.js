import React from 'react';
import { useDispatch } from 'react-redux';
import agent from '../../agent';

function DeleteButton({ slug, commentId }) {
  const dispatch = useDispatch();

  const del = () => {
    dispatch({ type: 'DELETE_COMMENT', payload: agent.Comments.delete(slug, commentId) });
  };

  return (
    <span className="mod-options">
      <i className="ion-trash-a" onClick={del}></i>
    </span>
  );
}

export default DeleteButton;
