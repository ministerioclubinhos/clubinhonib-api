import { UserRole } from 'src/core/auth/auth.types';
import { LessonEntity } from '../entities/lesson.entity';
import { LessonWorkflowAction } from '../enums/lesson-failure-code.enum';
import {
  LessonCategory,
  LessonStageType,
  LessonStatus,
} from '../enums/lesson.enums';
import { toLessonResponse } from './lesson-response.dto';

function lessonWithHistory(): LessonEntity {
  return {
    id: 'lesson-1',
    theme: 'Tema',
    biblicalReference: 'João 3:16',
    weekNumber: 1,
    category: LessonCategory.REGULAR,
    specialContext: null,
    status: LessonStatus.IN_REVIEW,
    weekMaterialId: null,
    stages: [],
    comments: [
      {
        id: 'comment-1',
        sectionKey: LessonStageType.LESSON,
        commentText: 'Ajustar',
        isResolved: false,
        authorId: 'admin-2',
        authorName: 'Bia Revisora',
        createdAt: new Date('2026-12-01T10:00:00Z'),
      },
    ],
    reviewEvents: [
      {
        id: 'event-2',
        action: LessonWorkflowAction.REQUEST_CHANGES,
        note: 'Segunda',
        actorId: 'admin-2',
        actorName: 'Bia Revisora',
        actorRole: UserRole.ADMIN,
        createdAt: new Date('2026-12-01T10:00:00Z'),
      },
      {
        id: 'event-1',
        action: LessonWorkflowAction.SUBMIT_PACKAGE,
        note: null,
        actorId: 'admin-1',
        actorName: 'Ana Revisora',
        actorRole: null,
        createdAt: new Date('2026-12-01T09:00:00Z'),
      },
    ],
    createdAt: new Date('2026-11-30T09:00:00Z'),
    updatedAt: new Date('2026-12-01T10:00:00Z'),
  } as unknown as LessonEntity;
}

describe('toLessonResponse: histórico de revisão', () => {
  it('devolve os eventos em ordem cronológica e o autor de cada comentário', () => {
    const response = toLessonResponse(lessonWithHistory());
    expect(response.reviewHistory.map((event) => event.id)).toEqual([
      'event-1',
      'event-2',
    ]);
    expect(response.reviewHistory[1]).toMatchObject({
      action: LessonWorkflowAction.REQUEST_CHANGES,
      note: 'Segunda',
      actorName: 'Bia Revisora',
      actorRole: UserRole.ADMIN,
    });
    expect(response.reviewHistory[0].actorRole).toBe(UserRole.ADMIN);
    expect(response.comments[0].authorName).toBe('Bia Revisora');
  });

  it('sem eventos carregados devolve histórico vazio', () => {
    const lesson = lessonWithHistory();
    lesson.reviewEvents = undefined as unknown as LessonEntity['reviewEvents'];
    expect(toLessonResponse(lesson).reviewHistory).toEqual([]);
  });
});
