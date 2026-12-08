import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { UserRole } from 'src/core/auth/auth.types';
import { BaseEntity } from 'src/shared/share-entity/base.entity';
import { LessonWorkflowAction } from '../enums/lesson-failure-code.enum';
import {
  LessonStageStatus,
  LessonStageType,
  LessonStatus,
} from '../enums/lesson.enums';
import { LessonEntity } from './lesson.entity';

/**
 * One fact of the review history of a lesson: submitted, approved, returned
 * with a note, adjusted, reopened, published, archived. Rows are append-only:
 * a new round never overwrites the previous one, so every note, decision and
 * status change keeps who did it and when.
 */
@Entity('lesson_review_events')
@Index('idx_lesson_review_event_lesson_created', ['lessonId', 'createdAt'])
export class LessonReviewEventEntity extends BaseEntity {
  @ManyToOne(() => LessonEntity, (lesson) => lesson.reviewEvents, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'lesson_id',
    foreignKeyConstraintName: 'fk_lesson_review_event_lesson',
  })
  lesson: LessonEntity;

  @Column({ name: 'lesson_id', type: 'varchar', length: 36 })
  lessonId: string;

  @Column({ type: 'enum', enum: LessonWorkflowAction })
  action: LessonWorkflowAction;

  /** Item the event refers to; null for package-level events. */
  @Column({
    name: 'stage_type',
    type: 'enum',
    enum: LessonStageType,
    nullable: true,
  })
  stageType: LessonStageType | null;

  @Column({
    name: 'from_lesson_status',
    type: 'enum',
    enum: LessonStatus,
    nullable: true,
  })
  fromLessonStatus: LessonStatus | null;

  @Column({
    name: 'to_lesson_status',
    type: 'enum',
    enum: LessonStatus,
    nullable: true,
  })
  toLessonStatus: LessonStatus | null;

  @Column({
    name: 'from_stage_status',
    type: 'enum',
    enum: LessonStageStatus,
    nullable: true,
  })
  fromStageStatus: LessonStageStatus | null;

  @Column({
    name: 'to_stage_status',
    type: 'enum',
    enum: LessonStageStatus,
    nullable: true,
  })
  toStageStatus: LessonStageStatus | null;

  /** Full text of the reviewer's note (return, reopen, resolved comment). */
  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ name: 'version_id', type: 'varchar', length: 36, nullable: true })
  versionId: string | null;

  @Column({
    name: 'week_material_id',
    type: 'varchar',
    length: 36,
    nullable: true,
  })
  weekMaterialId: string | null;

  @Column({ name: 'actor_id', type: 'varchar', length: 36, nullable: true })
  actorId: string | null;

  /** Name of the actor when the event happened (null for the system). */
  @Column({ name: 'actor_name', type: 'varchar', length: 255, nullable: true })
  actorName: string | null;

  @Column({ name: 'actor_role', type: 'enum', enum: UserRole, nullable: true })
  actorRole: UserRole | null;
}
