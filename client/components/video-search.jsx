import React, { Component } from 'react';

import SearchField from './search-field';

class VideoSearch extends Component {
  constructor(props) {
    super(props);
    this.state = {
      term: '',
    };
  }

  onInputChange(term) {
    this.setState({ term });
    this.props.onSearchTermChange(term);
  }

  render() {
    return (
      <SearchField
        label="Video Search"
        placeholder="Search for videos"
        value={this.state.term}
        onChange={event => this.onInputChange(event.target.value)}
        onSubmit={event => event.preventDefault()}
      />
    );
  }
}

export default VideoSearch;
