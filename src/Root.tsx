import { Composition } from 'remotion';
import { ClipVideo, calculateClipMetadata } from './clip/ClipVideo';
import { clipVideoPropsSchema } from './clip/schema';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="Clip"
      component={ClipVideo}
      schema={clipVideoPropsSchema}
      fps={30}
      width={1920}
      height={1080}
      durationInFrames={1}
      defaultProps={{
        sourceVideo: 'source.mp4',
        fps: 30,
        width: 1920,
        height: 1080,
        clips: [
          { startSec: 0, endSec: 5, caption: 'サンプルクリップ', chapterTitle: '導入' },
        ],
      }}
      calculateMetadata={calculateClipMetadata}
    />
  );
};
