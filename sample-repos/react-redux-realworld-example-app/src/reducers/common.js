const defaultState = { appName: 'conduit', token: null, currentUser: null };

export default (state = defaultState, action) => {
  switch (action.type) {
    case 'APP_LOAD':
      return { ...state, token: action.token || null, appLoaded: true, currentUser: action.payload ? action.payload.user : null };
    case 'LOGIN':
    case 'REGISTER':
      return { ...state, token: action.error ? null : action.payload.user.token, currentUser: action.error ? null : action.payload.user };
    case 'LOGOUT':
      return { ...state, token: null, currentUser: null };
    case 'SETTINGS_SAVED':
      return { ...state, currentUser: action.error ? state.currentUser : action.payload.user };
    default:
      return state;
  }
};
