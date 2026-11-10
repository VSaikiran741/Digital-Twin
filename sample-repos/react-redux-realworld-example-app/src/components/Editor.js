import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
import agent from '../agent';
import ListErrors from './ListErrors';

function Editor() {
  const { slug } = useParams();
  const [article, setArticle] = useState({ title: '', description: '', body: '', tagInput: '', tagList: [] });
  const errors = useSelector((state) => state.editor.errors);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  useEffect(() => {
    if (slug) {
      agent.Articles.get(slug).then((a) => setArticle({ ...a.article, tagInput: '' }));
    }
  }, [slug]);

  const addTag = () => {
    if (article.tagInput) {
      setArticle({ ...article, tagList: [...article.tagList, article.tagInput], tagInput: '' });
    }
  };

  const submit = (ev) => {
    ev.preventDefault();
    const payload = slug
      ? agent.Articles.update(slug, article)
      : agent.Articles.create(article);
    dispatch({ type: 'ARTICLE_SUBMITTED', payload }).then(() => navigate('/'));
  };

  return (
    <div className="editor-page">
      <div className="container page">
        <ListErrors errors={errors} />
        <form onSubmit={submit}>
          <input className="form-control" placeholder="Article Title"
            value={article.title} onChange={(e) => setArticle({ ...article, title: e.target.value })} />
          <input className="form-control" placeholder="What's this article about?"
            value={article.description} onChange={(e) => setArticle({ ...article, description: e.target.value })} />
          <textarea className="form-control" rows="8" placeholder="Write your article (in markdown)"
            value={article.body} onChange={(e) => setArticle({ ...article, body: e.target.value })} />
          <input className="form-control" placeholder="Enter tags"
            value={article.tagInput} onChange={(e) => setArticle({ ...article, tagInput: e.target.value })}
            onKeyUp={(e) => { if (e.key === 'Enter') addTag(); }} />
          <button className="btn btn-lg btn-primary" type="submit">Publish Article</button>
        </form>
      </div>
    </div>
  );
}

export default Editor;
