import axios from 'axios';

const API_ROOT = '/api';

const responseBody = (res) => res.data;

let token = null;

const client = axios.create({ baseURL: API_ROOT });
client.interceptors.request.use((config) => {
  if (token) config.headers.Authorization = `Token ${token}`;
  return config;
});

const requests = {
  del: (url) => client.delete(url).then(responseBody),
  get: (url) => client.get(url).then(responseBody),
  put: (url, body) => client.put(url, body).then(responseBody),
  post: (url, body) => client.post(url, body).then(responseBody),
};

const Auth = {
  current: () => requests.get('/user'),
  login: (email, password) =>
    requests.post('/users/login', { user: { email, password } }),
  register: (username, email, password) =>
    requests.post('/users', { user: { username, email, password } }),
  save: (user) => requests.put('/user', { user }),
};

const Articles = {
  all: (page) => requests.get(`/articles?limit=10&offset=${page * 10}`),
  byAuthor: (author, page) =>
    requests.get(`/articles?author=${encodeURIComponent(author)}`),
  favoritedBy: (author, page) =>
    requests.get(`/articles?favorited=${encodeURIComponent(author)}`),
  get: (slug) => requests.get(`/articles/${slug}`),
  create: (article) => requests.post('/articles', { article }),
  update: (slug, article) => requests.put(`/articles/${slug}`, { article }),
  del: (slug) => requests.del(`/articles/${slug}`),
  favorite: (slug) => requests.post(`/articles/${slug}/favorite`),
  unfavorite: (slug) => requests.del(`/articles/${slug}/favorite`),
};

const Comments = {
  forArticle: (slug) => requests.get(`/articles/${slug}/comments`),
  create: (slug, comment) =>
    requests.post(`/articles/${slug}/comments`, { comment }),
  delete: (slug, commentId) =>
    requests.del(`/articles/${slug}/comments/${commentId}`),
};

const Profile = {
  get: (username) => requests.get(`/profiles/${username}`),
  follow: (username) => requests.post(`/profiles/${username}/follow`),
  unfollow: (username) => requests.del(`/profiles/${username}/follow`),
};

const Tags = {
  getAll: () => requests.get('/tags'),
};

export default {
  Articles,
  Auth,
  Comments,
  Profile,
  Tags,
  setToken: (_token) => {
    token = _token;
  },
};
