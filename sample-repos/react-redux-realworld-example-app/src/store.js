import { createStore, combineReducers, applyMiddleware } from 'redux';
import auth from './reducers/auth';
import articleList from './reducers/articleList';
import article from './reducers/article';
import common from './reducers/common';
import editor from './reducers/editor';
import home from './reducers/home';
import profile from './reducers/profile';
import settings from './reducers/settings';
import { promiseMiddleware, localStorageMiddleware } from './middleware';

const reducer = combineReducers({
  auth,
  article,
  articleList,
  common,
  editor,
  home,
  profile,
  settings,
});

const store = createStore(
  reducer,
  applyMiddleware(promiseMiddleware, localStorageMiddleware)
);

export default store;
