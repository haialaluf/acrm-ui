/** Still frame standing in for a video file.
 *
 *  Shows the opening frame, because that is the thumbnail WhatsApp gives a
 *  video sent by link. A video that fades in from black really does arrive as a
 *  black rectangle, so the sender should see that before sending. */
export default function VideoThumb({
  url,
  className,
  onMeta,
}: {
  url: string;
  className?: string;
  /** Natural pixel dimensions of the video, once metadata has loaded. */
  onMeta?: (width: number, height: number) => void;
}) {
  return (
    <video
      src={url}
      muted
      playsInline
      preload="metadata"
      className={className}
      onLoadedMetadata={(e) => {
        const video = e.currentTarget;
        onMeta?.(video.videoWidth, video.videoHeight);
        // Safari paints nothing until a seek, so nudge it onto the first frame.
        video.currentTime = 0.001;
      }}
    />
  );
}
