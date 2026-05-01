import { AbsoluteFill, OffthreadVideo, Sequence, staticFile, useVideoConfig } from 'remotion';
import { Caption } from './Caption';
import { ChapterTitle } from './ChapterTitle';
import type { ClipVideoProps } from './schema';

export const ClipVideo: React.FC<ClipVideoProps> = ({ sourceVideo, clips }) => {
  const { fps } = useVideoConfig();
  const src = staticFile(sourceVideo);

  let cursor = 0;
  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      {clips.map((clip, index) => {
        const trimBefore = Math.round(clip.startSec * fps);
        const trimAfter = Math.round(clip.endSec * fps);
        const durationInFrames = trimAfter - trimBefore;
        const from = cursor;
        cursor += durationInFrames;

        return (
          <Sequence key={index} from={from} durationInFrames={durationInFrames} name={`clip-${index + 1}`}>
            <AbsoluteFill>
              <OffthreadVideo
                src={src}
                trimBefore={trimBefore}
                trimAfter={trimAfter}
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
              {clip.chapterTitle && <ChapterTitle text={clip.chapterTitle} />}
              {clip.caption && <Caption text={clip.caption} />}
            </AbsoluteFill>
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

export const calculateClipMetadata = ({ props }: { props: ClipVideoProps }) => {
  const totalFrames = props.clips.reduce(
    (sum, c) => sum + Math.round((c.endSec - c.startSec) * props.fps),
    0,
  );
  return {
    durationInFrames: Math.max(totalFrames, 1),
    fps: props.fps,
    width: props.width,
    height: props.height,
  };
};
