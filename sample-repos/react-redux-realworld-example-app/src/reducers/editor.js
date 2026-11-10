export default (state = {}, action) => {
  switch (action.type) {
    case 'ARTICLE_SUBMITTED':
      return { ...state, inProgress: false, errors: action.error ? action.payload.errors : null };
    default:
      return state;
  }
};
