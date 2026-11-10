export default (state = {}, action) => {
  switch (action.type) {
    case 'HOME_PAGE_LOADED':
    case 'PROFILE_PAGE_LOADED':
      return { ...state, articles: action.payload[1].articles, articlesCount: action.payload[1].articlesCount, tab: 'all' };
    case 'ARTICLE_PAGE_CHANGED':
      return { ...state, articles: action.payload.articles, currentPage: action.page };
    case 'FAVORITE_ARTICLE':
    case 'UNFAVORITE_ARTICLE':
      return {
        ...state,
        articles: (state.articles || []).map((a) =>
          a.slug === action.payload.article.slug ? action.payload.article : a),
      };
    default:
      return state;
  }
};
