export const promiseMiddleware = (store) => (next) => (action) => {
  if (action.payload && typeof action.payload.then === 'function') {
    action.payload.then(
      (res) => next({ ...action, payload: res }),
      (error) => next({ ...action, payload: error, error: true })
    );
    return;
  }
  next(action);
};

export const localStorageMiddleware = (store) => (next) => (action) => {
  if (action.type === 'LOGIN' || action.type === 'REGISTER') {
    if (!action.error) {
      window.localStorage.setItem('jwt', action.payload.user.token);
    }
  } else if (action.type === 'LOGOUT') {
    window.localStorage.removeItem('jwt');
  }
  next(action);
};
