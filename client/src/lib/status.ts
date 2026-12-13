export const STATUS_LABEL: Record<string, string> = {
  PENDING: 'Ожидает проверки',
  CONFIRMED: 'Подтверждено',
  REJECTED: 'Отклонено',
  PUBLISHED: 'Опубликована',
  DRAFT: 'Черновик',
  VISIBLE: 'Виден',
  HIDDEN: 'Скрыт',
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
