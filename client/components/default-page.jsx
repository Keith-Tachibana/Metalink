import React, { Component } from 'react';
import { Link, withRouter } from 'react-router-dom';

import PageHeader from './page-header';

class DefaultPage extends Component {
  render() {
    return (
      <React.Fragment>
        <div className="container-fluid text-center">
          <picture>
            <source srcSet="/images/metalink.webp" type="image/webp" />
            <source srcSet="/images/metalink.png" type="image/png" />
            <img
              src="/images/metalink.png"
              alt="Metalink Logo"
              className="img-fluid mb-3"
            />
          </picture>
        </div>
        <PageHeader
          title={
            <>
              <em>404:</em> Page Not Found
            </>
          }
        />
        <footer>
          <div className="container-fluid justify-content-center d-flex">
            <Link to="/">
              <button className="btn btn-danger btn-sm">
                <i className="fas fa-arrow-circle-left"></i> Login
              </button>
            </Link>
          </div>
        </footer>
      </React.Fragment>
    );
  }
}

export default withRouter(DefaultPage);
