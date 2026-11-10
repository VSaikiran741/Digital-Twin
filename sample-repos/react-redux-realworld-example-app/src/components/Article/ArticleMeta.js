import React from 'react';
import { Link } from 'react-router-dom';
import ArticleActions from './ArticleActions';

function ArticleMeta({ article, canModify }) {
  return (
    <div className="article-meta">
      <Link to={`/@${article.author.username}`}>
        <img src={article.author.image} alt="" />
      </Link>
      <div className="info">
        <Link to={`/@${article.author.username}`} className="author">
          {article.author.username}
        </Link>
        <span className="date">{new Date(article.createdAt).toDateString()}</span>
      </div>
      <ArticleActions article={article} canModify={canModify} />
    </div>
  );
}

export default ArticleMeta;
