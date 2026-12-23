import React from 'react';

const PageHeader = ({ title }) => (
  <header className="container-fluid mb-4">
    <div className="row">
      <div className="col-12 col-sm-12 col-md-12 col-lg-12 col-xl-12">
        <h1 className="text-center mt-4">{title}</h1>
      </div>
    </div>
  </header>
);

export default PageHeader;
