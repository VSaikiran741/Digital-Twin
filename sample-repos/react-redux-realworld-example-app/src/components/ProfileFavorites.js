import React, { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { useParams } from 'react-router-dom';
import agent from '../agent';
import Profile from './Profile';

function ProfileFavorites() {
  const { username } = useParams();
  const dispatch = useDispatch();

  useEffect(() => {
    dispatch({
      type: 'PROFILE_FAVORITES_PAGE_LOADED',
      payload: [agent.Profile.get(username), agent.Articles.favoritedBy(username)],
    });
  }, [dispatch, username]);

  return <Profile />;
}

export default ProfileFavorites;
