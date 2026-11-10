import React from 'react';
import { useDispatch } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import agent from '../../agent';

function ArticleActions({ article, canModify }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const del = () => {
    dispatch({ type: 'DELETE_ARTICLE', payload: agent.Articles.del(article.slug) })
      .then(() => navigate('/'));
  };

  if (!canModify) return null;
  return (
    <span>
      <Link to={`/editor/${article.slug}`} className="btn btn-outline-secondary btn-sm">
        Edit Article
      </Link>
      <button className="btn btn-outline-danger btn-sm" onClick={del}>
        Delete Article
      </button>
    </span>
  );
}

export default ArticleActions;
