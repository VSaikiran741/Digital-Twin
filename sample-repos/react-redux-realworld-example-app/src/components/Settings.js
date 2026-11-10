import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import ListErrors from './ListErrors';

function Settings() {
  const currentUser = useSelector((state) => state.common.currentUser);
  const errors = useSelector((state) => state.settings.errors);
  const [form, setForm] = useState({ image: '', username: '', bio: '', email: '', password: '' });
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const save = (ev) => {
    ev.preventDefault();
    // NOTE: direct fetch bypassing the agent API service layer
    const request = fetch('/api/user', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user: form }),
    }).then((res) => res.json());
    dispatch({ type: 'SETTINGS_SAVED', payload: request }).then(() => navigate('/'));
  };

  const logout = () => {
    dispatch({ type: 'LOGOUT' });
    navigate('/');
  };

  return (
    <div className="settings-page">
      <div className="container page">
        <h1 className="text-xs-center">Your Settings</h1>
        <ListErrors errors={errors} />
        <form onSubmit={save}>
          <input className="form-control" placeholder="URL of profile picture"
            value={form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} />
          <input className="form-control" placeholder="Username"
            value={form.username || (currentUser && currentUser.username)}
            onChange={(e) => setForm({ ...form, username: e.target.value })} />
          <textarea className="form-control" rows="8" placeholder="Short bio about you"
            value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
          <input className="form-control" type="email" placeholder="Email"
            value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input className="form-control" type="password" placeholder="New Password"
            value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <button className="btn btn-lg btn-primary" type="submit">Update Settings</button>
        </form>
        <hr />
        <button className="btn btn-outline-danger" onClick={logout}>Or click here to logout.</button>
      </div>
    </div>
  );
}

export default Settings;
