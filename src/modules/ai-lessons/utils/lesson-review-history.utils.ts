import { LessonStageType } from '../enums/lesson.enums';

/** Comment section keys are stage types; anything else has no item. */
export function toLessonStageType(value: string): LessonStageType | null {
  return (Object.values(LessonStageType) as string[]).includes(value)
    ? (value as LessonStageType)
    : null;
}
