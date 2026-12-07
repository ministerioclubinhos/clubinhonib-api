import { LessonWorkflowAction } from '../enums/lesson-failure-code.enum';
import {
  LessonStageStatus,
  LessonStageType,
  LessonStatus,
} from '../enums/lesson.enums';

/** Facts of one review-history event, written in the transition's transaction. */
export interface LessonReviewEventInput {
  lessonId: string;
  action: LessonWorkflowAction;
  actorId?: string | null;
  stageType?: LessonStageType | null;
  fromLessonStatus?: LessonStatus | null;
  toLessonStatus?: LessonStatus | null;
  fromStageStatus?: LessonStageStatus | null;
  toStageStatus?: LessonStageStatus | null;
  note?: string | null;
  versionId?: string | null;
  weekMaterialId?: string | null;
}
