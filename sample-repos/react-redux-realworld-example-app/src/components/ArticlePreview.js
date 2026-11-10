import React from 'react';
import { useDispatch } from 'react-redux';
import { Link } from 'react-router-dom';
import agent from '../agent';

function ArticlePreview({ article }) {
  const dispatch = useDispatch();

  const favorite = (ev) => {
    ev.preventDefault();
    const call = article.favorited
      ? agent.Articles.unfavorite(article.slug)
      : agent.Articles.favorite(article.slug);
    dispatch({ type: article.favorited ? 'UNFAVORITE_ARTICLE' : 'FAVORITE_ARTICLE', payload: call });
  };

  return (
    <div className="article-preview">
      <div className="article-meta">
        <Link to={`/@${article.author.username}`}>
          <img src={article.author.image} alt={article.author.username} />
        </Link>
        <div className="info">
          <Link className="author" to={`/@${article.author.username}`}>
            {article.author.username}
          </Link>
          <span className="date">{new Date(article.createdAt).toDateString()}</span>
        </div>
        <button className="btn btn-sm pull-xs-right" onClick={favorite}>
          {article.favoritesCount}
        </button>
      </div>
      <Link to={`/article/${article.slug}`} className="preview-link">
        <h1>{article.title}</h1>
        <p>{article.description}</p>
        <span>Read more...</span>
        <ul className="tag-list">
          {article.tagList.map((tag) => (
            <li className="tag-default tag-pill tag-outline" key={tag}>{tag}</li>
          ))}
        </ul>
      </Link>
    </div>
  );
}

export default ArticlePreview;
