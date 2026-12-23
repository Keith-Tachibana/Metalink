import React from 'react';
import { withRouter } from 'react-router-dom';

import PostsList from './posts-list';
import PageHeader from './page-header';

class HomePage extends React.Component {
  render() {
    const today = new Date();
    const time = today.getHours();
    let greeting;
    switch (true) {
      case time < 5:
        greeting = 'Good Evening,';
        break;
      case time < 12:
        greeting = 'Good Morning,';
        break;
      case time < 18:
        greeting = 'Good Afternoon,';
        break;
      default:
        greeting = 'Good Evening,';
        break;
    }
    return (
      <>
        <PageHeader title={`${greeting} ${this.props.profile.username}!`} />
        <div className="container">
          {this.props.posts.length === 0 ? (
            <h5 className="col-12 d-flex justify-content-center text-white">
              No posts available.
            </h5>
          ) : (
            <>
              <h5 className="col-12 d-flex justify-content-center text-white">
                Here are the latest posts...
              </h5>
              <PostsList />
            </>
          )}
        </div>
      </>
    );
  }
}

export default withRouter(HomePage);
