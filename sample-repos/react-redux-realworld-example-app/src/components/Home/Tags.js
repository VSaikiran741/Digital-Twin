import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import agent from '../../agent';

function Tags() {
  const tags = useSelector((state) => state.home.tags);
  const dispatch = useDispatch();

  const selectTag = (tag) => {
    dispatch({ type: 'APPLY_TAG_FILTER', tag, payload: agent.Articles.all(0) });
  };

  return (
    <div className="tag-list">
      {(tags || []).map((tag) => (
        <a href="" className="tag-default tag-pill" key={tag}
          onClick={(ev) => { ev.preventDefault(); selectTag(tag); }}>
          {tag}
        </a>
      ))}
    </div>
  );
}

export default Tags;
