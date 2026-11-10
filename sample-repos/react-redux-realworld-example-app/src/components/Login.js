import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import agent from '../agent';
import ListErrors from './ListErrors';

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const errors = useSelector((state) => state.auth.errors);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const submit = (ev) => {
    ev.preventDefault();
    dispatch({ type: 'LOGIN', payload: agent.Auth.login(email, password) })
      .then(() => navigate('/'));
  };

  return (
    <div className="auth-page">
      <div className="container page">
        <h1 className="text-xs-center">Sign in</h1>
        <p className="text-xs-center">
          <Link to="/register">Need an account?</Link>
        </p>
        <ListErrors errors={errors} />
        <form onSubmit={submit}>
          <fieldset className="form-group">
            <input className="form-control" type="email" placeholder="Email"
              value={email} onChange={(e) => setEmail(e.target.value)} />
          </fieldset>
          <fieldset className="form-group">
            <input className="form-control" type="password" placeholder="Password"
              value={password} onChange={(e) => setPassword(e.target.value)} />
          </fieldset>
          <button className="btn btn-lg btn-primary" type="submit">Sign in</button>
        </form>
      </div>
    </div>
  );
}

export default Login;
