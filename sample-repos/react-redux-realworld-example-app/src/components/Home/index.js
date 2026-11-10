import React, { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import agent from '../../agent';
import Banner from './Banner';
import MainView from './MainView';
import Tags from './Tags';

function Home() {
  const dispatch = useDispatch();
  const appName = useSelector((state) => state.common.appName);
  const token = useSelector((state) => state.common.token);

  useEffect(() => {
    const articles = token
      ? agent.Articles.byAuthor(token.username)
      : agent.Articles.all(0);
    dispatch({
      type: 'HOME_PAGE_LOADED',
      payload: [agent.Tags.getAll(), articles],
    });
  }, [dispatch, token]);

  return (
    <div className="home-page">
      <Banner appName={appName} token={token} />
      <div className="container page">
        <div className="row">
          <MainView />
          <div className="col-md-3">
            <div className="sidebar">
              <p>Popular Tags</p>
              <Tags />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Home;
