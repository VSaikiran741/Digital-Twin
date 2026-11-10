import React, { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useParams } from 'react-router-dom';
import agent from '../agent';
import ArticleList from './ArticleList';

function Profile() {
  const { username } = useParams();
  const dispatch = useDispatch();
  const profile = useSelector((state) => state.profile.profile);
  const currentUser = useSelector((state) => state.common.currentUser);

  useEffect(() => {
    dispatch({
      type: 'PROFILE_PAGE_LOADED',
      payload: [agent.Profile.get(username), agent.Articles.byAuthor(username)],
    });
  }, [dispatch, username]);

  if (!profile) return null;
  const isUser = currentUser && profile.username === currentUser.username;

  const onFollow = () => {
    const call = profile.following ? agent.Profile.unfollow(username) : agent.Profile.follow(username);
    dispatch({ type: profile.following ? 'UNFOLLOW_USER' : 'FOLLOW_USER', payload: call });
  };

  return (
    <div className="profile-page">
      <div className="user-info">
        <div className="container">
          <img src={profile.image} className="user-img" alt="" />
          <h4>{profile.username}</h4>
          <p>{profile.bio}</p>
          {isUser ? (
            <Link to="/settings" className="btn btn-sm btn-outline-secondary">Edit Profile Settings</Link>
          ) : (
            <button className="btn btn-sm btn-outline-secondary" onClick={onFollow}>
              {profile.following ? 'Unfollow' : 'Follow'} {profile.username}
            </button>
          )}
        </div>
      </div>
      <div className="container">
        <ArticleList />
      </div>
    </div>
  );
}

export default Profile;
