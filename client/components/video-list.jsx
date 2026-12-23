import React from 'react';

import VideoListItem from './video-list-item';

const VideoList = props => {
  const videoItems = props.message
    ? <h3 className="text-center">{props.message}</h3>
    : props.videos.map(video => {
      return (
        <VideoListItem
          onVideoSelect={props.onVideoSelect}
          key={video.id}
          video={video} />
      );
    });

  return (
    <ul
      className="list-group mb-4"
      style={{ minHeight: '95vh', overflowY: 'auto' }}>
      {videoItems}
    </ul>
  );
};

export default VideoList;
