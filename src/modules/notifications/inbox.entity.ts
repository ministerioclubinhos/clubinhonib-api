import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from 'src/shared/share-entity/base.entity';
import { UserEntity } from 'src/core/user/entities/user.entity';
import { UserRole } from 'src/core/auth/auth.types';
import { NotificationType } from './types';

@Entity('inbox_notifications')
@Index(['recipientId', 'type', 'eventKey'], { unique: true })
@Index(['recipientId', 'readAt', 'createdAt', 'id'])
@Index(['recipientId', 'createdAt', 'id'])
@Index(['type', 'eventKey'])
export class InboxNotificationEntity extends BaseEntity {
  @Column({ length: 36 }) recipientId: string;
  @ManyToOne(() => UserEntity, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'recipientId' })
  recipient: UserEntity;
  @Column({ type: 'varchar', length: 48 }) type: NotificationType;
  @Column({ length: 160 }) eventKey: string;
  @Column({ type: 'varchar', length: 20, nullable: true })
  requiredRole: UserRole | null;
  @Column({ type: 'varchar', length: 36, nullable: true }) clubId:
    | string
    | null;
  @Column({ type: 'varchar', length: 36, nullable: true }) targetId:
    | string
    | null;
  @Column({ type: 'varchar', length: 80, nullable: true }) stage: string | null;
  @Column({ type: 'text', nullable: true }) detail: string | null;
  @Column({ default: false }) silent: boolean;
  @Column({ type: 'datetime', precision: 6, nullable: true })
  readAt: Date | null;
}
