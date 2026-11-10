import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import agent from '../agent';
import ListErrors from './ListErrors';

function Register() {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const errors = useSelector((state) => state.auth.errors);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const submit = (ev) => {
    ev.preventDefault();
    dispatch({ type: 'REGISTER', payload: agent.Auth.register(username, email, password) })
      .then(() => navigate('/'));
  };

  return (
    <div className="auth-page">
      <div className="container page">
        <h1 className="text-xs-center">Sign up</h1>
        <p className="text-xs-center">
          <Link to="/login">Have an account?</Link>
        </p>
        <ListErrors errors={errors} />
        <form onSubmit={submit}>
          <input className="form-control" placeholder="Username"
            value={username} onChange={(e) => setUsername(e.target.value)} />
          <input className="form-control" type="email" placeholder="Email"
            value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className="form-control" type="password" placeholder="Password"
            value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className="btn btn-lg btn-primary" type="submit">Sign up</button>
        </form>
      </div>
    </div>
  );
}

export default Register;
