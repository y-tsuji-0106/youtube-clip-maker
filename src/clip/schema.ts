import { z } from 'zod';

export const clipSchema = z.object({
  startSec: z.number().min(0),
  endSec: z.number().min(0),
  caption: z.string().optional(),
  chapterTitle: z.string().optional(),
});

export const clipVideoPropsSchema = z.object({
  sourceVideo: z.string().min(1).describe('public/ からの相対パス。例: source.mp4'),
  fps: z.number().int().positive().default(30),
  width: z.number().int().positive().default(1920),
  height: z.number().int().positive().default(1080),
  clips: z.array(clipSchema).min(1),
});

export type Clip = z.infer<typeof clipSchema>;
export type ClipVideoProps = z.infer<typeof clipVideoPropsSchema>;
