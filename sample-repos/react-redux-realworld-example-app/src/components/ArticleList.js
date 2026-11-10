import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import agent from '../agent';
import ArticlePreview from './ArticlePreview';
import ListPagination from './ListPagination';

function ArticleList() {
  const articles = useSelector((state) => state.articleList.articles);
  const articlesCount = useSelector((state) => state.articleList.articlesCount);
  const currentPage = useSelector((state) => state.articleList.currentPage);
  const dispatch = useDispatch();

  const setPage = (page) => {
    dispatch({ type: 'ARTICLE_PAGE_CHANGED', payload: agent.Articles.all(page) });
  };

  if (!articles) return <div className="article-preview">Loading...</div>;
  if (articles.length === 0) return <div className="article-preview">No articles are here... yet.</div>;

  return (
    <div>
      {articles.map((article) => (
        <ArticlePreview article={article} key={article.slug} />
      ))}
      <ListPagination
        articlesCount={articlesCount}
        currentPage={currentPage}
        onSetPage={setPage} />
    </div>
  );
}

export default ArticleList;
