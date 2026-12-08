import type { GetUsersService } from 'src/core/user/services/get-user.service';

/** The only thing the studio needs from the users module: who an id is. */
export type LessonActorDirectory = Pick<GetUsersService, 'findOne'>;
