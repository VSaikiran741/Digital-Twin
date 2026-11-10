import React from 'react';

function ListPagination({ articlesCount, currentPage, onSetPage }) {
  if (!articlesCount || articlesCount <= 10) return null;
  const range = [];
  for (let i = 0; i < Math.ceil(articlesCount / 10); i++) range.push(i);

  return (
    <nav>
      <ul className="pagination">
        {range.map((v) => (
          <li className={v === currentPage ? 'page-item active' : 'page-item'}
            key={v.toString()} onClick={() => onSetPage(v)}>
            <span className="page-link">{v + 1}</span>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default ListPagination;
