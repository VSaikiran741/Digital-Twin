import React, { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useParams } from 'react-router-dom';
import agent from '../../agent';
import ArticleMeta from './ArticleMeta';
import CommentContainer from './CommentContainer';

function Article() {
  const { id } = useParams();
  const dispatch = useDispatch();
  const article = useSelector((state) => state.article.article);
  const currentUser = useSelector((state) => state.common.currentUser);

  useEffect(() => {
    dispatch({
      type: 'ARTICLE_PAGE_LOADED',
      payload: [agent.Articles.get(id), agent.Comments.forArticle(id)],
    });
  }, [dispatch, id]);

  if (!article) return null;
  const canModify = currentUser && currentUser.username === article.author.username;

  return (
    <div className="article-page">
      <div className="banner">
        <div className="container">
          <h1>{article.title}</h1>
          <ArticleMeta article={article} canModify={canModify} />
        </div>
      </div>
      <div className="container page">
        <div className="row article-content">
          <div className="col-xs-12">
            <p>{article.body}</p>
            <ul className="tag-list">
              {article.tagList.map((tag) => (
                <li className="tag-default tag-pill tag-outline" key={tag}>{tag}</li>
              ))}
            </ul>
          </div>
        </div>
        <hr />
        <div className="article-actions">
          <ArticleMeta article={article} canModify={canModify} />
        </div>
        <div className="row">
          <CommentContainer slug={id} currentUser={currentUser} />
        </div>
      </div>
    </div>
  );
}

export default Article;
