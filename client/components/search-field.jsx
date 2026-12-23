import React from 'react';

// Shared by the band, concert and video searches so that the field keeps the
// same size and position on every page. Extra props go to the <input>.
const SearchField = ({ label, onSubmit, ...inputProps }) => (
  <div className="row">
    <div className="col-12">
      <form
        className="form-group mx-auto search-form"
        onSubmit={onSubmit}
        noValidate
      >
        <label htmlFor="search">{label}</label>
        <input
          type="search"
          name="search"
          id="search"
          className="form-control"
          {...inputProps}
        />
      </form>
    </div>
  </div>
);

export default SearchField;
