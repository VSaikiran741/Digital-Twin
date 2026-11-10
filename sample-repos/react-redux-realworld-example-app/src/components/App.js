import React, { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Routes, Route } from 'react-router-dom';
import agent from '../agent';
import Header from './Header';
import Home from './Home';
import Login from './Login';
import Register from './Register';
import Article from './Article';
import Editor from './Editor';
import Profile from './Profile';
import ProfileFavorites from './ProfileFavorites';
import Settings from './Settings';

function App() {
  const dispatch = useDispatch();
  const currentUser = useSelector((state) => state.common.currentUser);

  useEffect(() => {
    const jwt = window.localStorage.getItem('jwt');
    if (jwt) {
      agent.setToken(jwt);
      dispatch({ type: 'APP_LOAD', payload: agent.Auth.current() });
    }
  }, [dispatch]);

  return (
    <div>
      <Header appName="conduit" currentUser={currentUser} />
      <Routes>
        <Route path="/" component={Home} element={<Home />} />
        <Route path="/login" component={Login} element={<Login />} />
        <Route path="/register" component={Register} element={<Register />} />
        <Route path="/article/:id" component={Article} element={<Article />} />
        <Route path="/editor" component={Editor} element={<Editor />} />
        <Route path="/editor/:slug" component={Editor} element={<Editor />} />
        <Route path="/settings" component={Settings} element={<Settings />} />
        <Route path="/@:username" component={Profile} element={<Profile />} />
        <Route path="/@:username/favorites" component={ProfileFavorites} element={<ProfileFavorites />} />
      </Routes>
    </div>
  );
}

export default App;
