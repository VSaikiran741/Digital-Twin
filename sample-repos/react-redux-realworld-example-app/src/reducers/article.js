export default (state = {}, action) => {
  switch (action.type) {
    case 'ARTICLE_PAGE_LOADED':
      return { ...state, article: action.payload[0].article, comments: action.payload[1].comments };
    case 'ADD_COMMENT':
      return { ...state, comments: [...(state.comments || []), action.payload.comment] };
    case 'DELETE_COMMENT':
      return { ...state, comments: (state.comments || []).filter((c) => c.id !== action.commentId) };
    default:
      return state;
  }
};
