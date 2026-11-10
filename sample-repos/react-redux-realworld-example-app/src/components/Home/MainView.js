import React from 'react';
import { useSelector } from 'react-redux';
import ArticleList from '../ArticleList';

function MainView() {
  const tab = useSelector((state) => state.articleList.tab);

  return (
    <div className="col-md-9">
      <div className="feed-toggle">
        <ul className="nav nav-pills">
          <li className="nav-item">
            <span className={tab === 'feed' ? 'nav-link active' : 'nav-link'}>Your Feed</span>
          </li>
          <li className="nav-item">
            <span className={tab === 'all' ? 'nav-link active' : 'nav-link'}>Global Feed</span>
          </li>
        </ul>
      </div>
      <ArticleList />
    </div>
  );
}

export default MainView;
