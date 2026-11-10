export default (state = {}, action) => {
  switch (action.type) {
    case 'PROFILE_PAGE_LOADED':
      return { ...state, profile: action.payload[0].profile };
    case 'FOLLOW_USER':
    case 'UNFOLLOW_USER':
      return { ...state, profile: action.payload.profile };
    default:
      return state;
  }
};
