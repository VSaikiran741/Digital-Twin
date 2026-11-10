import React from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';

function Header({ appName }) {
  const currentUser = useSelector((state) => state.common.currentUser);

  return (
    <nav className="navbar">
      <Link to="/" className="navbar-brand">{appName}</Link>
      <ul className="nav navbar-nav">
        <li className="nav-item">
          <Link to="/" className="nav-link">Home</Link>
        </li>
        {currentUser ? (
          <>
            <li className="nav-item">
              <Link to="/editor" className="nav-link">New Article</Link>
            </li>
            <li className="nav-item">
              <Link to="/settings" className="nav-link">Settings</Link>
            </li>
            <li className="nav-item">
              <Link to={`/@${currentUser.username}`} className="nav-link">
                <img src={currentUser.image} alt="" /> {currentUser.username}
              </Link>
            </li>
          </>
        ) : (
          <>
            <li className="nav-item">
              <Link to="/login" className="nav-link">Sign in</Link>
            </li>
            <li className="nav-item">
              <Link to="/register" className="nav-link">Sign up</Link>
            </li>
          </>
        )}
      </ul>
    </nav>
  );
}

export default Header;
