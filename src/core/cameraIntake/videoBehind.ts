/** A rectangle, on the screen or in a video frame. */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * The part of a video frame that shows behind `box`, in video pixels, when the
 * video fills `view` the way CSS `object-fit: cover` does: scaled up until it
 * covers it, centred, the rest cut off. `box` and `view` are measured on the
 * same screen, e.g. with getBoundingClientRect.
 *
 * What the user lines the cube up with is a frame on the screen, and only this
 * tells where that is in the camera's picture: the video is larger than what
 * shows of it, by different amounts on a phone, a tablet and a laptop.
 */
export function videoBehind(box: Box, view: Box, video: { width: number; height: number }): Box {
  const scale = Math.max(view.width / video.width, view.height / video.height);
  const cutOff = {
    left: (video.width * scale - view.width) / 2,
    top: (video.height * scale - view.height) / 2,
  };
  return {
    left: (box.left - view.left + cutOff.left) / scale,
    top: (box.top - view.top + cutOff.top) / scale,
    width: box.width / scale,
    height: box.height / scale,
  };
}
