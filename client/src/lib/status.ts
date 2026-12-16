export const STATUS_LABEL: Record<string, string> = {
  PENDING: 'Ожидает проверки',
  CONFIRMED: 'Подтверждено',
  REJECTED: 'Отклонено',
  PUBLISHED: 'Опубликована',
  DRAFT: 'Черновик',
  VISIBLE: 'Виден',
  HIDDEN: 'Скрыт',
};

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  VERIFICATION_SET: 'Изменены статусы достоверности',
  PET_UPDATED: 'Карточка изменена — повторная модерация',
  PET_DELETED: 'Карточка удалена в архив',
  LISTING_MODERATED: 'Анкета промодерирована',
  PHOTO_MODERATED: 'Фотография промодерирована',
  VETDOC_MODERATED: 'Ветеринарный документ промодерирован',
  COMPLAINT_RESOLVED: 'Жалоба обработана',
  USER_BLOCKED: 'Пользователь заблокирован',
  USER_UNBLOCKED: 'Пользователь разблокирован',
};

export const AUDIT_ENTITY_LABELS: Record<string, string> = {
  PET: 'Питомец',
  LISTING: 'Анкета',
  PHOTO: 'Фотография',
  VETDOC: 'Ветеринарный документ',
  COMPLAINT: 'Жалоба',
  USER: 'Пользователь',
  VERIFICATION: 'Достоверность',
};

export const BREEDING_LABELS: Record<string, string> = {
  NONE: 'Не указан',
  FOR_BREEDING: 'Для разведения',
  NOT_FOR_BREEDING: 'Не для разведения',
};

export const breedingLabel = (status: string | null): string =>
  BREEDING_LABELS[status || 'NONE'] || status || 'Не указан';

export const statusClass = (status: string | null): string => {
  if (status === 'CONFIRMED' || status === 'PUBLISHED') return 'badge';
  if (status === 'REJECTED' || status === 'HIDDEN') return 'badge rejected';
  return 'badge pending';
};
