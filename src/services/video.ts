import * as RNFS from '@dr.pogodin/react-native-fs';
import { NativeModules } from 'react-native';
import { getKeyframeBeats } from './visuals';

const { VideoComposer } = NativeModules as {
  VideoComposer: {
    composeVideo(
      keyframePaths: string[],
      durationsMs: number[],
      captions: string[],
      audioPath: string,
      outputPath: string,
    ): Promise<string>;
  };
};

// How long each keyframe stays on screen. Not tied to the voiceover's actual
// length (not tracked yet) — the video and audio may run different lengths
// until that's wired up.
const MS_PER_KEYFRAME = 3500;

export async function composeVideo(
  projectId: string,
  keyframePaths: string[],
  scriptText: string,
  audioPath: string,
): Promise<string> {
  if (!VideoComposer) {
    throw new Error(
      'VideoComposer native module not found — did the app get rebuilt after it was added?',
    );
  }

  const videosDir = `${RNFS.DocumentDirectoryPath}/videos`;
  await RNFS.mkdir(videosDir);
  const outputPath = `${videosDir}/${projectId}.mp4`;

  const durationsMs = keyframePaths.map(() => MS_PER_KEYFRAME);
  // The same beat text each keyframe was generated from, so captions stay
  // in sync with what's on screen without needing to store them separately.
  const captions = getKeyframeBeats(scriptText);

  return VideoComposer.composeVideo(
    keyframePaths,
    durationsMs,
    captions,
    audioPath,
    outputPath,
  );
}
