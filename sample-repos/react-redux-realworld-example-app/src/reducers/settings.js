export default (state = {}, action) => {
  switch (action.type) {
    case 'SETTINGS_SAVED':
      return { ...state, errors: action.error ? action.payload.errors : null };
    default:
      return state;
  }
};
