import { InboxNotificationEntity } from '../inbox.entity';
import { Column, Entity, Index, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from 'src/shared/share-entity/base.entity';
import { UserEntity } from 'src/core/user/entities/user.entity';
import { PhotoCommentNotificationEntity } from 'src/modules/feed-photo-comments/entities/photo-comment-notification.entity';

@Entity('push_subscriptions')
@Index(['userId', 'expiresAt'])
export class PushSubscriptionEntity extends BaseEntity {
  @Column({ length: 36 }) userId: string;
  @ManyToOne(() => UserEntity, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: UserEntity;
  @Column({ unique: true, length: 64 }) endpointHash: string;
  @Column({ type: 'text' }) endpoint: string;
  @Column() p256dh: string;
  @Column() auth: string;
  @Column() applicationKey: string;
  @Column() expiresAt: Date;
}

@Entity('push_deliveries')
@Index(['inboxId', 'subscriptionId'], { unique: true })
@Index(['noticeId', 'subscriptionId'], { unique: true })
@Index(['state', 'nextAttempt'])
export class PushDeliveryEntity extends BaseEntity {
  @Column({ type: 'varchar', length: 36, nullable: true }) inboxId:
    | string
    | null;
  @ManyToOne(() => InboxNotificationEntity, {
    nullable: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'inboxId' })
  inbox: InboxNotificationEntity | null;
  @Column({ type: 'varchar', length: 36, nullable: true }) noticeId:
    | string
    | null;
  @ManyToOne(() => PhotoCommentNotificationEntity, {
    nullable: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'noticeId' })
  notice: PhotoCommentNotificationEntity | null;
  @Column({ length: 36 }) subscriptionId: string;
  @ManyToOne(() => PushSubscriptionEntity, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'subscriptionId' })
  subscription: PushSubscriptionEntity;
  @Column({ default: 'pending' }) state: string;
  @Column({ default: 0 }) attempts: number;
  @Column() nextAttempt: Date;
}
